// SPDX-License-Identifier: Apache-2.0

// Keeps everyone's private changes meaning what their makers meant once an approval makes the
// published draft under them live. Part of the data access layer.

import { privateChanges } from "@fathom/db";
import { and, eq, inArray } from "drizzle-orm";
import { type Change, type Transaction } from "./changes.ts";
import { emptied, type Recorded, same, wantsNoDraft } from "./draft-records.ts";
import { readLiveTeams } from "./feature-team-reads.ts";
import { daysIn, memberChanges, membersOf } from "./feature-team-rules.ts";
import { readToday } from "./settings.ts";
import { chunksByKind } from "./draft-makers.ts";
import { type Row } from "./private-versions.ts";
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

// When a change holds from, which follows the value it goes with rather than being put back itself.
const dayFields = new Set(["managerFrom", "memberFrom", "leadFrom"]);

// A private change that puts a field of the published draft back to its live value holds no value
// for it, so it would be lost as the draft's is approved. It takes the value live until then.
export function oncePutBack(
  row: Row,
  approved: readonly Pick<Change, "field" | "oldValue">[],
): Row {
  if (row.action !== "changed") return row;
  const putBack = approved.filter(
    ({ field }) =>
      !dayFields.has(field) &&
      Object.hasOwn(row.startedFrom, field) &&
      !Object.hasOwn(row.fields, field),
  );
  if (putBack.length === 0) return row;
  // A field an approval changes twice, as a fill does a team's members, was live as the first has it.
  const values = [...putBack]
    .reverse()
    .map(({ field, oldValue }) => [field, oldValue ?? emptied(field)] as const);
  return { ...row, fields: { ...row.fields, ...Object.fromEntries(values) } };
}

const memberDays = new Set(["memberFrom", "hireFrom"]);

// A private change to a feature team's members over a draft adding or removing some from a later
// day. Once that is approved they aren't on the team, or off it, until then, so the change keeps
// only who its maker added or removed, over the members live now.
export function onceDated(
  row: Row,
  approved: readonly Pick<Change, "field" | "newValue">[],
  live: Recorded | undefined,
): Row {
  const started = row.startedFrom;
  const begunOver = approved.some(
    ({ field, newValue }) =>
      field === "members" && same(newValue, started.members),
  );
  if (row.action !== "changed" || live === undefined || !begunOver) return row;
  const { added, removed } = memberChanges(started, row.fields);
  const own = new Set([...added, ...removed]);
  const members = [
    ...membersOf(live).filter((one) => !own.has(one)),
    ...added,
  ].sort();
  const fields = Object.entries({ ...row.fields, members }).flatMap(
    ([field, value]): [string, unknown][] => {
      // Members left as they are live change nothing.
      if (field === "members" && same(value, live.members)) return [];
      if (!memberDays.has(field)) return [[field, value]];
      const days = Object.entries(daysIn(value)).filter(([one]) =>
        own.has(one),
      );
      return days.length === 0 ? [] : [[field, Object.fromEntries(days)]];
    },
  );
  // A live team holds no days.
  const startedNow = Object.entries(started).map(
    ([field, value]): [string, unknown] => [
      field,
      memberDays.has(field) ? null : value,
    ],
  );
  return {
    ...row,
    fields: Object.fromEntries(fields),
    startedFrom: {
      ...Object.fromEntries(startedNow),
      members: membersOf(live),
    },
  };
}

// Rewrites everyone's private changes to the records an approval changed.
export async function keepOverApproved(
  transaction: Transaction,
  approved: readonly Change[],
): Promise<void> {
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
      const teams =
        recordType === "feature-team" && rows.length > 0
          ? (
              await readLiveTeams(transaction, await readToday(transaction), {
                ids: chunk,
              })
            ).teams
          : new Map<string, Recorded>();
      for (const row of rows) {
        const made = approved.filter(
          (change) => changeKey(change) === changeKey(row),
        );
        const kept = made.some(({ action }) => action === "created")
          ? onceAdded(row)
          : oncePutBack(row, made);
        const now = onceDated(kept, made, teams.get(row.recordId));
        if (now === row) continue;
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
    }
  }
}
