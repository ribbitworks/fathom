// SPDX-License-Identifier: Apache-2.0

// The values a record holds in the columns added to its table: choices, and a map by column for
// each other type of column, as requests send them and readers receive them.

import { z } from "zod";
import { daySchema } from "./days.ts";
import { type Duration, durationSchema } from "./durations.ts";
import { effortHoursSchema } from "./effort.ts";
import { type FileRef, fileRefSchema } from "./files.ts";
import { type Link, linkValueSchema } from "./links.ts";
import { numberValueSchema } from "./numbers.ts";
import { textValueSchema } from "./text-values.ts";
import { eachOnce } from "./words.ts";

// The most choices one column can hold for one person.
const choicesLimit = 100;

// The chosen choices of each column, by column, in the list's order. A column with nothing chosen
// is left out.
export const valuesSchema = z.record(z.string(), z.array(z.string()));

// Each web link column's link, by column. A column with no link is left out.
export const linksSchema = z.record(
  z.string(),
  z.object({ address: z.string(), text: z.string() }),
);

export type Links = Record<string, Link>;

// Links asked for, by column; null removes a column's link.
export const requestedLinksSchema = z.record(
  z.uuid(),
  linkValueSchema.nullable(),
);

// Each note column's note, as Markdown, by column. A column with no note is left out. The server
// always names them, if only as none.
export const notesSchema = z.record(z.string(), z.string());

export type Notes = Record<string, string>;

// Notes asked for, by column, as Markdown, which the server checks; null or an empty note removes a
// column's note.
export const requestedNotesSchema = z.record(z.uuid(), z.string().nullable());

// Each number column's number, by column. A column with no number is left out.
export const numbersSchema = z.record(z.string(), z.number());

export type Numbers = Record<string, number>;

// Numbers asked for, by column; null removes a column's number.
export const requestedNumbersSchema = z.record(
  z.uuid(),
  numberValueSchema.nullable(),
);

// Each checkbox column whose box is ticked, by column. A column with its box unticked is left out.
export const flagsSchema = z.record(z.string(), z.literal(true));

export type Flags = Record<string, true>;

// Boxes asked for, by column; null unticks a column's box.
export const requestedFlagsSchema = z.record(
  z.uuid(),
  z.literal(true).nullable(),
);

// Each text column's text, by column. A column with no text is left out.
export const textsSchema = z.record(z.string(), z.string());

export type Texts = Record<string, string>;

// Texts asked for, by column, which each column checks; null or empty text removes a column's text.
export const requestedTextsSchema = z.record(z.uuid(), textValueSchema);

// Each date column's day, such as 2026-03-14, by column. A column with no day is left out. Not
// dates, which a project already holds for its milestones' days, in the same union of plan records.
export const daysSchema = z.record(z.string(), z.string());

export type Days = Record<string, string>;

// Days asked for, by column, each one that exists; null removes a column's day.
export const requestedDaysSchema = z.record(z.uuid(), daySchema.nullable());

// Each link column's linked records, by column, as their identifiers, in their order. A column
// linking to none is left out.
export const linkedSchema = z.record(z.string(), z.array(z.string()));

export type Linked = Record<string, string[]>;

// The most records one link column can link one record to, and the most identifiers a request may
// ask one column for.
const idsLimit = 100;

// Identifiers asked for, by column, each at most once; null or none removes a column's values.
const idsAskedSchema = (each: string) =>
  z.record(
    z.uuid(),
    z
      .array(z.uuid())
      .max(idsLimit)
      .refine((ids) => new Set(ids).size === ids.length, eachOnce(each))
      .nullable(),
  );

// Records asked for, by column.
export const requestedLinkedSchema = idsAskedSchema("record");

// Each files column's files, by column, newest first. A column holding none is left out.
export const filesSchema = z.record(z.string(), z.array(fileRefSchema));

// Files asked for, by column. The server reads the rest of each, and refuses more than a cell holds
// by the column's name.
export const requestedFilesSchema = idsAskedSchema("file");

// Each Duration column's length, as typed, by column. A column with no length is left out.
export const durationsSchema = z.record(z.string(), durationSchema);

export type Durations = Record<string, Duration>;

// Lengths asked for, by column; null removes a column's length.
export const requestedDurationsSchema = z.record(
  z.uuid(),
  durationSchema.nullable(),
);

// Each Effort column's amount of work, in hours, by column. A column with no effort is left out.
export const effortsSchema = z.record(z.string(), z.number());

export type Efforts = Record<string, number>;

// Effort asked for, in hours, by column; null removes a column's effort.
export const requestedEffortsSchema = z.record(
  z.uuid(),
  effortHoursSchema.nullable(),
);

// Choices asked for, by column: each a choice's identifier, at most once.
export const requestedValuesSchema = z.record(
  z.uuid(),
  z
    .array(z.uuid())
    .max(choicesLimit)
    .refine((ids) => new Set(ids).size === ids.length, eachOnce("choice")),
);

// The maps of values a record keeps by column, one for each type of added column other than a choice,
// beside its choices in values.
export const columnValueMaps = [
  "links",
  "notes",
  "numbers",
  "flags",
  "texts",
  "days",
  "linked",
  "files",
  "durations",
  "efforts",
] as const;

export type ColumnValueMap = (typeof columnValueMaps)[number];

// The maps some records leave out when empty. Readers always receive links, so they are never
// left out.
export type OptionalColumnValueMap = Exclude<ColumnValueMap, "links">;

export const optionalColumnValueMaps = columnValueMaps.filter(
  (map): map is OptionalColumnValueMap => map !== "links",
);

// The maps a request asks for values in as a record shows them: every one but files, which a
// request names by identifier alone.
export type ShownAsAskedMap = Exclude<OptionalColumnValueMap, "files">;

export const shownAsAskedMaps = optionalColumnValueMaps.filter(
  (map): map is ShownAsAskedMap => map !== "files",
);

interface ColumnValueOf {
  links: Link;
  notes: string;
  numbers: number;
  flags: true;
  texts: string;
  days: string;
  linked: string[];
  files: FileRef[];
  durations: Duration;
  efforts: number;
}

// A request names files by their identifiers alone; every other value is asked for as it is shown.
interface RequestedValueOf extends Omit<ColumnValueOf, "files"> {
  files: string[];
}

// One column's value in a map.
export type ColumnValue<Kind extends ColumnValueMap> = ColumnValueOf[Kind];

// One column's value in a map as a request asks for it.
export type RequestedColumnValue<Kind extends ColumnValueMap> =
  RequestedValueOf[Kind];

// Values asked for in a map a request asks for as a record shows them. The compiler can't tell
// that the two types agree for each such map, though RequestedValueOf makes them.
export const askedAsShown = <Name extends ShownAsAskedMap>(
  asked:
    Readonly<Record<string, RequestedColumnValue<Name> | null>> | undefined,
) => asked as Readonly<Record<string, ColumnValue<Name> | null>> | undefined;

export type ColumnValues = {
  [Kind in ColumnValueMap]: Record<string, ColumnValue<Kind>>;
};

// Null removes a column's value.
export type RequestedColumnValues = {
  [Kind in ColumnValueMap]: Record<string, RequestedColumnValue<Kind> | null>;
};

export type SomeColumnValues = {
  readonly [Kind in ColumnValueMap]?:
    Readonly<Record<string, ColumnValue<Kind>>> | undefined;
};

export type SomeRequestedColumnValues = {
  readonly [Kind in ColumnValueMap]?:
    Readonly<Record<string, RequestedColumnValue<Kind> | null>> | undefined;
};

const columnValueSchemas = {
  links: linksSchema,
  notes: notesSchema,
  numbers: numbersSchema,
  flags: flagsSchema,
  texts: textsSchema,
  days: daysSchema,
  linked: linkedSchema,
  files: filesSchema,
  durations: durationsSchema,
  efforts: effortsSchema,
} satisfies { [Kind in ColumnValueMap]: z.ZodType<ColumnValues[Kind]> };

const requestedColumnValueSchemas = {
  links: requestedLinksSchema,
  notes: requestedNotesSchema,
  numbers: requestedNumbersSchema,
  flags: requestedFlagsSchema,
  texts: requestedTextsSchema,
  days: requestedDaysSchema,
  linked: requestedLinkedSchema,
  files: requestedFilesSchema,
  durations: requestedDurationsSchema,
  efforts: requestedEffortsSchema,
} satisfies {
  [Kind in ColumnValueMap]: z.ZodType<RequestedColumnValues[Kind]>;
};

// An object with an entry for each map. Object.fromEntries can't keep each map's own type, which
// Out names.
export const eachColumnValueMap = <Out extends Record<ColumnValueMap, unknown>>(
  each: <Kind extends ColumnValueMap>(map: Kind) => Out[Kind],
): Out =>
  Object.fromEntries(columnValueMaps.map((map) => [map, each(map)])) as Out;

const valuesGiven = <Kinds extends ColumnValueMap>(
  maps: readonly Kinds[],
  each: (map: Kinds) => object | undefined,
) =>
  Object.fromEntries(
    maps.flatMap((map) => {
      const values = each(map);
      return values === undefined ? [] : [[map, values]];
    }),
  );

// The maps given that hold values, and none of the others.
export const columnValueMapsOf = <Kinds extends ColumnValueMap>(
  maps: readonly Kinds[],
  each: <Kind extends Kinds>(
    map: Kind,
  ) => Readonly<Record<string, ColumnValue<Kind>>> | undefined,
) =>
  valuesGiven(maps, each) as {
    [Kind in Kinds]?: Record<string, ColumnValue<Kind>>;
  };

// The maps given that hold values asked for, and none of the others.
export const requestedColumnValueMapsOf = <Kinds extends ColumnValueMap>(
  maps: readonly Kinds[],
  each: <Kind extends Kinds>(
    map: Kind,
  ) => Readonly<Record<string, RequestedColumnValue<Kind> | null>> | undefined,
) =>
  valuesGiven(maps, each) as {
    [Kind in Kinds]?: Record<string, RequestedColumnValue<Kind> | null>;
  };

export const columnValuesIn = (record: ColumnValues): ColumnValues =>
  eachColumnValueMap<ColumnValues>(
    (map) =>
      // The map is one of the record's own.
      // eslint-disable-next-line security/detect-object-injection
      record[map],
  );

export const noColumnValues = (): ColumnValues =>
  eachColumnValueMap<ColumnValues>(() => ({}));

export const noRequestedColumnValues = (): RequestedColumnValues =>
  eachColumnValueMap<RequestedColumnValues>(() => ({}));

const defaultedToNone = <Schemas extends Record<ColumnValueMap, z.ZodRecord>>(
  schemas: Schemas,
) =>
  eachColumnValueMap<{ [Kind in ColumnValueMap]: z.ZodDefault<Schemas[Kind]> }>(
    <Kind extends ColumnValueMap>(map: Kind) =>
      // The map is one of the schemas' own, and every one is a record, for which none is a value.
      // eslint-disable-next-line security/detect-object-injection
      schemas[map].default(
        {} as z.core.util.NoUndefined<z.output<Schemas[Kind]>>,
      ),
  );

// A record's maps as a reader receives them where every map is always given.
export const givenColumnValues = defaultedToNone(columnValueSchemas);

// A record's maps as a reader receives them where only links are always given.
export const shownColumnValues = {
  ...z.object(columnValueSchemas).partial().shape,
  links: linksSchema.default({}),
};

// Some of a record's values held apart from it, such as a value it will have from a later day.
export const heldColumnValuesSchema = z.object({
  values: valuesSchema.optional(),
  ...shownColumnValues,
});

export type HeldColumnValues = z.infer<typeof heldColumnValuesSchema>;

// A new record's values in the columns added to its table, each column named by its identifier.
export const requestedColumnValues = {
  values: requestedValuesSchema.default({}),
  ...z.object(requestedColumnValueSchemas).partial().shape,
  links: z.record(z.uuid(), linkValueSchema).default({}),
};

// A new or changed record's values where each map not sent is asked for as none.
export const plannedColumnValues = {
  values: requestedValuesSchema.default({}),
  ...defaultedToNone(requestedColumnValueSchemas),
};

// A change to a record's values in the columns added to its table: each column named is replaced.
export const changedColumnValues = {
  values: requestedValuesSchema.optional(),
  ...z.object(requestedColumnValueSchemas).partial().shape,
};

// The columns values are asked for in, of every type.
export const askedColumnIds = (asked: {
  readonly [Kind in ColumnValueMap | "values"]?:
    Readonly<Record<string, unknown>> | undefined;
}): string[] =>
  ["values" as const, ...columnValueMaps].flatMap((map) =>
    // The map is one of the record's own, named just above.
    // eslint-disable-next-line security/detect-object-injection
    Object.keys(asked[map] ?? {}),
  );
