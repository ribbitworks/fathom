// SPDX-License-Identifier: Apache-2.0

// What each type of added column keeps and holds, so a new type is added in one place. Part of the
// data access layer.

import {
  type Calculation,
  calculationSchema,
  type ClassAccess,
  type ColumnValue,
  type Duration,
  durationSchema,
  type DurationUnit,
  durationUnitSchema,
  type ColumnValueMap,
  type ColumnValues,
  type FieldType,
  fieldTypeSchema,
  fileLimits,
  type FileRef,
  fileRefSchema,
  isDay,
  isEffortHours,
  isLink,
  isNumberValue,
  type LinkedTable,
  linkedTableSchema,
  noColumnValues,
  columnTableOf,
  seesClass,
  seesColumnOf,
  seesLinkedTable,
  textProblem,
  type Tier,
} from "@fathom/shared";
import { type fieldValues, linkedTableRows } from "@fathom/db";
import { storedTier } from "../access.ts";
import { text as textOf } from "./reporting.ts";

// The settings a column keeps that depend on its type.
export interface TypeSettings {
  type: FieldType;
  listId: string | null;
  visibility: Tier | null;
  multiple: boolean;
  // The table a link column links to; null for every other type.
  linkedTable: LinkedTable | null;
  // The unit a Duration column's bare number takes; null for every other type.
  unit: DurationUnit | null;
  // How a calculated column works out its values; null for every other type.
  calculation: Calculation | null;
  // The Record column a lookup follows and the column it shows; null for every other type.
  lookupVia: string | null;
  lookupShows: string | null;
}

const noLinkedTable = { linkedTable: null } as const;

const noLookup = { lookupVia: null, lookupShows: null } as const;

// A record's values as a draft shows them live: choices, and each map's values, by column.
export interface LiveValues extends ColumnValues {
  values: Record<string, string[]>;
}

export const noLiveValues = (): LiveValues => ({
  values: {},
  ...noColumnValues(),
});

export interface ColumnType {
  type: FieldType;
  // The settings a column of this type keeps, from those recorded or asked for.
  settings: (field: Record<string, unknown>) => TypeSettings;
  // The tier of the column's values, given the tier of each list as it should be read.
  tier: (settings: TypeSettings, listTier: (listId: string) => Tier) => Tier;
  // How many values a recorded value holds, none for one this type does not hold.
  count: (value: unknown) => number;
  // Whether a recorded value fits the column, other than whether one is required, given the list
  // each choice belongs to.
  fits: (
    settings: Pick<TypeSettings, "listId" | "multiple"> & {
      linkedTable: string | null;
    },
    value: unknown,
    listOf: ReadonlyMap<string, string>,
  ) => boolean;
  // Adds a record's live value, or that it has none, to what its draft shows.
  showLive: (live: LiveValues, columnId: string, value: unknown) => void;
  // The values table's columns that hold a recorded value this type holds, one set for each row.
  rows: (value: unknown) => ValueColumns[];
}

export type ValueColumns = Partial<typeof fieldValues.$inferInsert>;

const choices = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : [];

const choice: ColumnType = {
  type: "choice",
  settings: (field) => ({
    type: "choice",
    listId: String(field.listId),
    visibility: null,
    multiple: field.multiple === true,
    ...noLinkedTable,
    unit: null,
    calculation: null,
    ...noLookup,
  }),
  tier: ({ listId }, listTier) => listTier(String(listId)),
  count: (value) => choices(value).length,
  fits: ({ listId, multiple }, value, listOf) => {
    const chosen = choices(value);
    return (
      (multiple || chosen.length <= 1) &&
      chosen.every((choiceId) => listOf.get(choiceId) === listId)
    );
  },
  showLive: (live, columnId, value) => {
    // The column is the person's own, named by their draft.
    // eslint-disable-next-line security/detect-object-injection
    live.values[columnId] = choices(value);
  },
  rows: (value) => choices(value).map((choiceId) => ({ choiceId })),
};

// The settings and tier of a column with a visibility of its own, rather than a list's.
const withOwnVisibility = (
  type: Exclude<FieldType, "choice" | "record">,
): Pick<ColumnType, "settings" | "tier"> => ({
  settings: (field) => ({
    type,
    listId: null,
    visibility: storedTier(field.visibility),
    multiple: false,
    unit:
      type === "duration"
        ? (durationUnitSchema.safeParse(field.unit).data ?? null)
        : null,
    calculation: calculationSchema.safeParse(field.calculation).data ?? null,
    ...(type === "lookup"
      ? {
          // A lookup keeps its Record column's linked table, so it is seen as that column is; none
          // until the server has found that column.
          linkedTable:
            linkedTableSchema.safeParse(field.linkedTable).data ?? null,
          lookupVia: textOf(field.lookupVia),
          lookupShows: textOf(field.lookupShows),
        }
      : { ...noLinkedTable, ...noLookup }),
  }),
  tier: ({ visibility }) => storedTier(visibility),
});

// No value, as a column of one value records it once its value is removed.
const isNone = (value: unknown) =>
  value === undefined ||
  value === null ||
  (Array.isArray(value) && value.length === 0);

// A type of column holding one value: which recorded values it holds, how one fits the column, if
// not by being held or none, its live map and how a held value shows there, and its values table's
// columns.
function holdingOne<Held, Map extends ColumnValueMap>({
  type,
  holds,
  fits = (_settings, value) => holds(value) || isNone(value),
  map,
  shown,
  row,
}: {
  type: Exclude<FieldType, "choice" | "record">;
  holds: (value: unknown) => value is Held;
  fits?: ColumnType["fits"];
  map: Map;
  shown: (held: Held) => ColumnValue<Map>;
  row: (held: Held) => ValueColumns;
}): ColumnType {
  return {
    type,
    ...withOwnVisibility(type),
    count: (value) => (holds(value) ? 1 : 0),
    fits,
    showLive: (live, columnId, value) => {
      if (holds(value)) {
        // The map is the type's own, and the column the person's own, named by their draft.
        // eslint-disable-next-line security/detect-object-injection
        Object.assign(live[map], { [columnId]: shown(value) });
      }
    },
    rows: (value) => (holds(value) ? [row(value)] : []),
  };
}

const link = holdingOne({
  type: "link",
  holds: isLink,
  map: "links",
  shown: ({ address, text }) => ({ address, text }),
  row: ({ address, text }) => ({ linkAddress: address, linkText: text }),
});

export const isNote = (value: unknown): value is string =>
  typeof value === "string" && value !== "";

const note = holdingOne({
  type: "note",
  holds: isNote,
  map: "notes",
  shown: (held) => held,
  row: (held) => ({ note: held }),
});

export const isNumber = (value: unknown): value is number =>
  typeof value === "number";

const number = holdingOne({
  type: "number",
  holds: isNumber,
  fits: (_settings, value) => isNumberValue(value) || isNone(value),
  map: "numbers",
  shown: (held) => held,
  row: (held) => ({ number: held }),
});

// An unticked box is recorded as no value.
export const isFlag = (value: unknown): value is true => value === true;

const flag = holdingOne({
  type: "flag",
  holds: isFlag,
  map: "flags",
  shown: (): true => true,
  row: (): ValueColumns => ({ flag: true }),
});

// A value recorded as an object of one key, such as { text: "North 4-12" }, so a text or a day is
// never taken for a note, which is recorded as its own string, an effort never for a number, which
// is recorded as its own number, and none of them for each other.
const recordedAs =
  <Key extends string, Held>(
    key: Key,
    holds: (held: unknown) => held is Held,
  ) =>
  (value: unknown): value is Record<Key, Held> => {
    if (typeof value !== "object" || value === null) return false;
    const entries = Object.entries(value);
    return (
      entries.length === 1 && entries[0]?.[0] === key && holds(entries[0][1])
    );
  };

const isString =
  (holds: (held: string) => boolean) =>
  (held: unknown): held is string =>
    typeof held === "string" && holds(held);

export const isText = recordedAs(
  "text",
  isString((text) => text !== ""),
);

const text = holdingOne({
  type: "text",
  holds: isText,
  fits: (_settings, value) =>
    isNone(value) || (isText(value) && textProblem(value.text) === undefined),
  map: "texts",
  shown: ({ text: held }) => held,
  row: ({ text: held }) => ({ text: held }),
});

export const isDate = recordedAs("date", isString(isDay));

const date = holdingOne({
  type: "date",
  holds: isDate,
  map: "days",
  shown: ({ date: held }) => held,
  row: ({ date: held }) => ({ date: held }),
});

// Linked records, recorded as an object naming their table, such as { people: [id] }, so they are
// never taken for choices, which are recorded as an array alone.
export const linkedRecordsOf = (
  value: unknown,
): { table: LinkedTable; ids: string[] } | undefined => {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return undefined;
  const entries: [string, unknown][] = Object.entries(value);
  const [entry] = entries;
  if (entries.length !== 1 || entry === undefined) return undefined;
  const [key, ids] = entry;
  const table = linkedTableSchema.safeParse(key);
  return table.success &&
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.every((id) => typeof id === "string")
    ? { table: table.data, ids: ids.map(String) }
    : undefined;
};

export type LinkedRecords = Partial<Record<LinkedTable, string[]>>;

// The records of a table a recorded value links to, none for a value of any other kind.
export const linkedIdsOf =
  (table: LinkedTable) =>
  (value: unknown): string[] => {
    const linked = linkedRecordsOf(value);
    return linked?.table === table ? linked.ids : [];
  };

export const linkedPeopleOf = linkedIdsOf("people");

// The people a change to a recorded value links or no longer links, leaving out those it keeps.
export const linkedPeopleChanged = (
  before: unknown,
  after: unknown,
): string[] => {
  const was = linkedPeopleOf(before);
  const is = linkedPeopleOf(after);
  return [
    ...was.filter((id) => !is.includes(id)),
    ...is.filter((id) => !was.includes(id)),
  ];
};

export const isLinkedRecords = (value: unknown): value is LinkedRecords =>
  linkedRecordsOf(value) !== undefined;

// The values table's column that holds a link to a record of the table.
export const linkedValueColumn = (table: LinkedTable) =>
  // The table is always one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  linkedTableRows[table].linked;

// The table a column links to as stored: none, a linked table, or, for one Fathom doesn't know,
// undefined, which is taken as unseen rather than trusted.
const storedLinkedTable = (
  linkedTable: unknown,
): LinkedTable | null | undefined =>
  linkedTable === null || linkedTable === undefined
    ? null
    : linkedTableSchema.safeParse(linkedTable).data;

// Whether a role sees a column given the table it links to as stored: none, or one the role sees.
export const seesLinksTo = (
  access: ClassAccess,
  linkedTable: unknown,
): boolean => {
  const table = storedLinkedTable(linkedTable);
  return table !== undefined && seesLinkedTable(access, table);
};

// Whether a role sees a private page's column and its values, once it may read the page: its class
// and the table it links to.
export const seesPrivateColumn = (
  access: ClassAccess,
  column: { tier: Tier; linkedTable: unknown },
): boolean =>
  seesClass(access.permissions, column.tier) &&
  seesLinksTo(access, column.linkedTable);

// Whether a role sees a column of People, Features or Activities and its values, as stored, by the
// shared rule: its table, its class and the table it links to.
export const seesColumn = (
  access: ClassAccess,
  column: { tableName: unknown; tier: Tier; linkedTable: unknown },
): boolean => {
  const linkedTable = storedLinkedTable(column.linkedTable);
  return (
    linkedTable !== undefined &&
    seesColumnOf(access, {
      table: columnTableOf(column.tableName),
      dataClass: column.tier,
      linkedTable,
    })
  );
};

const record: ColumnType = {
  type: "record",
  settings: (field) => ({
    type: "record",
    listId: null,
    visibility: storedTier(field.visibility),
    multiple: field.multiple === true,
    unit: null,
    calculation: null,
    ...noLookup,
    linkedTable: linkedTableSchema.parse(field.linkedTable),
  }),
  tier: ({ visibility }) => storedTier(visibility),
  count: (value) => linkedRecordsOf(value)?.ids.length ?? 0,
  fits: ({ linkedTable, multiple }, value) => {
    if (isNone(value)) return true;
    const linked = linkedRecordsOf(value);
    return (
      linked !== undefined &&
      linked.table === linkedTable &&
      (multiple || linked.ids.length === 1)
    );
  },
  showLive: (live, columnId, value) => {
    const linked = linkedRecordsOf(value);
    if (linked !== undefined) {
      Object.assign(live.linked, { [columnId]: linked.ids });
    }
  },
  rows: (value) => {
    const linked = linkedRecordsOf(value);
    return linked === undefined
      ? []
      : linked.ids.map((id) => ({ [linkedValueColumn(linked.table)]: id }));
  },
};
// Files, recorded as an object holding each file's details, such as { files: [{ id, name, type,
// size }] }, so history can still name one once its bytes are gone.
export const filesOf = (value: unknown): FileRef[] | undefined => {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return undefined;
  const entries = Object.entries(value);
  const [entry] = entries;
  if (entries.length !== 1 || entry?.[0] !== "files") return undefined;
  const held = fileRefSchema.array().min(1).safeParse(entry[1]);
  return held.success ? held.data : undefined;
};

export const isFiles = (value: unknown): value is { files: FileRef[] } =>
  filesOf(value) !== undefined;

// The identifiers of the files a recorded value holds, none for another type's value.
export const fileIdsOf = (value: unknown): string[] =>
  (filesOf(value) ?? []).map(({ id }) => id);

const files: ColumnType = {
  type: "files",
  settings: (field) => ({
    type: "files",
    listId: null,
    visibility: storedTier(field.visibility),
    multiple: true,
    unit: null,
    calculation: null,
    ...noLookup,
    ...noLinkedTable,
  }),
  tier: ({ visibility }) => storedTier(visibility),
  count: (value) => filesOf(value)?.length ?? 0,
  fits: (_settings, value) => {
    const held = filesOf(value);
    return (
      isNone(value) || (held !== undefined && held.length <= fileLimits.perCell)
    );
  },
  showLive: (live, columnId, value) => {
    const held = filesOf(value);
    if (held !== undefined) Object.assign(live.files, { [columnId]: held });
  },
  rows: (value) => fileIdsOf(value).map((fileId) => ({ fileId })),
};

// A length is recorded as its amount and unit, which no other type's value holds.
export const isDuration = (value: unknown): value is Duration =>
  durationSchema.strict().safeParse(value).success;

const duration = holdingOne({
  type: "duration",
  holds: isDuration,
  map: "durations",
  shown: ({ amount, unit }) => ({ amount, unit }),
  row: ({ amount, unit }) => ({ durationAmount: amount, durationUnit: unit }),
});

export const isEffort = recordedAs("hours", isEffortHours);

const effort = holdingOne({
  type: "effort",
  holds: isEffort,
  map: "efforts",
  shown: ({ hours }) => hours,
  row: ({ hours }) => ({ number: hours }),
});

// A calculated column holds no values, working them out from other columns' instead, and a lookup
// shows another table's.
const holdingNone = (
  type:
    | "calculated_date"
    | "calculated_duration"
    | "calculated_team_size"
    | "calculated_end_date"
    | "lookup",
): ColumnType => ({
  type,
  ...withOwnVisibility(type),
  count: () => 0,
  fits: (_settings, value) => isNone(value),
  showLive: () => undefined,
  rows: () => [],
});

export const columnTypes: Readonly<Record<FieldType, ColumnType>> = {
  choice,
  link,
  note,
  number,
  flag,
  text,
  date,
  record,
  files,
  duration,
  effort,
  calculated_date: holdingNone("calculated_date"),
  calculated_duration: holdingNone("calculated_duration"),
  calculated_team_size: holdingNone("calculated_team_size"),
  calculated_end_date: holdingNone("calculated_end_date"),
  lookup: holdingNone("lookup"),
};

// The type of column that holds a recorded value, which the value says, or undefined for none.
export const typeHolding = (value: unknown): ColumnType | undefined =>
  Object.values(columnTypes).find(({ count }) => count(value) > 0);

// Fields' live values, by the type of column each holds, which the value as recorded says.
export function liveValuesOf(
  recorded: ReadonlyMap<string, unknown>,
): LiveValues {
  const live = noLiveValues();
  for (const [columnId, value] of recorded) {
    typeHolding(value)?.showLive(live, columnId, value);
  }
  return live;
}

// A column's type. Columns recorded before web link columns hold no type, and choose from a list. A
// type Fathom does not know is refused rather than read as another.
export function typeOf(field: { type?: unknown }): ColumnType {
  const type = fieldTypeSchema.safeParse(field.type ?? "choice");
  if (!type.success)
    throw new Error("A column has a type Fathom does not know");
  return columnTypes[type.data];
}
