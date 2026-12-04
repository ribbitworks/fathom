// SPDX-License-Identifier: Apache-2.0

// A feature's or an activity's own colour. Part of the data access layer.

import { activities, type Database, features } from "@fathom/db";
import { knownColour, type PaletteColour } from "@fathom/shared";
import type { Actor } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import { setColourOf } from "./colours.ts";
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

// Those who decide who builds what choose the colours of what is built.
export const coloursFeatures = (actor: Actor): boolean =>
  editsDraft(actor, "feature-team") && readsKind(featureKind, actor);

const colourers: Readonly<Record<Coloured, (actor: Actor) => boolean>> = {
  feature: coloursFeatures,
  activity: (actor) => editsKind(actor, "activity"),
};

// Narrower than each kind's table, which the shared setter needs to know has a colour.
const colourKeys = {
  feature: { table: features, key: features.id },
  activity: { table: activities, key: activities.id },
} as const;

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
  await setColourOf(
    database,
    // eslint-disable-next-line security/detect-object-injection
    colourKeys[type],
    id,
    colour,
    `Only an approved ${type} can have a colour`,
  );
}
