// SPDX-License-Identifier: Apache-2.0

// The tables that can have columns added.

import { z } from "zod";

export const columnTables = [
  "people",
  "features",
  "activities",
  "proposals",
  "projects",
  "customers",
  "milestones",
  "releases",
  "schedules",
] as const;

export type ColumnTable = (typeof columnTables)[number];

// The tables whose columns only their own kind of record holds values in: every one but People.
export type RecordTable = Exclude<ColumnTable, "people">;

// Those of them the plan is sent with, unlike Releases and Schedules, which are sent with each other.
export type PlanTable = Exclude<RecordTable, "releases" | "schedules">;

const sentApart: readonly ColumnTable[] = ["people", "releases", "schedules"];

export const planTables = columnTables.filter(
  (table): table is PlanTable => !sentApart.includes(table),
);

export const columnTableSchema = z.enum(columnTables);

// Room for every column a table's work needs, while no table's columns can grow without end.
export const mostAddedColumns = 100;

export const tooManyAddedColumns = `A table holds at most ${mostAddedColumns.toLocaleString("en")} added columns.`;

// The refusal of adding columns to a table that holds as many as given, or none while they fit.
export const addedColumnsRefusal = (
  held: number,
  adding = 1,
): string | undefined =>
  held + adding > mostAddedColumns ? tooManyAddedColumns : undefined;

// The table a column is on, by the name its row records; one recorded before columns had tables is
// on People. Any other table, such as a private page's, is refused rather than taken for People,
// whose rules would then reach it.
export function columnTableOf(tableName: unknown): ColumnTable {
  if (tableName === null || tableName === undefined) return "people";
  const table = columnTables.find((known) => known === tableName);
  if (table === undefined) {
    throw new Error("A column is on a table that takes no added columns");
  }
  return table;
}
