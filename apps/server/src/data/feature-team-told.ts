// SPDX-License-Identifier: Apache-2.0

// What a reader who doesn't see people's days, or people who haven't started, is told of changes to
// feature teams, and of who made those to their drafts. Part of the data access layer.

import { changes, type Reader } from "@fathom/db";
import { seesEmployment, seesField } from "@fathom/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { type StoredChange, stableJson } from "./changes.ts";
import { daysIn, membersOf, recordType } from "./feature-team-records.ts";
import { hiddenReader } from "./listed-people.ts";
import { readToday } from "./today.ts";

type Told = Pick<
  StoredChange,
  "field" | "oldValue" | "newValue" | "peopleDays" | "draft"
>;

// A change to a team as a reader who doesn't see people's days is told of it: as the team stands
// today, so undefined while it changes nobody yet. A draft's days may still move or be dropped, so
// those they are given to are told of only once approved, on the day.
export function changeAsToday<Change extends Told>(
  change: Change,
  today: string,
): Change | undefined {
  const { field, oldValue, newValue, peopleDays } = change;
  const untoldIn = (days: Record<string, string>) =>
    Object.entries(days).flatMap(([personId, day]) =>
      change.draft || day > today ? [personId] : [],
    );
  const untoldBefore = untoldIn(peopleDays?.old ?? {});
  const untoldAfter = untoldIn(peopleDays?.new ?? {});
  if (untoldBefore.length + untoldAfter.length === 0) return change;
  if (field === "leadId") {
    const leadUntil = peopleDays?.leadUntil;
    const before = untoldBefore.length > 0 ? leadUntil : oldValue;
    const after = untoldAfter.length > 0 ? leadUntil : newValue;
    return leadUntil === undefined || before === after
      ? undefined
      : { ...change, oldValue: before, newValue: after, peopleDays: null };
  }
  const asToday = (members: unknown, untold: readonly string[]) => {
    const drafted = membersOf({ members });
    return [
      ...drafted.filter((one) => !untold.includes(one)),
      ...untold.filter((one) => !drafted.includes(one)),
    ].sort();
  };
  const before = asToday(oldValue, untoldBefore);
  const after = asToday(newValue, untoldAfter);
  return stableJson(before) === stableJson(after)
    ? undefined
    : {
        ...change,
        oldValue: oldValue === null ? null : before,
        newValue: newValue === null ? null : after,
        // Told as it stands today, it dates nobody.
        peopleDays: null,
      };
}

// Those a value of a team's members or lead names.
const namedIn = (value: unknown): string[] =>
  typeof value === "string" ? [value] : membersOf({ members: value });

// Whether a change to a team's members or lead changes no one the reader sees, once those hidden
// from them are taken out of its old and new values.
export function teamRowShowsNoOne(
  row: Pick<
    StoredChange,
    "recordType" | "action" | "field" | "oldValue" | "newValue"
  >,
  hidden: ReadonlySet<string>,
): boolean {
  if (
    hidden.size === 0 ||
    row.recordType !== recordType ||
    row.action !== "changed" ||
    (row.field !== "members" && row.field !== "leadId")
  ) {
    return false;
  }
  const seenOf = (value: unknown) =>
    namedIn(value)
      .filter((id) => !hidden.has(id))
      .sort()
      .join();
  return seenOf(row.oldValue) === seenOf(row.newValue);
}

type DraftChange = Told &
  Pick<StoredChange, "id" | "recordType" | "recordId" | "action"> & {
    changeSetId: string;
  };

// The fields saying who is on a team or leads it, by the field giving their days.
const movedBy = new Map([
  ["memberFrom", "members"],
  ["leadFrom", "leadId"],
]);

// The field each of the changes given to teams' drafts counts as changing, for a reader told of it as
// another than its own, or null for one told of nothing. Moving someone's later day to today gives no
// day, so it counts as changing who is on the team or leads it.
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
      const isBroughtToToday = seen.some(
        (id) =>
          // A lead's day is the one day given, so another's takes its place.
          !(moved === "leadId" ? after.size > 0 : after.has(id)) &&
          were.includes(id) === are.includes(id),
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
        inArray(changes.field, ["members", "leadId", "memberFrom", "leadFrom"]),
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
