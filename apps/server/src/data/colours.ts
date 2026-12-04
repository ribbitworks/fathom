// SPDX-License-Identifier: Apache-2.0

// Setting a record's colour in its row. Part of the data access layer.

import {
  activities,
  type Database,
  features,
  featureTeams,
  teams,
} from "@fathom/db";
import type { PaletteColour } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { NotFoundError } from "../errors.ts";

export type ColourTarget =
  | { table: typeof teams; key: typeof teams.managerId }
  | { table: typeof featureTeams; key: typeof featureTeams.id }
  | { table: typeof features; key: typeof features.id }
  | { table: typeof activities; key: typeof activities.id };

// A colour is never drafted, so only a row already there can have one.
export async function setColourOf(
  database: Database,
  { table, key }: ColourTarget,
  id: string,
  colour: PaletteColour | null,
  refusal: string,
): Promise<void> {
  const changed = await database
    .update(table)
    .set({ colour })
    .where(eq(key, id))
    .returning({ key });
  if (changed.length === 0) throw new NotFoundError(refusal);
}
