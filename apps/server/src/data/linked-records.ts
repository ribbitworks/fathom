// SPDX-License-Identifier: Apache-2.0

// The records link columns link to: refusing a record asked for that its table doesn't hold, and the
// removal of a record a value still links to. Part of the data access layer.

import {
  drafts,
  fields,
  fieldValues,
  linkedTableRows,
  type Reader,
  removePrivateLinks,
} from "@fathom/db";
import {
  type LinkedTable,
  linkedTablePolicies,
  linkedTableSchema,
} from "@fathom/shared";
import { and, asc, eq, inArray, isNull, notInArray, or } from "drizzle-orm";
import { type Actor, storedTier } from "../access.ts";
import { BadRequestError, ConflictError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import {
  linkedPeopleOf,
  linkedRecordsOf,
  linkedValueColumn,
  seesColumn,
} from "./column-types.ts";
import type { Recorded } from "./draft-records.ts";
import { linksSaved, losesHidden } from "./linked-people.ts";
import { type HiddenReader, hiddenPeople } from "./listed-people.ts";
import { type ColumnInfo, valueField } from "./values.ts";

// The tables whose records' removal frees them of links, with the values table's column their
// records hold values in. A column links only to these, so no link stands in the way of a removal.
const removalOwners = {
  people: fieldValues.personId,
  features: fieldValues.featureId,
} as const;

type RemovedTable = keyof typeof removalOwners;

// Refuses a column linking to a table whose records' removal doesn't free them of links.
export function refuseUnremovableLinks(linkedTable: unknown): void {
  const table = linkedTableSchema.safeParse(linkedTable);
  if (table.success && !Object.hasOwn(removalOwners, table.data)) {
    throw new BadRequestError(
      `Columns can't link to ${linkedTablePolicies[table.data].name}`,
    );
  }
}

// The records of a linked table among those given that still exist, kept from being removed until the
// transaction ends if asked, as a link saved to one at once needs.
export async function existingAmong(
  reader: Reader,
  tableName: LinkedTable,
  ids: readonly string[],
  keeping = false,
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  // The table is one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  const { table } = linkedTableRows[tableName];
  const { id } = table;
  const query = reader
    .select({ id })
    .from(table)
    .where(inArray(id, [...new Set(ids)]))
    .orderBy(asc(id));
  const rows = await (keeping ? query.for("key share") : query);
  return new Set(rows.map((row) => row.id));
}

type RequestedLinks = Readonly<Record<string, string[] | null>>;

// Refuses records asked for in link columns that their tables don't hold, such as one removed since
// the page was read, reading each table once. Someone the editor isn't told of is refused at the same
// point as someone who doesn't exist, so neither the words nor their order tells the two apart.
async function refuseUnknownRecords(
  reader: Reader,
  columns: readonly ColumnInfo[],
  requested: RequestedLinks,
  unseen: (columnId: string, id: string) => boolean,
): Promise<void> {
  const asked = Object.entries(requested).flatMap(([columnId, ids]) => {
    const column = columns.find(({ id }) => id === columnId);
    const table = linkedTableSchema.safeParse(column?.linkedTable);
    return column === undefined || !table.success || ids === null
      ? []
      : [{ column, table: table.data, ids }];
  });
  for (const tableName of linkedTableSchema.options) {
    const there = await existingAmong(
      reader,
      tableName,
      asked
        .filter(({ table }) => table === tableName)
        .flatMap((one) => one.ids),
    );
    const unknown = asked.find(
      (one) =>
        one.table === tableName &&
        one.ids.some(
          (linked) => !there.has(linked) || unseen(one.column.id, linked),
        ),
    );
    if (unknown !== undefined) {
      throw new BadRequestError(
        `${unknown.column.name} links to a record that no longer exists`,
      );
    }
  }
}

// Keeps the records asked for from being removed until the transaction ends, for links saved at once,
// with those the columns asked for link to now, since a save keeps the ones the role can't see.
export async function keepLinkedRecords(
  reader: Reader,
  columns: readonly ColumnInfo[],
  requested: RequestedLinks,
  current: Recorded | undefined,
): Promise<void> {
  const asked = new Map(Object.entries(requested));
  const held = new Map(Object.entries(current ?? {}));
  for (const tableName of linkedTableSchema.options) {
    const ids = columns
      .filter(
        ({ id, linkedTable }) => linkedTable === tableName && asked.has(id),
      )
      .flatMap(({ id }) => [
        ...(asked.get(id) ?? []),
        ...(linkedRecordsOf(held.get(valueField(id)))?.ids ?? []),
      ]);
    await existingAmong(reader, tableName, ids, true);
  }
}

// The people requests ask to link to, so who of them is hidden is read once for them all.
export const peopleAsked = (
  columns: readonly ColumnInfo[],
  requests: readonly { linked?: RequestedLinks | undefined }[],
): string[] => {
  const toPeople = new Set(
    columns.flatMap(({ id, linkedTable }) =>
      linkedTable === "people" ? [id] : [],
    ),
  );
  return requests.flatMap(({ linked }) =>
    Object.entries(linked ?? {}).flatMap(([columnId, ids]) =>
      toPeople.has(columnId) ? (ids ?? []) : [],
    ),
  );
};

// What a save's links are checked against: who is hidden from the editor, and, for a change, the
// record as the editor's drafts make it and as it is live.
export interface LinksBefore {
  hidden: HiddenReader;
  // Who the editor can't link anew, where that is more than those hidden, as on the plan, which shows
  // someone who has left only where it already names them.
  untold?: ReadonlySet<string> | undefined;
  current?: Recorded | undefined;
  record?: { kind: string; id: string; live: Recorded | undefined } | undefined;
}

const linksIn = (version: Recorded | undefined, field: string): string[] =>
  linkedPeopleOf(new Map(Object.entries(version ?? {})).get(field));

// A record's published draft, or none.
export async function publishedDraft(
  reader: Reader,
  { kind, id }: Pick<NonNullable<LinksBefore["record"]>, "kind" | "id">,
): Promise<Recorded | undefined> {
  const [published] = await reader
    .select({ fields: drafts.fields })
    .from(drafts)
    .where(and(eq(drafts.recordType, kind), eq(drafts.recordId, id)));
  return published?.fields;
}

// A field's links beneath the editor's own change: as the published draft has them, where it changes
// them, then as they are live.
async function linksBeneath(
  reader: Reader,
  record: NonNullable<LinksBefore["record"]>,
  field: string,
): Promise<string[][]> {
  const published = await publishedDraft(reader, record);
  return [
    ...(Object.hasOwn(published ?? {}, field)
      ? [linksIn(published, field)]
      : []),
    linksIn(record.live, field),
  ];
}

// Refuses, in the words given, putting back values that would take away a link to someone the undoer
// can't see, made since, such as by publishing alongside another user's change.
export async function refuseLosingHidden(
  reader: Reader,
  undoer: Actor,
  undone: readonly { now: Recorded; old: ReadonlyMap<string, unknown> }[],
  today: string,
  refusal: string,
): Promise<void> {
  const values = undone.flatMap(({ now, old }) => {
    const held = new Map(Object.entries(now));
    return [...old].map(([field, was]) => ({ was, is: held.get(field) }));
  });
  const hidden = await hiddenPeople(
    reader,
    undoer,
    values.flatMap(({ is }) => linkedPeopleOf(is)),
    "people",
    today,
  );
  if (values.some(({ was, is }) => losesHidden(was, is, hidden))) {
    throw new ConflictError(refusal);
  }
}

// The links asked for in each column, with the people the editor doesn't see kept where they were,
// refusing one they don't see anywhere else as one who doesn't exist.
export async function linksAsked(
  reader: Reader,
  columns: readonly ColumnInfo[],
  requested: RequestedLinks,
  { hidden, untold, current, record }: LinksBefore,
): Promise<RequestedLinks> {
  if (!hidden.hides) {
    await refuseUnknownRecords(reader, columns, requested, () => false);
    return requested;
  }
  const toPeople = columns.flatMap((column) => {
    const ids = new Map(Object.entries(requested)).get(column.id);
    return column.linkedTable !== "people" || ids === undefined
      ? []
      : [
          {
            column,
            ids: ids ?? [],
            before: linksIn(current, valueField(column.id)),
          },
        ];
  });
  const unseen = await hidden.among(
    toPeople.flatMap(({ ids, before }) => [...ids, ...before]),
  );
  await refuseUnknownRecords(
    reader,
    columns,
    requested,
    (columnId, id) =>
      (untold ?? unseen).has(id) &&
      !linksIn(current, valueField(columnId)).includes(id),
  );
  const saved: [string, string[]][] = [];
  for (const { column, ids, before } of toPeople) {
    const clears =
      ids.length === 0 && before.some((linked) => !unseen.has(linked));
    const beneath =
      clears && !column.multiple && record !== undefined
        ? await linksBeneath(reader, record, valueField(column.id))
        : [];
    // Refused as it would be with nobody hidden there, so the answer doesn't tell of them.
    if (clears && column.required) {
      throw new BadRequestError(`${column.name} must be filled in`);
    }
    const links = linksSaved(
      ids,
      [before, ...beneath],
      await hidden.among(beneath.flat()),
      column.multiple,
    );
    // Someone removed since can't be linked again, so isn't kept.
    const kept = links.filter((id) => !ids.includes(id));
    const there = await existingAmong(reader, "people", kept);
    saved.push([
      column.id,
      links.filter((id) => ids.includes(id) || there.has(id)),
    ]);
  }
  return { ...requested, ...Object.fromEntries(saved) };
}

// Said of a record still linked to from a column the approver can't see, which isn't named.
const linkedFromUnseen = "A column this role can't see still links to this";

// Changes with the links they would put back to records since removed left out, as removing a record
// takes private pages' links to it for good.
export async function withoutGoneLinks<Row extends { oldValue: unknown }>(
  reader: Reader,
  rows: readonly Row[],
): Promise<Row[]> {
  const asked = rows.flatMap(({ oldValue }) => linkedRecordsOf(oldValue) ?? []);
  const held = new Set<string>();
  for (const tableName of linkedTableSchema.options) {
    const ids = asked
      .filter(({ table }) => table === tableName)
      .flatMap((one) => one.ids);
    for (const id of await existingAmong(reader, tableName, ids, true))
      held.add(id);
  }
  return rows.map((row) => {
    const linked = linkedRecordsOf(row.oldValue);
    if (linked === undefined) return row;
    const ids = linked.ids.filter((id) => held.has(id));
    return {
      ...row,
      oldValue: ids.length === 0 ? null : { [linked.table]: ids },
    };
  });
}

// Frees records being removed of the links to them: refused while another record's value links to
// one, as a choice in use can't be removed, unless that record is removed with them, and private
// pages' links are removed. The column is named only to an approver who sees it, by the shared rule.
export async function unlinkRemovals(
  transaction: Transaction,
  tableName: RemovedTable,
  removed: readonly string[],
  approver: Actor,
): Promise<void> {
  await removePrivateLinks(transaction, tableName, removed);
  await refuseLinkedRemovals(transaction, tableName, removed, approver);
}

async function refuseLinkedRemovals(
  reader: Reader,
  tableName: RemovedTable,
  removed: readonly string[],
  approver: Actor,
): Promise<void> {
  if (removed.length === 0) return;
  // The table is one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  const owns = removalOwners[tableName];
  const linked = fieldValues[linkedValueColumn(tableName)];
  const [inUse] = await reader
    .select({
      column: fields.name,
      tableName: fields.tableName,
      visibility: fields.visibility,
      linkedTable: fields.linkedTable,
    })
    .from(fieldValues)
    .innerJoin(fields, eq(fields.id, fieldValues.fieldId))
    .where(
      and(
        inArray(linked, [...removed]),
        isNull(fieldValues.privateRowId),
        or(isNull(owns), notInArray(owns, [...removed])),
      ),
    )
    .limit(1);
  if (inUse !== undefined) {
    throw new ConflictError(
      seesColumn(approver, {
        ...inUse,
        tier: storedTier(inUse.visibility),
      })
        ? `This is linked from ${inUse.column}; remove that link first`
        : linkedFromUnseen,
    );
  }
}
