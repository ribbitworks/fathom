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
import type { PgColumn } from "drizzle-orm/pg-core";
import { NotFoundError } from "../errors.ts";

type ColouredTable =
  typeof teams | typeof featureTeams | typeof features | typeof activities;

// Sets the colour of the row whose key holds the id, or takes it away. A colour is no draft, so only
// a row already there has one; refused, as the refusal says, when there is none.
export async function setColourOf(
  database: Database,
  { table, key }: { table: ColouredTable; key: PgColumn },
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
