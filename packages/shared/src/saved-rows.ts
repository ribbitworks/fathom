// SPDX-License-Identifier: Apache-2.0

// Saves that answer with the rows of a table they touched, as the reader now sees them today, so a
// page showing today can show them without reading the whole table again; a page showing another
// day, or a save answered without them, reads it again.

import { z } from "zod";
import { featureTeamSchema } from "./feature-teams.ts";
import { personSchema, savedSchema } from "./people.ts";

const rowsTouchedSchema = <Row extends z.ZodType>(row: Row) =>
  z.object({ changed: z.array(row), gone: z.array(z.string()) });

// A save's answer with the rows it touched: those it changed or added, and the identifiers of those
// it saved that the table no longer shows.
export const savedRowsSchema = <Row extends z.ZodType>(row: Row) =>
  savedSchema.extend({ rows: rowsTouchedSchema(row) });

export const savedPeopleSchema = savedRowsSchema(personSchema);

export type SavedPeople = z.infer<typeof savedPeopleSchema>;

// The same, without the rows where they couldn't be read, as a page then reads its data again.
export const savedPeopleAnswerSchema = savedPeopleSchema.partial({
  rows: true,
});

export const savedFeatureTeamsSchema = savedRowsSchema(featureTeamSchema);

export type SavedFeatureTeams = z.infer<typeof savedFeatureTeamsSchema>;

export const savedFeatureTeamsAnswerSchema = savedFeatureTeamsSchema.partial({
  rows: true,
});

export type RowsTouched<Row> = z.infer<
  ReturnType<typeof rowsTouchedSchema<z.ZodType<Row>>>
>;

// The rows a save touched, in the table's order: those saved, and those showing one of them, such
// as a person naming their manager; with the identifiers of those saved the table no longer shows.
export function rowsTouched<Row extends { id: string }>(
  rows: readonly Row[],
  saved: readonly string[],
  shows: (row: Row) => readonly string[],
): RowsTouched<Row> {
  const ids = new Set(saved);
  const shown = new Set(rows.map(({ id }) => id));
  return {
    changed: rows.filter(
      (row) => ids.has(row.id) || shows(row).some((id) => ids.has(id)),
    ),
    gone: [...ids].filter((id) => !shown.has(id)),
  };
}

// The table shown with the rows a save touched merged in: each changed row replacing the one it
// stands for where it stands, those the table didn't show added at its end, and those gone taken
// off, the rest kept in their order.
export function mergeRows<Row extends { id: string }>(
  rows: readonly Row[],
  { changed, gone }: RowsTouched<Row>,
): Row[] {
  const byId = new Map(changed.map((row) => [row.id, row]));
  const gones = new Set(gone);
  const shown = new Set(rows.map(({ id }) => id));
  return [
    ...rows.flatMap((row) =>
      gones.has(row.id) ? [] : [byId.get(row.id) ?? row],
    ),
    ...changed.filter(({ id }) => !shown.has(id) && !gones.has(id)),
  ];
}
