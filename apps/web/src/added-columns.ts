// SPDX-License-Identifier: Apache-2.0

// The columns added to a table and the values its records hold in them, which any table that takes
// added columns treats alike: each column's cells, a change applied to a record as the table shows
// it before it is saved, and the values a new record is given.

import {
  askedAsShown,
  type ColumnValue,
  type ColumnValueMap,
  type ColumnValues,
  columnClass,
  columnValueMaps,
  columnValueMapsOf,
  type ChangeValue,
  type Choice,
  eachColumnValueMap,
  type EffortConversions,
  type Field,
  type FieldType,
  isTeamCalculatedType,
  type LinkedTable,
  type List,
  type DurationUnit,
  durationUnitSchema,
  noColumnValues,
  unitDays,
  optionalColumnValueMaps,
  type RequestedColumnValue,
  type RequestedColumnValues,
  requestedColumnValueMapsOf,
  type ShownAsAskedMap,
  shownAsAskedMaps,
  type SomeColumnValues,
  type SomeRequestedColumnValues,
  textLimit,
} from "@fathom/shared";
import { calculatedColumn, type SpanShown } from "./calculated-cells.tsx";
import type { TeamSources } from "./team-inputs.ts";
import { type CellChange, type CellSource, cellKinds } from "./cell-kinds.tsx";
import {
  durationUnitsShown,
  lengthDays,
  shownLength,
} from "./duration-cells.ts";
import { effortColumn } from "./effort-column.tsx";
import { type LookupTexts, lookupColumn } from "./lookup-cells.ts";
import { cellColumn, inOrder } from "./grid-columns.tsx";
import { addedByDraft } from "./drafts.ts";
import type { CellRecord, Column } from "./record-table.ts";
import { asText } from "./table-rows.ts";
import type { ColumnUnit, Kind } from "./table-view.ts";
import { decimalTo } from "./numbers.ts";

// The records a table's Record columns offer, by the table they're in, each named as
// its cell shows it.
export type LinkableRecords = Readonly<
  Partial<Record<LinkedTable, readonly Choice[]>>
>;

// What a record's details and forms head the columns added to its table.
export const addedColumnsTitle = "Columns";

// What a filter calls the records or people it no longer offers, though some still hold them.
export const noLongerOffered = "No longer offered";

// What an added column draws on beyond its table's columns and lists: the records a Record column
// offers, the conversions an Effort column is shown in other units by, without which it is shown in
// hours alone, and the words a lookup shows, without which it is empty.
export interface AddedColumnSources {
  linkable?: LinkableRecords | undefined;
  conversions?: EffortConversions | undefined;
  lookups?: LookupTexts | undefined;
  // Where the reader sees the planning settings: them, and the schedules, for team sizes and end
  // dates, which aren't shown without them.
  team?: Omit<TeamSources, "lookups"> | undefined;
}

// The added columns a table shows, in the order and as the Draft menu's choice makes them.
export interface AddedColumns extends AddedColumnSources {
  fields: readonly Field[];
  lists: readonly List[];
  order: readonly string[];
}

// Values asked for, by column, without those removed.
export const kept = <Value>(
  asked: Readonly<Record<string, Value | null>>,
): Record<string, Value> =>
  Object.fromEntries(
    Object.entries(asked).flatMap(([key, value]) =>
      value === null ? [] : [[key, value]],
    ),
  );

// The kind of a column's cells: its type's, or, for a calculated type, that of what it works out; an
// effort is a number of the unit shown.
export const kindOf = (type: FieldType): Kind => {
  switch (type) {
    case "calculated_date":
    case "calculated_end_date":
      return "date";
    case "calculated_duration":
      return "duration";
    case "calculated_team_size":
      return "number";
    case "effort":
      return "number";
    case "lookup":
      return "text";
    case "text":
    case "number":
    case "date":
    case "duration":
    case "flag":
    case "choice":
    case "link":
    case "note":
    case "record":
    case "files":
      return type;
  }
};

// A column's type is the kind of its cells, and its choices and class are those of the list it
// draws on, unless it has a class of its own; a Record column's choices are the records of the
// table it links to. A calculated column names the table's other columns it works out from. One only
// drafted to be added holds nothing live, even one worked out from live columns, such as a lookup.
export const addedColumn = <Rec extends CellRecord, Change extends CellChange>(
  field: Field,
  lists: readonly List[],
  fields: readonly Field[],
  { linkable = {}, conversions, lookups, team }: AddedColumnSources = {},
): Column<Rec, Change> => {
  const list = lists.find(({ id }) => id === field.listId);
  // A lookup keeps its Record column's table, but names no records of its own.
  const linksTo =
    field.type === "lookup" ? undefined : (field.linkedTable ?? undefined);
  const column: Column<Rec, Change> = {
    ...cellColumn<Rec, Change>(field.id, kindOf(field.type), {
      label: field.name,
      required: field.required,
      field,
      choices:
        linksTo === undefined
          ? (list?.choices ?? [])
          : // The table is one of the fixed linked tables.
            // eslint-disable-next-line security/detect-object-injection
            [...(linkable[linksTo] ?? [])],
      multiple: field.multiple,
      ...(linksTo === undefined
        ? {}
        : { linksTo, retiredLabel: noLongerOffered }),
    }),
    dataClass: columnClass(field, list),
    ...ownSettings<Rec>(field),
  };
  const built = workedOut(column, field, lists, fields, {
    linkable,
    conversions,
    lookups,
    team,
  });
  return addedByDraft(field) ? { ...built, live: column.live } : built;
};

// A column's cells as its type works them out: an effort's, a lookup's, a calculation's, or a length
// in its unit.
const workedOut = <Rec extends CellRecord, Change extends CellChange>(
  column: Column<Rec, Change>,
  field: Field,
  lists: readonly List[],
  fields: readonly Field[],
  { linkable, conversions, lookups, team }: AddedColumnSources,
): Column<Rec, Change> => {
  const { calculation, unit } = field;
  if (field.type === "effort")
    return addedEffort(column, field.id, conversions);
  if (field.type === "lookup") {
    const via = fields.find(({ id }) => id === field.lookupVia);
    return lookupColumn(
      column,
      field,
      via === undefined
        ? undefined
        : addedColumn<Rec, Change>(via, lists, fields, { linkable }),
      lookups,
    );
  }
  if (calculation !== null && calculation !== undefined) {
    const calculated = calculatedColumn(
      column,
      calculation,
      fields,
      team === undefined ? undefined : { ...team, lookups },
    );
    return calculated.spanShown === undefined
      ? calculated
      : lengthColumn(calculated, "d", calculated.spanShown);
  }
  return unit === null || unit === undefined
    ? column
    : lengthColumn(column, unit);
};

// A team size or end date is shown only where the table has what it works out from.
export const workedOutWith =
  ({ team }: Pick<AddedColumnSources, "team">) =>
  ({ type }: Pick<Field, "type">): boolean =>
    team !== undefined || !isTeamCalculatedType(type);

// Every column added to a table, in the order the table shows them.
export const addedColumnsOf = <
  Rec extends CellRecord,
  Change extends CellChange,
>({
  fields,
  lists,
  order,
  ...sources
}: AddedColumns): Column<Rec, Change>[] =>
  inOrder(
    fields
      .filter(workedOutWith(sources))
      .map((field) => addedColumn<Rec, Change>(field, lists, fields, sources)),
    order,
  );

// An Effort column, its hours held in a record's efforts by the column's identifier.
function addedEffort<Rec extends CellRecord, Change extends CellChange>(
  column: Column<Rec, Change>,
  key: string,
  conversions: EffortConversions | undefined,
): Column<Rec, Change> {
  return effortColumn<Rec, Change>(
    column,
    {
      // The key is the column's own.
      // eslint-disable-next-line security/detect-object-injection
      hoursIn: (holder) => (holder as CellSource).efforts?.[key],
      saved: (hours) => ({ efforts: { [key]: hours } }) as Change,
    },
    conversions,
  );
}

// An Effort column's value as a draft's details give it: in hours, as the built-in Effort's draft
// gives its own.
export function effortInDetail(field: Field, holder: CellSource): ChangeValue {
  const column = addedColumn<CellRecord, CellChange>(field, [], []);
  return cellKinds.number.inDetail(column, column.value(holder as CellRecord));
}

// The units a Duration column is shown in, as typed first, each with its code and words.
const asTyped: ColumnUnit = {
  key: "typed",
  label: "As typed",
  code: "",
  name: "",
  one: "",
};

const unitsShown: ColumnUnit[] = durationUnitsShown.map(
  ({ unit, label, name, one }) => ({
    key: unit,
    label: `${label} (${unit})`,
    code: unit,
    name,
    one,
  }),
);

const lengthPlaces = [0, 1, 2];
const lengthPlacesAtFirst = 1;

// A Duration column, shown as typed or in the unit the view names, in which a bare number is typed;
// its cells are compared, filtered and added up in that unit, or its own while shown as typed. A
// Calculated duration's span is shown in a unit from the start, calendar days first, and in working
// days as its span counts them.
function lengthColumn<Rec extends CellRecord, Change extends CellChange>(
  column: Column<Rec, Change>,
  own: DurationUnit,
  spanShown?: SpanShown<Rec>,
): Column<Rec, Change> {
  const shownIn = (unit: ColumnUnit, places: number): Column<Rec, Change> => {
    const shown = durationUnitSchema.safeParse(unit.key).data;
    const lengths = { own, shown };
    const sumUnit = shown ?? own;
    return {
      ...column,
      lengths,
      unit,
      ...(shown === undefined
        ? {}
        : {
            content: (record: Rec) =>
              spanShown?.(record, shown, places) ??
              shownLength({ lengths }, column.value(record), places),
          }),
      sum: {
        amount: (record) => {
          const value = column.value(record);
          return asText(value) === "" ? null : lengthDays(value);
        },
        shown: (days) =>
          `${decimalTo(days / unitDays(sumUnit), places)} ${sumUnit}`,
      },
      change: (value) =>
        cellKinds.duration.change(column.key, value, { lengths }) as Change,
    };
  };
  const [first = asTyped, ...others] =
    spanShown === undefined ? [asTyped, ...unitsShown] : unitsShown;
  return {
    ...shownIn(first, lengthPlacesAtFirst),
    units: {
      offered: [first, ...others],
      places: { offered: lengthPlaces, starting: lengthPlacesAtFirst },
      shownIn,
    },
  };
}
// The settings a column takes from its field's type beyond its cells' kind's, which the built-in
// columns sharing the kind don't take.
function ownSettings<Rec extends CellRecord>(
  field: Field,
): Partial<Column<Rec, never>> {
  switch (field.type) {
    case "number":
      return {
        sum: { amount: (record: Rec) => record.numbers?.[field.id] ?? null },
      };
    case "text":
      return { maxLength: textLimit, breaksDown: "unless required" };
    case "date":
    case "calculated_date":
    case "calculated_end_date":
      // Counted by month in Metrics, required or not, as a date always is.
      return { breaksDown: true };
    case "choice":
    case "link":
    case "note":
    case "flag":
    case "duration":
    case "effort":
    case "record":
    case "calculated_duration":
    case "calculated_team_size":
    case "files":
    case "lookup":
      return {};
  }
}

// A record's values in added columns with a change applied, as the table shows them before it is
// saved.
export const withCellChange = (
  record: Pick<CellSource, "values" | ColumnValueMap>,
  change: CellChange,
) => {
  const shown: SomeColumnValues = record;
  const changed: SomeRequestedColumnValues = change;
  return {
    values: { ...record.values, ...change.values },
    links: kept({ ...record.links, ...change.links }),
    // No cell changes files, which are uploaded and removed in the record's details.
    ...(shown.files === undefined ? {} : { files: shown.files }),
    ...columnValueMapsOf(
      shownAsAskedMaps,
      <Name extends ShownAsAskedMap>(map: Name) =>
        /* eslint-disable security/detect-object-injection -- the map is one of the record's own */
        shown[map] === undefined && changed[map] === undefined
          ? undefined
          : kept<ColumnValue<Name>>({
              ...shown[map],
              ...askedAsShown<Name>(changed[map]),
            }),
      /* eslint-enable security/detect-object-injection */
    ),
  };
};

// What a new record is given in columns of one value, left out when it is given none.
function askedOf<Held>(
  parts: readonly (Readonly<Record<string, Held>> | undefined)[],
): Record<string, Held> | undefined {
  const entries = parts.flatMap((part) => Object.entries(part ?? {}));
  return entries.length === 0 ? undefined : Object.fromEntries(entries);
}

// The values a new record is given, from each column's change, with no link left empty.
export function cellRequest(parts: readonly CellChange[]) {
  const changes: readonly SomeRequestedColumnValues[] = parts;
  return {
    values: Object.assign({}, ...parts.map((part) => part.values)) as Record<
      string,
      string[]
    >,
    links: kept(
      Object.assign({}, ...parts.map((part) => part.links)) as NonNullable<
        CellChange["links"]
      >,
    ),
    ...requestedColumnValueMapsOf(
      optionalColumnValueMaps,
      <Name extends ColumnValueMap>(map: Name) =>
        askedOf<RequestedColumnValue<Name> | null>(
          // The map is one of each change's own.
          // eslint-disable-next-line security/detect-object-injection
          changes.map((part) => part[map]),
        ),
    ),
  };
}

// The changes of several of a record's columns as one, a value taken away included.
export const changesTogether = (parts: readonly CellChange[]): CellChange => ({
  values: Object.assign(
    {},
    ...parts.map(({ values }) => values),
  ) as NonNullable<CellChange["values"]>,
  ...eachColumnValueMap<RequestedColumnValues>(
    (map) =>
      // The map is one of each change's own.
      // eslint-disable-next-line security/detect-object-injection
      Object.assign({}, ...parts.map((part) => part[map])) as never,
  ),
});

// A record's values in added columns, with every map, so one it lacks replaces another record's.
export const heldValues = (
  record: Pick<CellSource, "values"> & SomeColumnValues,
) => ({
  values: record.values,
  ...eachColumnValueMap<ColumnValues>(
    (map) =>
      // The map is one of the record's own.
      // eslint-disable-next-line security/detect-object-injection
      (record[map] ?? {}) as never,
  ),
});

export const columnValueFields: ReadonlySet<string> = new Set([
  "values",
  ...columnValueMaps,
]);

// A record's added columns' values, all empty.
export const noValues = () => ({ values: {}, ...noColumnValues() });

// A record or change without its values in added columns.
export const withoutColumnValues = <Rec extends object>(
  record: Rec,
): Omit<Rec, "values" | ColumnValueMap> =>
  Object.fromEntries(
    Object.entries(record).filter(([key]) => !columnValueFields.has(key)),
  ) as Omit<Rec, "values" | ColumnValueMap>;
