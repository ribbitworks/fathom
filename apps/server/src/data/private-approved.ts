// SPDX-License-Identifier: Apache-2.0

// Keeps everyone's private changes meaning what their makers meant once an approval makes the
// published draft under them live, or once it goes. Part of the data access layer.

import { privateChanges } from "@fathom/db";
import { and, eq, inArray } from "drizzle-orm";
import { type Change, type Transaction } from "./changes.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { valueGoingWith } from "./dated-fields.ts";
import {
  type Draft,
  emptied,
  type Recorded,
  same,
  wantsNoDraft,
} from "./draft-records.ts";
import { chunksByKind } from "./draft-makers.ts";
import { readLiveTeams } from "./feature-team-reads.ts";
import { readLive } from "./people-reads.ts";
import { type Row } from "./private-versions.ts";
import { readToday } from "./today.ts";
import { togetherIn } from "./together.ts";
import { changeKey } from "./unpublished-uses.ts";

// A private change to a record once its addition is approved: its own fields as a change to the
// live record, or, where it took the addition back, the live record's removal.
export function onceAdded(row: Row): Row {
  if (wantsNoDraft(row)) return { ...row, action: "deleted", fields: {} };
  const own = Object.keys(row.startedFrom);
  if (row.action !== "created" || own.length === 0) return row;
  return {
    ...row,
    action: "changed",
    fields: Object.fromEntries(
      own.map((field) => [
        field,
        // The field is one of the change's own, named just above.
        // eslint-disable-next-line security/detect-object-injection
        row.fields[field] ?? emptied(field),
      ]),
    ),
  };
}

// A private change that puts a field of the published draft back to its live value holds no value
// for it, so it would be lost as the draft's is approved. It takes the value live until then.
export function oncePutBack(
  row: Row,
  approved: readonly Pick<Change, "field" | "oldValue">[],
): Row {
  if (row.action !== "changed") return row;
  const isPutBack = ({ field }: Pick<Change, "field">) =>
    Object.hasOwn(row.startedFrom, field) && !Object.hasOwn(row.fields, field);
  // A day follows the value put back with it. A value with no day holds from today, so one it goes
  // with keeps none.
  const followsValue = ({
    field,
    oldValue,
  }: Pick<Change, "field" | "oldValue">) => {
    const value = valueGoingWith(field);
    return (
      value !== field &&
      Object.hasOwn(row.startedFrom, value) &&
      (oldValue === null ||
        approved.some((change) => change.field === value && isPutBack(change)))
    );
  };
  const putBack = approved.filter(
    (change) => isPutBack(change) && !followsValue(change),
  );
  if (putBack.length === 0) return row;
  // A field an approval changes twice was live as the first has it.
  const values = [...putBack]
    .reverse()
    .map(({ field, oldValue }) => [field, oldValue ?? emptied(field)] as const);
  return { ...row, fields: { ...row.fields, ...Object.fromEntries(values) } };
}

// Whether a private change began over values the approval dated, as the draft approved had them.
const beganOver = (
  row: Row,
  approved: readonly Pick<Change, "field" | "newValue">[],
): boolean =>
  approved.every(
    ({ field, newValue }) =>
      Object.hasOwn(row.startedFrom, field) &&
      same(new Map(Object.entries(row.startedFrom)).get(field), newValue),
  );

const isDatedDay = ({ field, newValue }: Pick<Change, "field" | "newValue">) =>
  valueGoingWith(field) !== field && newValue !== null;

// A record's values approved from a day of their own, by the choice each is part of.
const datedChoices = <Approved extends Pick<Change, "field" | "newValue">>(
  recordType: string,
  approved: readonly Approved[],
): Approved[][] => {
  const together = togetherIn(recordType);
  return approved
    .filter(isDatedDay)
    .map((day) =>
      approved.filter(({ field }) => together(day.field).includes(field)),
    );
};

// Whether a person's private change plans its own value of a choice for the very day approved, so
// submitting compares it with the plan approved for that day, which it began over.
const plansSameDay = (
  row: Row,
  choice: readonly Pick<Change, "field" | "newValue">[],
): boolean => {
  const own = new Map(Object.entries(row.fields));
  return (
    row.recordType === "person" &&
    choice.some(
      ({ field, newValue }) =>
        isDatedDay({ field, newValue }) && own.get(field) === newValue,
    )
  );
};

// A private change begun over a draft approved from a day of its own, as if begun over the record as
// it now is live, which holds no plan for a later day. Comparing the two would otherwise ask about a
// change nobody made. A person's change planned for the same day stays begun over the plan.
export function overPlanned(
  row: Row,
  approved: readonly Pick<Change, "field" | "newValue">[],
  live: Recorded,
): Row {
  const values = new Map(Object.entries(live));
  const begun = datedChoices(row.recordType, approved)
    .filter((choice) => beganOver(row, choice) && !plansSameDay(row, choice))
    .flat()
    .map(({ field }) => [field, values.get(field) ?? null] as const);
  return begun.length === 0
    ? row
    : {
        ...row,
        startedFrom: { ...row.startedFrom, ...Object.fromEntries(begun) },
      };
}

// The records of a kind whose approved changes were from days of their own, as they now are live.
async function readDatedLive(
  transaction: Transaction,
  recordType: string,
  approved: readonly Change[],
): Promise<ReadonlyMap<string, Recorded>> {
  if (!approved.some(isDatedDay)) return new Map();
  const ids = [...new Set(approved.map(({ recordId }) => recordId))];
  if (recordType === "feature-team") {
    const today = await readToday(transaction);
    return (await readLiveTeams(transaction, today, { ids })).teams;
  }
  return readLive(transaction, await columnsWithAdded(transaction, undefined), {
    ids,
  });
}

// Rewrites everyone's private changes to the records an approval changed.
export async function keepOverApproved(
  transaction: Transaction,
  approved: readonly Change[],
): Promise<void> {
  const madeTo = new Map<string, Change[]>();
  for (const change of approved) {
    const key = changeKey(change);
    const made = madeTo.get(key);
    if (made === undefined) madeTo.set(key, [change]);
    else made.push(change);
  }
  // Each row read is of a record the approval changed.
  const madeOf = (row: Row) => madeTo.get(changeKey(row)) as Change[];
  for (const [recordType, chunks] of chunksByKind(approved)) {
    for (const chunk of chunks) {
      const rows = await transaction
        .select()
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordType, recordType),
            inArray(privateChanges.recordId, chunk),
          ),
        );
      const liveNow = await readDatedLive(
        transaction,
        recordType,
        rows.flatMap(madeOf),
      );
      for (const row of rows) {
        const made = madeOf(row);
        const now = made.some(({ action }) => action === "created")
          ? onceAdded(row)
          : overPlanned(
              oncePutBack(row, made),
              made,
              liveNow.get(row.recordId) ?? {},
            );
        await rewritten(transaction, row, now);
      }
    }
  }
}

// Writes a private change as it now stands, where that differs from the row read.
export async function rewritten(
  transaction: Transaction,
  row: Row,
  now: Row,
): Promise<void> {
  if (now === row) return;
  await transaction
    .update(privateChanges)
    .set({
      action: now.action,
      fields: now.fields,
      startedFrom: now.startedFrom,
      writtenAt: new Date(),
    })
    .where(
      and(
        eq(privateChanges.recordType, row.recordType),
        eq(privateChanges.recordId, row.recordId),
        eq(privateChanges.userId, row.userId),
      ),
    );
}

// A private change begun over values of a published draft that has since gone, rejected back to its
// maker or discarded, as if begun over the record as it now is, so submitting it asks about nothing
// nobody else changed. While a published draft stands, such as one rejected where it stands or
// changed by its maker, Submit is asked over it instead.
export function overGone(
  row: Row,
  gone: Draft | undefined,
  now: Draft | undefined,
  live: Recorded | undefined,
): Row {
  if (
    now !== undefined ||
    row.action !== "changed" ||
    gone?.action !== "changed"
  ) {
    return row;
  }
  const goneValues = new Map(Object.entries(gone.fields));
  const liveValues = new Map(Object.entries(live ?? {}));
  const begun = Object.entries(row.startedFrom).flatMap(([field, started]) =>
    goneValues.has(field) &&
    same(started, goneValues.get(field)) &&
    !same(started, liveValues.get(field) ?? null)
      ? [[field, liveValues.get(field) ?? null] as const]
      : [],
  );
  return begun.length === 0
    ? row
    : {
        ...row,
        startedFrom: { ...row.startedFrom, ...Object.fromEntries(begun) },
      };
}
