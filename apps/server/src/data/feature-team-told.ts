// SPDX-License-Identifier: Apache-2.0

// What a reader who doesn't see people's days, or people who haven't started, is told of changes to
// feature teams, and of who made those to their drafts. Part of the data access layer.

import { changes, type Reader } from "@fathom/db";
import { seesEmployment, seesField } from "@fathom/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { type StoredChange } from "./changes.ts";
import { daysIn, recordType } from "./feature-team-records.ts";
import { hiddenReader } from "./listed-people.ts";
import { readToday } from "./today.ts";

type Told = Pick<
  StoredChange,
  "field" | "oldValue" | "newValue" | "peopleDays" | "draft"
>;

// A change to a team's lead as a reader who doesn't see people's days is told of it: as the team
// stands today, so undefined while it changes nobody yet. A draft's day may still move or be dropped,
// so the lead it is given to is told of only once approved, on the day.
export function changeAsToday<Change extends Told>(
  change: Change,
  today: string,
): Change | undefined {
  const { oldValue, newValue, peopleDays } = change;
  const untoldIn = (days: Record<string, string>) =>
    Object.entries(days).flatMap(([personId, day]) =>
      change.draft || day > today ? [personId] : [],
    );
  const untoldBefore = untoldIn(peopleDays?.old ?? {});
  const untoldAfter = untoldIn(peopleDays?.new ?? {});
  if (untoldBefore.length + untoldAfter.length === 0) return change;
  const leadUntil = peopleDays?.leadUntil;
  const before = untoldBefore.length > 0 ? leadUntil : oldValue;
  const after = untoldAfter.length > 0 ? leadUntil : newValue;
  return leadUntil === undefined || before === after
    ? undefined
    : { ...change, oldValue: before, newValue: after, peopleDays: null };
}

// The lead a value of a team's lead names, if any.
const namedIn = (value: unknown): string[] =>
  typeof value === "string" ? [value] : [];

// Whether a change to a team's lead, or to the day a lead takes over, changes no one the reader sees,
// once those hidden from them are taken out of its old and new values. A hidden person who fills a
// hire counts as the hire, as the reader is shown it in their place, so a fill's lead passing to them
// tells of no fill; their day is still theirs, so is taken out.
export function teamRowShowsNoOne(
  row: Pick<
    StoredChange,
    "recordType" | "action" | "field" | "oldValue" | "newValue"
  >,
  hidden: ReadonlySet<string>,
  hireFilledBy: ReadonlyMap<string, string> = new Map(),
): boolean {
  if (
    hidden.size === 0 ||
    row.recordType !== recordType ||
    row.action !== "changed" ||
    !["leadId", "leadFrom"].includes(row.field)
  ) {
    return false;
  }
  if (row.field === "leadFrom") {
    const daysSeen = (value: unknown) =>
      JSON.stringify(
        Object.entries(daysIn(value))
          .filter(([id]) => !hidden.has(id))
          .sort(),
      );
    return daysSeen(row.oldValue) === daysSeen(row.newValue);
  }
  const seenOf = (value: unknown) =>
    namedIn(value)
      .flatMap((id) => (hidden.has(id) ? (hireFilledBy.get(id) ?? []) : [id]))
      .sort()
      .join();
  return seenOf(row.oldValue) === seenOf(row.newValue);
}

type DraftChange = Told &
  Pick<StoredChange, "id" | "recordType" | "recordId" | "action"> & {
    changeSetId: string;
  };

// The field saying who leads a team, by the field giving their day.
const movedBy = new Map([["leadFrom", "leadId"]]);

// The field each of the changes given to teams' drafts counts as changing, for a reader told of it as
// another than its own, or null for one told of nothing. Moving a lead's later day to today gives no
// day, so it counts as changing who leads it.
export function fieldsTold(
  made: readonly DraftChange[],
  {
    today,
    seesDays,
    hidden,
  }: { today: string; seesDays: boolean; hidden: ReadonlySet<string> },
): Map<number, string | null> {
  const keyOf = (change: DraftChange, field: string) =>
    JSON.stringify([change.changeSetId, change.recordId, field]);
  const byField = new Map(
    made.map((change) => [keyOf(change, change.field), change]),
  );
  return new Map(
    made.flatMap((change): [number, string | null][] => {
      const moved = movedBy.get(change.field);
      if (moved === undefined) {
        const told = seesDays ? change : changeAsToday(change, today);
        return told === undefined || teamRowShowsNoOne(told, hidden)
          ? [[change.id, null]]
          : [];
      }
      const before = new Map(Object.entries(daysIn(change.oldValue)));
      const after = new Map(Object.entries(daysIn(change.newValue)));
      const seen = [...new Set([...before.keys(), ...after.keys()])].filter(
        (id) => before.get(id) !== after.get(id) && !hidden.has(id),
      );
      if (seen.length === 0) return [[change.id, null]];
      const movedWith = byField.get(keyOf(change, moved));
      const were = namedIn(movedWith?.oldValue);
      const are = namedIn(movedWith?.newValue);
      // A lead's day is the one day given, so another's takes its place.
      const isBroughtToToday = seen.some(
        (id) => after.size === 0 && were.includes(id) === are.includes(id),
      );
      return !seesDays && isBroughtToToday ? [[change.id, moved]] : [];
    }),
  );
}

// The field each change to the teams' drafts given counts as changing for a viewer, as fieldsTold
// sets out. A viewer who sees everyone and their days costs nothing to read.
export async function teamFieldsTold(
  reader: Reader,
  viewer: Actor,
  ids: readonly string[],
): Promise<Map<number, string | null>> {
  const seesDays = seesField(viewer, "featureTeamDates");
  if (seesDays && seesEmployment(viewer)) return new Map();
  const made = await reader
    .select({
      id: changes.id,
      changeSetId: changes.changeSetId,
      recordType: changes.recordType,
      recordId: changes.recordId,
      action: changes.action,
      field: changes.field,
      oldValue: changes.oldValue,
      newValue: changes.newValue,
      peopleDays: changes.peopleDays,
      draft: changes.draft,
    })
    .from(changes)
    .where(
      and(
        eq(changes.recordType, recordType),
        inArray(changes.recordId, [...ids]),
        inArray(changes.field, ["leadId", "leadFrom"]),
        eq(changes.draft, true),
      ),
    );
  return fieldsTold(made, {
    today: await readToday(reader),
    seesDays,
    hidden: await hiddenReader(reader, viewer, "people").among(
      made.flatMap(({ field, oldValue, newValue }) =>
        [oldValue, newValue].flatMap((value) =>
          movedBy.has(field) ? Object.keys(daysIn(value)) : namedIn(value),
        ),
      ),
    ),
  });
}
