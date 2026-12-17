// SPDX-License-Identifier: Apache-2.0

// What a lookup column may show: one column of the records its Record column links to, built in or
// added, never another lookup, so a lookup goes one hop only.

import type { Tier } from "./access.ts";
import { builtInColumnNames } from "./changes.ts";
import {
  builtInColumnsOf,
  featureReleaseColumnKey,
  shownColumnNames,
  spanColumnsOf,
} from "./column-headings.ts";
import type { ColumnTable } from "./column-tables.ts";
import {
  type BuiltInTiers,
  builtInColumnNeeds,
  builtInColumnsFrom,
  builtInColumnTiers,
} from "./data-classes.ts";
import { featureTeamColumnNames } from "./feature-teams.ts";
import { type FieldType, holdsDays, type LinkedTable } from "./people.ts";
import { isId } from "./record-keys.ts";

// The table whose added columns each linked table's records hold: People's for planned hires,
// which People shows with its people. Feature teams have none.
export const addedColumnsOfLinked: Readonly<
  Record<LinkedTable, ColumnTable | null>
> = {
  people: "people",
  features: "features",
  projects: "projects",
  proposals: "proposals",
  customers: "customers",
  milestones: "milestones",
  releases: "releases",
  schedules: "schedules",
  feature_teams: null,
  activities: "activities",
  planned_hires: "people",
};

// People's built-in columns a lookup may show, for people and planned hires: all but those seen
// only with a permission, or with other columns, beyond their class, so a lookup's class alone says
// who sees it.
const peopleShowable: ReadonlyMap<string, string> = new Map(
  [...builtInColumnNames].filter(
    ([key]) => !builtInColumnNeeds.has(key) && !builtInColumnsFrom.has(key),
  ),
);

// Features' built-in columns a lookup may show: those kept on a feature, and its release, worked out
// from its target cycle, where Features shows it.
const featuresShowable: ReadonlyMap<string, string> = new Map(
  [...builtInColumnsOf.features].flatMap(([key, heading]) =>
    key === "startCycle"
      ? [
          [featureReleaseColumnKey, shownColumnNames.release],
          [key, heading],
        ]
      : [[key, heading]],
  ),
);

// The built-in columns a lookup may show of each linked table, by key, with their headings.
export const lookupShowable: Readonly<
  Record<LinkedTable, ReadonlyMap<string, string>>
> = {
  ...builtInColumnsOf,
  people: peopleShowable,
  features: featuresShowable,
  feature_teams: new Map(Object.entries(featureTeamColumnNames)),
  planned_hires: peopleShowable,
};

// Whether a column a lookup or calculation follows is an added column, named by its identifier,
// rather than a built-in one, named by its key.
export const isAddedColumnId = isId;

// Whether a lookup shows a day, month or cycle a team size or end date may work from: one of the
// linked table's own, or its added column holding a day, by that column's type.
export const lookupShowsSpan = (
  linked: LinkedTable | undefined,
  shows: string | null | undefined,
  shownType: FieldType | undefined,
): boolean => {
  if (linked === undefined || shows == null) return false;
  if (!isAddedColumnId(shows)) return spanColumnsOf(linked).includes(shows);
  return shownType !== undefined && holdsDays(shownType);
};

// The class of a built-in column a lookup shows: one of People's, shown for people and planned
// hires, by its detail or list; any other table's, General, seen with its table.
export const builtInShownTier = (
  table: LinkedTable,
  key: string,
  tiers: BuiltInTiers,
): Tier =>
  (table === "people" || table === "planned_hires"
    ? builtInColumnTiers(tiers).get(key)
    : undefined) ?? "general";

// The class of the column a lookup shows: an added one's, as given, or a built-in one's.
export const lookupShownTier = <Added extends Tier | undefined>(
  table: LinkedTable,
  shows: string,
  builtIn: BuiltInTiers,
  addedTier: (id: string) => Added,
): Tier | Added =>
  isAddedColumnId(shows)
    ? addedTier(shows)
    : builtInShownTier(table, shows, builtIn);
