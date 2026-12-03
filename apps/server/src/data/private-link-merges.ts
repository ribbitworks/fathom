// SPDX-License-Identifier: Apache-2.0

// Links to people on publishing private changes, where the role can't see everyone linked: merged
// into what others see now, in a column that takes several, so neither side loses or brings back a
// link the user can't see. Part of the data access layer.

import { privateChanges } from "@fathom/db";
import { type ColumnTable, seesEmployment } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { columnsWithAdded } from "./added-columns.ts";
import type { Transaction } from "./changes.ts";
import { linkedPeopleOf } from "./column-types.ts";
import { linkingTableOf, linksMerged } from "./linked-people.ts";
import { existingAmong } from "./linked-records.ts";
import { hiddenPeople } from "./listed-people.ts";
import {
  alike,
  clashesIn,
  type FieldConflict,
  type Seen,
  seenByOthers,
  type Unresolved,
  valuesReplaced,
} from "./private-conflicts.ts";
import {
  ownRows,
  readVersions,
  type Row,
  type Versions,
} from "./private-versions.ts";
import { readToday } from "./today.ts";
import { changeKey } from "./unpublished-uses.ts";
import { valueField } from "./values.ts";

const nobody: ReadonlySet<string> = new Set();

// Who is hidden from the user's role among the people each clash links to on either side.
export async function hiddenInClashes(
  transaction: Transaction,
  actor: Actor,
  clashes: readonly Unresolved[],
  seenOf: (row: Row) => Seen,
): Promise<(each: Unresolved) => ReadonlySet<string>> {
  if (seesEmployment(actor)) return () => nobody;
  const linked = new Map<ColumnTable, string[]>();
  for (const each of clashes) {
    const table = linkingTableOf(each.kind);
    if (table === undefined) continue;
    const ids = valuesReplaced(each, seenOf(each.row)).flatMap(
      ({ mine, theirs }) => [mine, theirs].flatMap(linkedPeopleOf),
    );
    linked.set(table, [...(linked.get(table) ?? []), ...ids]);
  }
  const hidden = new Map<string | undefined, ReadonlySet<string>>();
  const today = await readToday(transaction);
  for (const [table, ids] of linked) {
    hidden.set(
      table,
      await hiddenPeople(transaction, actor, ids, table, today),
    );
  }
  return (each) => hidden.get(linkingTableOf(each.kind)) ?? nobody;
}

// A private change with the links of the fields given merged into the values others see now, leaving
// out people since removed. A field merged to its live value changes nothing.
export function withMerged(
  row: Row,
  live: Seen["live"],
  conflicts: readonly FieldConflict[],
  exists: (id: string) => boolean,
): Row {
  const fields = new Map(Object.entries(row.fields));
  const startedFrom = new Map(Object.entries(row.startedFrom));
  const before = new Map(Object.entries(live ?? {}));
  for (const conflict of conflicts) {
    const people = linksMerged(conflict).filter(exists);
    const value = people.length === 0 ? [] : { people };
    if (alike(value, before.get(conflict.field) ?? null)) {
      fields.delete(conflict.field);
    } else fields.set(conflict.field, value);
    startedFrom.set(conflict.field, conflict.theirs);
  }
  return {
    ...row,
    fields: Object.fromEntries(fields),
    startedFrom: Object.fromEntries(startedFrom),
  };
}

// The private changes going, and the versions they make, once the links the user's role sees only part
// of are merged.
export async function withLinksMerged(
  transaction: Transaction,
  actor: Actor,
  versions: Versions,
  rows: readonly Row[],
): Promise<{ versions: Versions; rows: readonly Row[] }> {
  if (seesEmployment(actor)) return { versions, rows };
  const seenOf = (row: Row) => seenByOthers(versions, row);
  const clashes = clashesIn(rows, seenOf);
  const hiddenIn = await hiddenInClashes(transaction, actor, clashes, seenOf);
  const partlySeen = clashes.flatMap((each) =>
    "conflict" in each &&
    [each.conflict.mine, each.conflict.theirs]
      .flatMap(linkedPeopleOf)
      .some((id) => hiddenIn(each).has(id))
      ? [each]
      : [],
  );
  const several = new Set<string>();
  for (const table of new Set(
    partlySeen.map(({ kind }) => linkingTableOf(kind)),
  )) {
    const columns = await columnsWithAdded(
      transaction,
      actor.user.id,
      false,
      table,
    );
    for (const { id, multiple } of columns) {
      if (multiple) several.add(valueField(id));
    }
  }
  const merging = partlySeen.filter(({ conflict }) =>
    several.has(conflict.field),
  );
  if (merging.length === 0) return { versions, rows };
  const existing = await existingAmong(
    transaction,
    "people",
    merging.flatMap(({ conflict }) => linksMerged(conflict)),
  );
  for (const row of new Set(merging.map((each) => each.row))) {
    const { fields, startedFrom } = withMerged(
      row,
      seenOf(row).live,
      merging
        .filter((each) => each.row === row)
        .map(({ conflict }) => conflict),
      (id) => existing.has(id),
    );
    await transaction
      .update(privateChanges)
      .set({ fields, startedFrom, writtenAt: new Date() })
      .where(
        and(
          eq(privateChanges.userId, actor.user.id),
          eq(privateChanges.recordType, row.recordType),
          eq(privateChanges.recordId, row.recordId),
        ),
      );
  }
  const going = new Set(rows.map(changeKey));
  const all = await ownRows(transaction, actor.user.id);
  return {
    versions: await readVersions(transaction, actor.user.id, all),
    rows: all.filter((row) => going.has(changeKey(row))),
  };
}
