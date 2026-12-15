// SPDX-License-Identifier: Apache-2.0

// What the server is told of an export, and the classified data an export holds, in words.

import { z } from "zod";
import { type Permission, type Tier, tierSchema } from "./access.ts";
import { columnTables } from "./column-tables.ts";
import {
  allocationsGridPermissions,
  type ClassifiedField,
  classifiedFieldNames,
  classifiedFieldSchema,
  classesSeen,
  classNames,
  type DataClasses,
} from "./data-classes.ts";
import { monthSchema } from "./days.ts";
import { pageNeeds } from "./page-access.ts";
import { privateTableSchema } from "./view-tables.ts";
import { allOf } from "./words.ts";

const fixedTables = ["accounts", "drafts"] as const;

export type FixedClassTable = (typeof fixedTables)[number];

// The tables whose columns carry classes the server can check: those that can have columns added,
// and those whose columns' classes are fixed.
export const exportedTableSchema = z.enum([...columnTables, ...fixedTables]);

export type ExportedTable = z.infer<typeof exportedTableSchema>;

export const isFixedClassTable = (
  table: ExportedTable,
): table is FixedClassTable =>
  (fixedTables as readonly string[]).includes(table);

const monthGrids = ["allocations", "capacity-features"] as const;

export const monthGridTableSchema = z.enum(monthGrids);

export type MonthGridTable = z.infer<typeof monthGridTableSchema>;

// Capacity's month grids, which hold no classified column, only classified details: each person's
// months of employment. What an export of each is recorded as, the permissions that show it, and
// the details an export of it holds for a reader who sees them. Its planned hires' rows are the
// hiring plan too, to a reader sent the plan.
export const monthGridTables: Readonly<
  Record<
    MonthGridTable,
    {
      name: string;
      needs: readonly Permission[];
      details: readonly ClassifiedField[];
    }
  >
> = {
  allocations: {
    name: "People on Capacity",
    needs: allocationsGridPermissions,
    details: ["startDate", "endDate"],
  },
  "capacity-features": {
    name: "Features on Capacity",
    needs: allocationsGridPermissions,
    details: ["startDate", "endDate"],
  },
};

// The details an export of a grid holds for a reader: its people's months of employment only for one
// who sees start and end dates, since any other is sent everyone as employed every month.
export const monthGridDetails = (
  grid: MonthGridTable,
  seesEmployment: boolean,
): readonly ClassifiedField[] =>
  // The grid is one of the typed grids, each a key of the grids.
  // eslint-disable-next-line security/detect-object-injection
  seesEmployment ? monthGridTables[grid].details : [];

export const isMonthGridTable = (table: string): table is MonthGridTable =>
  monthGridTableSchema.safeParse(table).success;

// A month grid's columns: the person's, then a month's, such as 2027-03.
export const monthGridColumnSchema = z.union([z.literal("name"), monthSchema]);

// Built-in details an export holds, each by its name and its class.
export const classedDetails = (
  fields: readonly ClassifiedField[],
  dataClasses: DataClasses,
) =>
  fields.map((field) => ({
    field,
    // The field is always one of the fixed fields.
    // eslint-disable-next-line security/detect-object-injection
    name: classifiedFieldNames[field],
    // eslint-disable-next-line security/detect-object-injection
    dataClass: dataClasses[field],
  }));

// A column by its heading and its class.
export interface ClassedColumn {
  name: string;
  dataClass: Tier;
}

// A column of a table whose classes are fixed: one class, or every class the reader sees, for a
// column whose words can name any detail.
export interface FixedClassColumn {
  name: string;
  dataClass: Tier | "every-class-seen";
}

// Accounts' columns by key. An account's name and email address say who holds it, so they are
// Personal.
export const accountColumnClasses = {
  name: { name: "Name", dataClass: "personal" },
  email: { name: "Email address", dataClass: "personal" },
  roles: { name: "Roles", dataClass: "general" },
  status: { name: "Status", dataClass: "general" },
  created: { name: "Created", dataClass: "general" },
} as const satisfies Readonly<Record<string, ClassedColumn>>;

// Drafts' columns by key. A draft's What changes and Reason can name or repeat any detail it
// changes, so the server can't tell their classes, and each counts as every class the reader sees.
export const draftsColumnClasses = {
  record: { name: "Record", dataClass: "general" },
  change: { name: "Change", dataClass: "general" },
  state: { name: "State", dataClass: "general" },
  changes: { name: "What changes", dataClass: "every-class-seen" },
  type: { name: "Type", dataClass: "general" },
  area: { name: "Area", dataClass: "general" },
  madeBy: { name: "Made by", dataClass: "general" },
  drafted: { name: "Drafted", dataClass: "general" },
  reason: { name: "Reason", dataClass: "every-class-seen" },
} as const satisfies Readonly<Record<string, FixedClassColumn>>;

export type DraftsColumn = keyof typeof draftsColumnClasses;

// The tables whose columns' classes are fixed rather than set on Data classes: what an export of
// each is recorded as, the permissions any of which shows the table, and its columns by key.
export const fixedClassTables: Readonly<
  Record<
    FixedClassTable,
    {
      name: string;
      viewNeeds: readonly Permission[];
      columns: ReadonlyMap<string, FixedClassColumn>;
    }
  >
> = {
  accounts: {
    name: "Accounts",
    viewNeeds: [pageNeeds.accounts],
    columns: new Map(Object.entries(accountColumnClasses)),
  },
  drafts: {
    name: "Drafts",
    viewNeeds: pageNeeds.drafts,
    columns: new Map(Object.entries(draftsColumnClasses)),
  },
};

// The classes a fixed-class table's column holds in a file, for a reader with these permissions, or
// undefined for a column the table doesn't have.
export function fixedClassesOf(
  table: FixedClassTable,
  key: string,
  permissions: readonly Permission[],
): readonly Tier[] | undefined {
  // The table is one of the fixed tables, each a key of the tables.
  // eslint-disable-next-line security/detect-object-injection
  const column = fixedClassTables[table].columns.get(key);
  if (column === undefined) return undefined;
  return column.dataClass === "every-class-seen"
    ? classesSeen(permissions)
    : [column.dataClass];
}

// The most columns an export names, well past any table's, so one entry stays small.
const mostColumns = 200;
const keyLength = 100;

// The columns exported, by key, which the server finds each one's class and name by itself, so an
// entry in the access history says only what the server holds.
export const exportRequestSchema = z.object({
  table: z.union([
    exportedTableSchema,
    monthGridTableSchema,
    privateTableSchema,
  ]),
  // The classified details the rows hold apart from their columns, such as the hiring plan, which
  // planned hires' rows are.
  details: z
    .array(classifiedFieldSchema)
    .max(classifiedFieldSchema.options.length)
    .refine((details) => new Set(details).size === details.length, {
      error: "Each detail is exported once",
    })
    .default([]),
  columns: z
    .array(z.string().min(1).max(keyLength))
    .min(1)
    .max(mostColumns)
    .refine((keys) => new Set(keys).size === keys.length, {
      error: "Each column is exported once",
    }),
});

export type ExportRequest = z.infer<typeof exportRequestSchema>;

export const exportRecordedSchema = z.object({ recorded: z.boolean() });

export type ExportRecorded = z.infer<typeof exportRecordedSchema>;

export type ClassifiedTier = Exclude<Tier, "general">;

// The columns of each classified tier an export holds, by heading.
export type ClassifiedColumns = Readonly<
  Partial<Record<ClassifiedTier, readonly string[]>>
>;

// The classified tiers, the most sensitive first, in the order the tiers are defined, reversed.
const mostSensitiveFirst = tierSchema.options
  .filter((tier): tier is ClassifiedTier => tier !== "general")
  .reverse();

// The columns an export holds of a classified tier.
const columnsIn = (
  columns: ClassifiedColumns,
  tier: ClassifiedTier,
): readonly string[] =>
  // The tier is one of the typed tiers, each a key of the columns.
  // eslint-disable-next-line security/detect-object-injection
  columns[tier] ?? [];

// A class's name, such as Personal.
// eslint-disable-next-line security/detect-object-injection
const nameOf = (tier: ClassifiedTier): string => classNames[tier];

// The classified tiers an export holds, the most sensitive first.
export const heldTiers = (columns: ClassifiedColumns): ClassifiedTier[] =>
  mostSensitiveFirst.filter((tier) => columnsIn(columns, tier).length > 0);

export interface HeldData {
  dataClasses: readonly ClassifiedTier[];
  columns: readonly string[];
}

// The classified data an export holds, the most sensitive class first, each with its columns, and
// classes holding the same columns together, such as Confidential and Personal data (Reason).
export function heldData(columns: ClassifiedColumns): HeldData[] {
  const byColumns = new Map<string, HeldData>();
  for (const dataClass of heldTiers(columns)) {
    const held = columnsIn(columns, dataClass);
    const key = held.join("\n");
    const same = byColumns.get(key);
    byColumns.set(key, {
      dataClasses: [...(same?.dataClasses ?? []), dataClass],
      columns: held,
    });
  }
  return [...byColumns.values()];
}

// The classes an export holds, such as Confidential and Personal.
export const heldClassNames = (columns: ClassifiedColumns): string =>
  allOf(heldTiers(columns).map(nameOf));

// The classified data an export holds, the most sensitive first, with its columns, such as
// Confidential data (Salary) and Personal data (Home address).
export const classifiedDataWords = (columns: ClassifiedColumns): string =>
  allOf(
    heldData(columns).map(
      ({ dataClasses, columns: held }) =>
        `${allOf(dataClasses.map(nameOf))} data (${held.join(", ")})`,
    ),
  );

// The Personal and Confidential data among some columns or details, by name, in their order.
export function classifiedData(
  columns: readonly { name: string; dataClass: Tier }[],
): ClassifiedColumns {
  const named = (tier: ClassifiedTier) =>
    columns
      .filter((column) => column.dataClass === tier)
      .map((column) => column.name);
  return { personal: named("personal"), confidential: named("confidential") };
}
