// SPDX-License-Identifier: Apache-2.0

// A feature's or an activity's own colour, which no draft changes, as a team's is not drafted. A
// feature's is chosen by those who change feature teams, and an activity's by those who change
// activities. Part of the data access layer.

import { activities, type Database, features } from "@fathom/db";
import { knownColour, type PaletteColour } from "@fathom/shared";
import { eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ForbiddenError, NotFoundError } from "../errors.ts";
import { editsDraft, editsKind } from "./draft-editors.ts";
import type { Recorded } from "./draft-records.ts";
import {
  readsKind,
  type RecordsState,
  stateOf,
  versionOf,
} from "./record-state.ts";
import { featureKind } from "./release-kinds.ts";

export type Coloured = "feature" | "activity";

// Those who change feature teams choose the colours of the features they read.
export const coloursFeatures = (actor: Actor): boolean =>
  editsDraft(actor, "feature-team") && readsKind(featureKind, actor);

const colourers: Readonly<Record<Coloured, (actor: Actor) => boolean>> = {
  feature: coloursFeatures,
  activity: (actor) => editsKind(actor, "activity"),
};

const tables = { feature: features, activity: activities } as const;

// The colour a record is shown with: its row's once approved, or, while it is only drafted to be
// added, the one its draft keeps beside its fields.
export function planningColour(
  state: RecordsState,
  type: Coloured,
  id: string,
): PaletteColour | null {
  const row = stateOf(state, type).rows.get(id);
  return knownColour(
    row === undefined ? versionOf(state, type, id)?.colour : row.colour,
  );
}

// The colour a draft keeps for the record it adds, given once approved: the one asked for on adding
// it, kept while the addition is changed. A live record's colour stays in its row.
export function keptColour(
  asked: PaletteColour | null,
  current: Recorded | undefined,
): Recorded {
  const colour = current === undefined ? asked : knownColour(current.colour);
  return colour === null ? {} : { colour };
}

// Sets an approved record's colour, or takes it away so it shows its team's.
export async function setPlanningColour(
  database: Database,
  actor: Actor,
  type: Coloured,
  id: string,
  colour: PaletteColour | null,
): Promise<void> {
  // The type is always one of the two above.
  // eslint-disable-next-line security/detect-object-injection
  if (!colourers[type](actor)) throw new ForbiddenError();
  // eslint-disable-next-line security/detect-object-injection
  const table = tables[type];
  const changed = await database
    .update(table)
    .set({ colour })
    .where(eq(table.id, id))
    .returning({ id: table.id });
  if (changed.length === 0) {
    throw new NotFoundError(
      `This ${type} is not approved yet, so it cannot have a colour`,
    );
  }
}
