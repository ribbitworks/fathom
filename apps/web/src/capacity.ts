// SPDX-License-Identifier: Apache-2.0

// The Capacity page's tabs, which a role sees, from each tab's needs, and the table of views each
// grid tab keeps.

import {
  allocationsViewChoices,
  type CapacityMode,
  type ViewTable,
  capacityModeNames,
  capacityModeNeeds,
  type ClassAccess,
  opensWith,
} from "@fathom/shared";
import { z } from "zod";

// Addresses from before the tabs were named for their rows open the tab that took each one's place.
const formerModes = new Map<unknown, CapacityMode>([
  ["allocations", "people"],
  ["feature-teams", "features"],
]);

export const capacityModeSchema = z.preprocess(
  (mode) => formerModes.get(mode) ?? mode,
  z.enum(capacityModeNames),
);

// The tab the planning settings had before they moved to a page of their own, which an address from
// before then still names.
export const settingsMode = "settings";

// Each tab's table, whose views it keeps.
export const capacityTables = {
  people: "capacity",
  features: "feature-assignments",
} as const satisfies Record<CapacityMode, ViewTable>;

export type CapacityGridMode = keyof typeof capacityTables;

// The choices each grid tab keeps in its view, by their names in the address.
export const capacityTabChoices: Record<
  CapacityMode,
  readonly (keyof typeof allocationsViewChoices.shape)[]
> = {
  people: allocationsViewChoices.keyof().options,
  features: [],
};

// The grid tab each table is shown on; none for another page's table.
const capacityModesOfTables: Partial<Record<ViewTable, CapacityGridMode>> = {
  [capacityTables.people]: "people",
  [capacityTables.features]: "features",
};

export const capacityModeOfTable = (
  table: ViewTable,
): CapacityGridMode | undefined =>
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  capacityModesOfTables[table];

export const capacityModes = (access: ClassAccess) =>
  capacityModeNames.filter((mode) =>
    // The mode is always one of the fixed modes.
    // eslint-disable-next-line security/detect-object-injection
    opensWith([capacityModeNeeds[mode]], access),
  );

// The mode shown: the one asked for, where the role sees it, or else the first it sees; for a role
// that sees none, which the page's route keeps out, the first of all.
export function shownCapacityMode(
  asked: CapacityMode | typeof settingsMode | undefined,
  access: ClassAccess,
): CapacityMode {
  const modes = capacityModes(access);
  return (
    modes.find((mode) => mode === asked) ?? modes[0] ?? capacityModeNames[0]
  );
}
