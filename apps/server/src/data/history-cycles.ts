// SPDX-License-Identifier: Apache-2.0

// The cycles a change's values hold, by their names, as the tables name them, in place of the days
// they start on. Part of the data access layer.

import { changes, changeSets, cyclePatterns, inChunks } from "@fathom/db";
import {
  cycleFields,
  cyclesOf,
  monthInWords,
  valueInWords,
} from "@fathom/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import type { StoredChange } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";
import { type HistoryReader, seenBy } from "./history-names.ts";
import { asPattern } from "./stream-cycles.ts";

const scheduleFieldOf = (row: StoredChange): string | undefined =>
  cycleFields.get(row.recordType)?.get(row.field);

export type Side = "oldValue" | "newValue";

// A side of a change in a cycle field in words: its cycle's name, or the day it starts where its
// schedule's patterns don't name it; none for a field that holds no cycle.
export type CycleNamer = (row: StoredChange, side: Side) => string | undefined;

export const unnamed: CycleNamer = () => undefined;

const valueOn = (row: StoredChange, side: Side): unknown =>
  side === "oldValue" ? row.oldValue : row.newValue;

// Where a change stands in the history, so it is compared with the changes made before it.
interface Place {
  madeAt: Date;
  id: number;
}

const notAfter = (first: Place, second: Place) =>
  first.madeAt < second.madeAt ||
  (first.madeAt.getTime() === second.madeAt.getTime() && first.id <= second.id);

// A change of a record's schedule: which record and field, where it stands, and the schedule it
// gives, none where it clears it.
type ScheduleChange = Place & {
  recordId: string;
  field: string;
  value: unknown;
};

// The changes of the records' schedules the actor may be told of, newest first.
async function schedulesOf(
  database: HistoryReader,
  actor: Actor,
  rows: readonly StoredChange[],
): Promise<ScheduleChange[]> {
  if (rows.length === 0) return [];
  const fields = [...new Set(rows.map(scheduleFieldOf))].filter(
    (field): field is string => field !== undefined,
  );
  const found: ScheduleChange[] = [];
  for (const chunk of inChunks([...new Set(rows.map((row) => row.recordId))])) {
    found.push(
      ...(await database
        .select({
          recordId: changes.recordId,
          field: changes.field,
          value: changes.newValue,
          id: changes.id,
          madeAt: changeSets.madeAt,
        })
        .from(changes)
        .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
        .where(
          and(
            inArray(changes.recordId, chunk),
            inArray(changes.field, fields),
            seenBy(actor),
          ),
        )),
    );
  }
  return found.sort(
    (first, second) =>
      Number(notAfter(first, second)) - Number(notAfter(second, first)),
  );
}

const uuidPattern =
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

// When each change set given was made, of those recorded: a side of Submit's question is in none.
async function setTimes(
  database: HistoryReader,
  rows: readonly StoredChange[],
): Promise<Map<string, Date>> {
  const times = new Map<string, Date>();
  const recorded = rows
    .map(({ changeSetId }) => changeSetId)
    .filter((id) => uuidPattern.test(id));
  for (const chunk of inChunks([...new Set(recorded)])) {
    for (const set of await database
      .select({ id: changeSets.id, madeAt: changeSets.madeAt })
      .from(changeSets)
      .where(inArray(changeSets.id, chunk))) {
      times.set(set.id, set.madeAt);
    }
  }
  return times;
}

// Each schedule's cycles' names, by the day each starts, laid out by its patterns as they are live
// until the latest day asked for.
async function cycleNamesOf(
  database: HistoryReader,
  until: ReadonlyMap<string, string>,
): Promise<Map<string, Map<string, string>>> {
  const patterns: Recorded[] = [];
  for (const chunk of inChunks([...until.keys()])) {
    patterns.push(
      ...(await database
        .select()
        .from(cyclePatterns)
        .where(inArray(cyclePatterns.streamId, chunk))),
    );
  }
  return new Map(
    [...until].map(([streamId, last]) => [
      streamId,
      new Map(
        cyclesOf(
          patterns
            .filter((pattern) => pattern.streamId === streamId)
            .map(asPattern),
          last,
        ).map((cycle) => [cycle.startsOn, cycle.name]),
      ),
    ]),
  );
}

// How the changes given name the cycles they hold, as the actor may be told: by the schedule the
// same change gives beside it, on the same side, or else the record's schedule as last changed
// before it, among the changes the actor sees, or the latest such for a change not recorded. Nothing
// is read where no change holds a cycle.
export async function nameCycles(
  database: HistoryReader,
  actor: Actor,
  rows: readonly StoredChange[],
): Promise<CycleNamer> {
  const held = rows.filter(
    (row) => row.action === "changed" && scheduleFieldOf(row) !== undefined,
  );
  if (held.length === 0) return unnamed;
  const keyOf = (row: StoredChange, field: string | undefined) =>
    `${row.changeSetId} ${row.recordId} ${String(field)}`;
  const byField = new Map(rows.map((row) => [keyOf(row, row.field), row]));
  const besideOf = (row: StoredChange) =>
    byField.get(keyOf(row, scheduleFieldOf(row)));
  const alone = held.filter((row) => besideOf(row) === undefined);
  const recorded = await schedulesOf(database, actor, alone);
  const times = await setTimes(database, alone);
  const scheduleOf = (row: StoredChange, side: Side): string | undefined => {
    const beside = besideOf(row);
    const madeAt = times.get(row.changeSetId);
    const value =
      beside === undefined
        ? recorded.find(
            (change) =>
              change.recordId === row.recordId &&
              change.field === scheduleFieldOf(row) &&
              (madeAt === undefined ||
                notAfter(change, { madeAt, id: row.id })),
          )?.value
        : valueOn(beside, side);
    return typeof value === "string" ? value : undefined;
  };
  const until = new Map<string, string>();
  for (const row of held) {
    for (const side of ["oldValue", "newValue"] as const) {
      const streamId = scheduleOf(row, side);
      const day = valueOn(row, side);
      if (streamId !== undefined && typeof day === "string") {
        const last = until.get(streamId);
        if (last === undefined || day > last) until.set(streamId, day);
      }
    }
  }
  const names = await cycleNamesOf(database, until);
  return (row, side) => {
    const day = valueOn(row, side);
    if (scheduleFieldOf(row) === undefined || typeof day !== "string") {
      return undefined;
    }
    const streamId = scheduleOf(row, side);
    // The browser words the day where no name is known, in its reader's language.
    return valueInWords("cycle", day, {
      day: (startsOn) => startsOn,
      month: monthInWords,
      cycle: (startsOn) =>
        streamId === undefined ? undefined : names.get(streamId)?.get(startsOn),
    });
  };
}
