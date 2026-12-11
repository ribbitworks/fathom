// SPDX-License-Identifier: Apache-2.0

// The values of columns on people, planned hires, the plan's records and private rows, and
// how they are recorded in the change history. Part of the data access layer.

import { readToday } from "./today.ts";
import { readDatedValues } from "./dated-reads.ts";
import { singleValue } from "./held-values.ts";
import { mostSensitive, storedTier } from "../access.ts";
import {
  type LinkedRecords,
  linkedValueColumn,
  typeHolding,
  typeOf,
} from "./column-types.ts";
import { readDataClasses } from "./data-classes.ts";
import { fileOrder } from "./files.ts";
import {
  type Database,
  fieldOfValue,
  fields,
  fieldValues,
  files,
  inChunks,
  listItems,
  lists,
  type Reader,
  valueField,
} from "@fathom/db";
import {
  builtInFieldNames,
  builtInColumnTiers,
  type BuiltInTiers,
  type ColumnTable,
  type Duration,
  type FileRef,
  fileRefSchema,
  isAddedColumnId,
  type Link,
  linkedTableSchema,
  lookupShownTier,
  type RecordTable,
  tableRecordKinds,
  type Tier,
} from "@fathom/shared";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";

export { fieldOfValue, valueField } from "@fathom/db";

// The name a draft's reader knows a field by: an added column's value by its column, any other field
// by its own name.
export const readerKeyOf = (field: string): string =>
  fieldOfValue(field) ?? field;

export type FieldRow = typeof fields.$inferSelect;

// The kinds of record that hold values in added columns, each in its own owner column.
const ownerColumns = {
  person: { column: fieldValues.personId, key: "personId" },
  "planned-hire": { column: fieldValues.plannedHireId, key: "plannedHireId" },
  feature: { column: fieldValues.featureId, key: "featureId" },
  activity: { column: fieldValues.activityId, key: "activityId" },
  proposal: { column: fieldValues.proposalId, key: "proposalId" },
  project: { column: fieldValues.projectId, key: "projectId" },
  customer: { column: fieldValues.customerId, key: "customerId" },
  milestone: { column: fieldValues.milestoneId, key: "milestoneId" },
  release: { column: fieldValues.releaseId, key: "releaseId" },
  "release-stream": {
    column: fieldValues.releaseStreamId,
    key: "releaseStreamId",
  },
  "private-row": { column: fieldValues.privateRowId, key: "privateRowId" },
} as const;

export type ValueOwner = keyof typeof ownerColumns;

// Each owner column of the values table, by the key a row read with ownerColumnsByKey names it.
export const ownerColumnsByKey = Object.fromEntries(
  Object.values(ownerColumns).map(({ column, key }) => [key, column]),
) as {
  [
    Owner in ValueOwner as (typeof ownerColumns)[Owner]["key"]
  ]: (typeof ownerColumns)[Owner]["column"];
};

// The kinds of record holding each table's added columns' values, the table's own records first.
export const valueOwnersOf: Readonly<
  Record<ColumnTable, readonly [ValueOwner, ...ValueOwner[]]>
> = {
  people: ["person", "planned-hire"],
  features: [tableRecordKinds.features],
  activities: [tableRecordKinds.activities],
  proposals: [tableRecordKinds.proposals],
  projects: [tableRecordKinds.projects],
  customers: [tableRecordKinds.customers],
  milestones: [tableRecordKinds.milestones],
  releases: [tableRecordKinds.releases],
  schedules: [tableRecordKinds.schedules],
};

// The tables other than People, by the one kind of record that alone holds their values.
export const soleOwnerTableOf = Object.fromEntries(
  Object.entries(tableRecordKinds).map(([table, kind]) => [kind, table]),
) as {
  [Table in RecordTable as (typeof tableRecordKinds)[Table]]: Table;
} satisfies Partial<Record<ValueOwner, ColumnTable>>;

export type SoleOwner = keyof typeof soleOwnerTableOf;

export const soleOwners = Object.keys(soleOwnerTableOf) as SoleOwner[];

// The table a private page's columns are on, each column naming its page.
export const privateTable = "private";

export const ownerColumn = (owner: ValueOwner) =>
  // The owner is always one of the fixed kinds above.
  // eslint-disable-next-line security/detect-object-injection
  ownerColumns[owner].column;

export const ownerKey = <Owner extends ValueOwner>(
  owner: Owner,
): (typeof ownerColumns)[Owner]["key"] =>
  // The owner is always one of the fixed kinds above.
  // eslint-disable-next-line security/detect-object-injection
  ownerColumns[owner].key;

// A column with the tier of its values, which is its list's visibility, or a web link column's own,
// and whether its list is retired.
export interface ColumnInfo extends FieldRow {
  tier: Tier;
  listRetired: boolean;
}

// A table's columns, carrying the tiers of its built-in details, so every tier worked out from the
// columns read has them, and the day they're read on, which a planned reporting line's tier needs.
export type TableColumns = readonly ColumnInfo[] &
  BuiltInTiers & { readonly today: string };

export async function readBuiltInTiers(reader: Reader): Promise<BuiltInTiers> {
  return {
    positionTier: await builtInTier(reader, "positions"),
    stateTier: await builtInTier(reader, "hiring-states"),
    dataClasses: await readDataClasses(reader),
  };
}

// The tiers of the built-in details a column set carries, apart from the columns.
export const builtInTiersOf = ({
  positionTier,
  stateTier,
  dataClasses,
}: BuiltInTiers): BuiltInTiers => ({ positionTier, stateTier, dataClasses });

// The tier of a built-in list's values: its live visibility, or the most sensitive tier when the
// list cannot be read, rather than trusted.
export async function builtInTier(reader: Reader, key: string): Promise<Tier> {
  const [list] = await reader
    .select({ visibility: lists.visibility })
    .from(lists)
    .where(eq(lists.builtIn, key));
  return storedTier(list?.visibility);
}

// Every column on a table, people's by default, with the tier of its values. A change to the
// records' values locks the columns against change until it is saved, so a column cannot become
// required, or take one choice, while values that would not fit are being saved.
export async function readColumns(
  reader: Reader,
  lock = false,
  table: ColumnTable = "people",
): Promise<TableColumns> {
  if (lock) {
    await reader
      .select({ id: fields.id })
      .from(fields)
      .where(eq(fields.tableName, table))
      .for("share");
  }
  const columns = await columnsWhere(reader, eq(fields.tableName, table));
  return Object.assign(columns, await readBuiltInTiers(reader), {
    today: await readToday(reader),
  });
}

// A private page's columns, with the tier of their values.
export const readPageColumns = (
  reader: Reader,
  pageId: string,
): Promise<ColumnInfo[]> => columnsWhere(reader, eq(fields.pageId, pageId));

// The columns of several private pages, each naming its page.
export const readPagesColumns = (
  reader: Reader,
  pageIds: readonly string[],
): Promise<ColumnInfo[]> =>
  columnsWhere(reader, inArray(fields.pageId, [...pageIds]));

// The columns given, with the tier of their values, as they are now.
export const readColumnsById = (
  reader: Reader,
  ids: readonly string[],
): Promise<ColumnInfo[]> => columnsWhere(reader, inArray(fields.id, [...ids]));

async function columnsWhere(
  reader: Reader,
  condition: SQL,
): Promise<ColumnInfo[]> {
  const rows = await reader
    .select({
      field: fields,
      visibility: lists.visibility,
      retired: lists.retired,
    })
    .from(fields)
    .leftJoin(lists, eq(lists.id, fields.listId))
    .where(condition)
    .orderBy(asc(fields.id));
  return withShownTiers(
    reader,
    rows.map(({ field, visibility, retired }) => ({
      ...field,
      tier: valuesTier(field, visibility),
      listRetired: retired ?? false,
    })),
  );
}

// The columns given, a lookup on a private page taking the class of the column it shows where that
// is stricter. Nothing holds a shown column's class to a private lookup's, since nobody else sees a
// page, so its maker sees what it shows only while they see that column.
async function withShownTiers(
  reader: Reader,
  columns: ColumnInfo[],
): Promise<ColumnInfo[]> {
  // A page's lookup is kept only with what it shows, as checkedPageField checks.
  const lookups = new Map(
    columns.flatMap((column) =>
      column.tableName === privateTable &&
      column.type === "lookup" &&
      column.lookupShows !== null
        ? [[column, column.lookupShows] as const]
        : [],
    ),
  );
  if (lookups.size === 0) return columns;
  const shownIds = [...lookups.values()].filter(isAddedColumnId);
  const shown = new Map(
    (shownIds.length === 0 ? [] : await readColumnsById(reader, shownIds)).map(
      ({ id, tier }) => [id, tier],
    ),
  );
  const builtIn = await readBuiltInTiers(reader);
  return columns.map((column) => {
    const shows = lookups.get(column);
    if (shows === undefined) return column;
    const tier = lookupShownTier(
      linkedTableSchema.parse(column.linkedTable),
      shows,
      builtIn,
      (id) => shown.get(id),
    );
    return tier === undefined
      ? column
      : { ...column, tier: mostSensitive([column.tier, tier]) };
  });
}

// Each of People's columns, built-in and added, by key, with its name and the class of its values.
// A column as its class is checked: its name, as people read it, its tier, and, for a Record
// column, the table it links to, which a reader must see too.
export interface ClassedColumn {
  name: string;
  tier: Tier;
  // A private page's columns are on no table of Fathom's own.
  table: ColumnTable | "private";
  linkedTable?: string | null;
}

export function columnClasses(
  columns: TableColumns,
): Map<string, ClassedColumn> {
  return new Map([
    ...[...builtInColumnTiers(columns)].map(
      ([key, tier]): [string, ClassedColumn] => [
        key,
        // Every built-in column of People is named.
        { name: String(builtInFieldNames.get(key)), tier, table: "people" },
      ],
    ),
    ...columns.map((column): [string, ClassedColumn] => [
      column.id,
      {
        name: column.name,
        tier: column.tier,
        table: "people",
        linkedTable: column.linkedTable,
      },
    ]),
  ]);
}

// A live column's tier, given the visibility of its own list, read with it.
export const valuesTier = (
  field: FieldRow,
  listVisibility: string | null,
): Tier => {
  const type = typeOf(field);
  return type.tier(type.settings(field), () => storedTier(listVisibility));
};

// A column's value for one person, as the change history records it: the chosen choices, a link, a
// note, a number, a ticked box, a text, a day, a length, an effort in hours, or the records it links
// to, by their table.
export type FieldValue =
  | string[]
  | Link
  | string
  | number
  | true
  | { text: string }
  | { date: string }
  | Duration
  | { hours: number }
  | LinkedRecords
  | { files: FileRef[] };

// Each record's values, by record and column, for the records and columns given: chosen choices in
// their list's order, links, notes, numbers, ticked boxes, texts, days, lengths, efforts, linked
// records and files. A person's columns that change over time give the value in force on the day
// given, or today.
export async function readValues(
  reader: Reader,
  recordIds: readonly string[],
  fieldIds: readonly string[],
  owner: ValueOwner,
  day?: string,
): Promise<Map<string, Map<string, FieldValue>>> {
  const values = new Map<string, Map<string, FieldValue>>();
  for (const [recordId, byField] of await readChoices(
    reader,
    recordIds,
    fieldIds,
    owner,
  )) {
    values.set(recordId, new Map(byField));
  }
  for (const read of [readSingleValues, readLinked, readFiles]) {
    for (const [recordId, byField] of await read(
      reader,
      recordIds,
      fieldIds,
      owner,
    )) {
      const held = values.get(recordId) ?? new Map<string, FieldValue>();
      for (const [fieldId, value] of byField) held.set(fieldId, value);
      values.set(recordId, held);
    }
  }
  if (owner !== "person" || recordIds.length === 0 || fieldIds.length === 0) {
    return values;
  }
  // A column changing over time keeps its values in dated_values alone, so none of them is read
  // twice.
  for (const [recordId, byField] of await readDatedValues(
    reader,
    recordIds,
    fieldIds,
    day ?? (await readToday(reader)),
  )) {
    values.set(
      recordId,
      new Map([...(values.get(recordId) ?? []), ...byField]),
    );
  }
  return values;
}

// Each record's chosen choices, by record and column, in their list's order.
async function readChoices(
  reader: Reader,
  recordIds: readonly string[],
  fieldIds: readonly string[],
  owner: ValueOwner,
): Promise<Map<string, Map<string, string[]>>> {
  const values = new Map<string, Map<string, string[]>>();
  if (recordIds.length === 0 || fieldIds.length === 0) return values;
  const rows = await reader
    .select({
      recordId: ownerColumn(owner),
      fieldId: fieldValues.fieldId,
      choiceId: fieldValues.choiceId,
    })
    .from(fieldValues)
    .innerJoin(listItems, eq(listItems.id, fieldValues.choiceId))
    .where(
      and(
        inArray(ownerColumn(owner), [...recordIds]),
        inArray(fieldValues.fieldId, [...fieldIds]),
      ),
    )
    .orderBy(asc(listItems.position), asc(listItems.id));
  for (const { fieldId, choiceId, ...row } of rows) {
    // Values found by their record always have one.
    const recordId = String(row.recordId);
    const byField = values.get(recordId) ?? new Map<string, string[]>();
    // Joined to their choice, so never null.
    byField.set(fieldId, [...(byField.get(fieldId) ?? []), String(choiceId)]);
    values.set(recordId, byField);
  }
  return values;
}

// Each record's values in columns holding one value each, by record and column, in one read. The
// database sets a link's text with its address, and a length's unit with its amount. An Effort
// column keeps its hours where a Number column keeps its number, so its type tells them apart.
async function readSingleValues(
  reader: Reader,
  recordIds: readonly string[],
  fieldIds: readonly string[],
  owner: ValueOwner,
): Promise<Map<string, Map<string, FieldValue>>> {
  const found = new Map<string, Map<string, FieldValue>>();
  if (recordIds.length === 0 || fieldIds.length === 0) return found;
  for (const { fieldId, ...row } of await selectSingleValues(
    reader,
    recordIds,
    fieldIds,
    owner,
  )) {
    const recordId = String(row.recordId);
    const byField = found.get(recordId) ?? new Map<string, FieldValue>();
    byField.set(fieldId, singleValue(row));
    found.set(recordId, byField);
  }
  return found;
}

function selectSingleValues(
  reader: Reader,
  recordIds: readonly string[],
  fieldIds: readonly string[],
  owner: ValueOwner,
) {
  return reader
    .select({
      recordId: ownerColumn(owner),
      fieldId: fieldValues.fieldId,
      type: fields.type,
      linkAddress: fieldValues.linkAddress,
      linkText: fieldValues.linkText,
      note: fieldValues.note,
      number: fieldValues.number,
      flag: fieldValues.flag,
      text: fieldValues.text,
      date: fieldValues.date,
      durationAmount: fieldValues.durationAmount,
      durationUnit: fieldValues.durationUnit,
    })
    .from(fieldValues)
    .innerJoin(fields, eq(fields.id, fieldValues.fieldId))
    .where(
      and(
        inArray(ownerColumn(owner), [...recordIds]),
        inArray(fieldValues.fieldId, [...fieldIds]),
        or(
          isNotNull(fieldValues.linkAddress),
          isNotNull(fieldValues.note),
          isNotNull(fieldValues.number),
          isNotNull(fieldValues.flag),
          isNotNull(fieldValues.text),
          isNotNull(fieldValues.date),
          isNotNull(fieldValues.durationAmount),
        ),
      ),
    );
}

// The rows of columns holding several values each, as each record's value in each column, its
// items kept in the rows' order.
function heldSeveral<Item, Value>(
  rows: readonly { recordId: unknown; fieldId: string; item: Item }[],
  valueOf: (items: Item[]) => Value,
): Map<string, Map<string, Value>> {
  const items = new Map<string, Map<string, Item[]>>();
  for (const { recordId, fieldId, item } of rows) {
    const byField = items.get(String(recordId)) ?? new Map<string, Item[]>();
    byField.set(fieldId, [...(byField.get(fieldId) ?? []), item]);
    items.set(String(recordId), byField);
  }
  return new Map(
    [...items].map(([recordId, byField]) => [
      recordId,
      new Map([...byField].map(([fieldId, held]) => [fieldId, valueOf(held)])),
    ]),
  );
}

// The link a row of the values table holds, from whichever of the tables' link columns holds it, as
// a row holds one value.
const linkedId = sql<string>`coalesce(${sql.join(
  linkedTableSchema.options.map(
    (table) => fieldValues[linkedValueColumn(table)],
  ),
  sql`, `,
)})`;

// Each record's linked records, by record and column, in the order of their identifiers, the order
// they are saved in, so a value saved again unchanged compares equal.
async function readLinked(
  reader: Reader,
  recordIds: readonly string[],
  fieldIds: readonly string[],
  owner: ValueOwner,
): Promise<Map<string, Map<string, LinkedRecords>>> {
  if (recordIds.length === 0 || fieldIds.length === 0) return new Map();
  const rows = await reader
    .select({
      recordId: ownerColumn(owner),
      fieldId: fieldValues.fieldId,
      linkedTable: fields.linkedTable,
      linkedId,
    })
    .from(fieldValues)
    .innerJoin(fields, eq(fields.id, fieldValues.fieldId))
    .where(
      and(
        inArray(ownerColumn(owner), [...recordIds]),
        inArray(fieldValues.fieldId, [...fieldIds]),
        isNotNull(fields.linkedTable),
      ),
    )
    .orderBy(asc(linkedId));
  return heldSeveral(
    rows.map(({ linkedTable, linkedId: id, ...row }) => ({
      ...row,
      item: { table: linkedTableSchema.parse(linkedTable), id },
    })),
    (items) =>
      items.reduce<LinkedRecords>(
        (held, { table, id }) => ({
          ...held,
          // The table is always one of the fixed linked tables.
          // eslint-disable-next-line security/detect-object-injection
          [table]: [...(held[table] ?? []), id],
        }),
        {},
      ),
  );
}

// Each record's files, by record and column, with their details, in one read for the whole table,
// in the order a save keeps them.
async function readFiles(
  reader: Reader,
  recordIds: readonly string[],
  fieldIds: readonly string[],
  owner: ValueOwner,
): Promise<Map<string, Map<string, { files: FileRef[] }>>> {
  if (recordIds.length === 0 || fieldIds.length === 0) return new Map();
  const rows = await reader
    .select({
      recordId: ownerColumn(owner),
      fieldId: fieldValues.fieldId,
      id: files.id,
      name: files.name,
      type: files.type,
      size: files.size,
    })
    .from(fieldValues)
    .innerJoin(files, eq(files.id, fieldValues.fileId))
    .where(
      and(
        inArray(ownerColumn(owner), [...recordIds]),
        inArray(fieldValues.fieldId, [...fieldIds]),
      ),
    )
    .orderBy(...fileOrder);
  return heldSeveral(
    rows.map(({ recordId, fieldId, ...file }) => ({
      recordId,
      fieldId,
      item: fileRefSchema.parse(file),
    })),
    (held) => ({ files: held }),
  );
}

// The names of the added columns' values any version of a record holds.
export const valueFieldsIn = (
  ...versions: (Record<string, unknown> | undefined)[]
): string[] => [
  ...new Set(
    versions.flatMap((version) =>
      Object.keys(version ?? {}).filter(
        (field) => fieldOfValue(field) !== null,
      ),
    ),
  ),
];

// Values as a record holds them, by the name of each column's field, leaving out those with nothing
// chosen.
export function recordedValues(
  values: ReadonlyMap<string, FieldValue>,
): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const [fieldId, value] of values) {
    if (typeHolding(value) !== undefined) {
      record[valueField(fieldId)] = structuredClone(value);
    }
  }
  return record;
}

// The rows that hold a value as the change history records it: one for each choice or linked
// record, or one for a link, a note, a number, a ticked box, a text, or a day. Anything else holds
// nothing.
export function valueRows(
  recordId: string,
  fieldId: string,
  value: unknown,
  owner: ValueOwner,
): (typeof fieldValues.$inferInsert)[] {
  const held = { fieldId, [ownerKey(owner)]: recordId };
  return (typeHolding(value)?.rows(value) ?? []).map((columns) => ({
    ...columns,
    ...held,
  }));
}

export type ValueRow = ReturnType<typeof valueRows>[number];

// Removes a record's value for a column.
export async function deleteValues(
  transaction: Pick<Database, "delete">,
  recordId: string,
  fieldId: string,
  owner: ValueOwner,
): Promise<void> {
  await transaction
    .delete(fieldValues)
    .where(
      and(eq(ownerColumn(owner), recordId), eq(fieldValues.fieldId, fieldId)),
    );
}

export async function insertValues(
  transaction: Pick<Database, "insert">,
  rows: readonly ValueRow[],
): Promise<void> {
  for (const chunk of inChunks(rows)) {
    await transaction.insert(fieldValues).values(chunk);
  }
}

// Writes each value whose column and choices are live, and returns the rest, which use a column or
// choice only drafted to be added, to be written once those are approved. Values written before the
// columns are approved are checked against any change to a live column approved with them.
export async function insertLiveValues(
  transaction: Pick<Database, "insert" | "select">,
  values: readonly (readonly ValueRow[])[],
): Promise<(readonly ValueRow[])[]> {
  const rows = values.flat();
  const fieldIds = [...new Set(rows.map(({ fieldId }) => fieldId))];
  const choiceIds = [
    ...new Set(rows.flatMap(({ choiceId }) => choiceId ?? [])),
  ];
  const liveFields = new Set(
    fieldIds.length === 0
      ? []
      : (
          await transaction
            .select({ id: fields.id })
            .from(fields)
            .where(inArray(fields.id, fieldIds))
        ).map(({ id }) => id),
  );
  const liveChoices = new Set(
    choiceIds.length === 0
      ? []
      : (
          await transaction
            .select({ id: listItems.id })
            .from(listItems)
            .where(inArray(listItems.id, choiceIds))
        ).map(({ id }) => id),
  );
  const isLive = (row: ValueRow) =>
    liveFields.has(row.fieldId) &&
    (row.choiceId === undefined ||
      row.choiceId === null ||
      liveChoices.has(row.choiceId));
  const now = values.filter((value) => value.every(isLive));
  await insertValues(transaction, now.flat());
  return values.filter((value) => !value.every(isLive));
}

// Replaces a person's or planned hire's value for a column, as the change history records it.
export async function writeValues(
  transaction: Pick<Database, "delete" | "insert">,
  recordId: string,
  fieldId: string,
  value: unknown,
  owner: ValueOwner,
): Promise<void> {
  await deleteValues(transaction, recordId, fieldId, owner);
  await insertValues(transaction, valueRows(recordId, fieldId, value, owner));
}

// The labels of the choices given, by choice.
export async function choiceLabels(
  reader: Reader,
  choiceIds: readonly string[],
): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  for (const chunk of inChunks([...new Set(choiceIds)])) {
    for (const { id, label } of await reader
      .select({ id: listItems.id, label: listItems.label })
      .from(listItems)
      .where(inArray(listItems.id, chunk))) {
      labels.set(id, label);
    }
  }
  return labels;
}

// Choices in list order, so values compare and are recorded the same way however they were sent.
export async function inListOrder(
  reader: Reader,
  choiceIds: readonly string[],
): Promise<{ id: string; listId: string; retired: boolean }[]> {
  if (choiceIds.length === 0) return [];
  return reader
    .select({
      id: listItems.id,
      listId: listItems.listId,
      retired: listItems.retired,
    })
    .from(listItems)
    .where(inArray(listItems.id, [...new Set(choiceIds)]))
    .orderBy(asc(listItems.position), asc(listItems.id));
}
