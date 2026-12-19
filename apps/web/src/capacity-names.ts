// SPDX-License-Identifier: Apache-2.0

// People's and feature teams' names on Capacity as the Draft view shows them: people's as their
// drafts rename them, sent with the team months, and teams' as their own drafts do, each with the
// draft that marks it.

import type {
  AllocatedFeature,
  FeatureTeams,
  OrgChart,
  Show,
  TeamMonths,
} from "@fathom/shared";
import { changedValue } from "./draft-marks.ts";
import { teamAsShown } from "./feature-teams.ts";
import type { Renaming } from "./grid-drafts.ts";
import { viewedDraft } from "./status-mark.tsx";
import type { HeadedTeam } from "./team-months.tsx";

// A draft renaming someone, as a line or a heading marks it, with the live name.
export type Rename = NonNullable<AllocatedFeature["rename"]>;

// Someone's drafted name, with the draft that gives it, which holds the live one.
export interface Renamed {
  name: string;
  rename: Rename;
}

// Someone's name as it is live, which personRenames always puts in the rename.
export const personLiveName = ({ rename }: Renamed): string =>
  rename.live.name as string;

export const noRenames: ReadonlyMap<string, Renamed> = new Map();

// The drafts renaming people, by person, as the team months tell them to the reader.
export function personRenames(
  teamMonths: TeamMonths,
): ReadonlyMap<string, Renamed> {
  return new Map(
    teamMonths.people.flatMap(
      ({ id, preferredName, rename }): [string, Renamed][] =>
        rename === undefined
          ? []
          : [
              [
                id,
                {
                  name: rename.name,
                  rename: {
                    action: "changed",
                    changed: ["name"],
                    live: { name: preferredName },
                    state: rename.state,
                    ...(rename.unpublished === true
                      ? { unpublished: true }
                      : {}),
                  },
                },
              ],
            ],
    ),
  );
}

// A row's name as a table marks a value another draft changes: the rename's mark, its tip naming
// the live name.
export const nameRenaming = (renamed: Renamed): Renaming => ({
  // A rename always changes the name.
  draft: changedValue(renamed.rename, "name") as Renaming["draft"],
  by: undefined,
  live: undefined,
  was: personLiveName(renamed),
});

// The team months and the chart with everyone named as the Draft view shows them: as their draft
// renames them, unless the view leaves the draft out.
export function namedAsShown(
  { teamMonths, chart }: { teamMonths: TeamMonths; chart: OrgChart },
  renames: ReadonlyMap<string, Renamed>,
  show: Show,
): { teamMonths: TeamMonths; chart: OrgChart } {
  if (renames.size === 0) return { teamMonths, chart };
  const nameOf = (id: string, live: string) => {
    const renamed = renames.get(id);
    return renamed === undefined ||
      viewedDraft(renamed.rename, show).draft === undefined
      ? live
      : renamed.name;
  };
  const named = (manager: { id: string; name: string } | null) =>
    manager === null
      ? null
      : { ...manager, name: nameOf(manager.id, manager.name) };
  return {
    teamMonths: {
      ...teamMonths,
      people: teamMonths.people.map(({ managers, ...person }) => ({
        ...person,
        preferredName: nameOf(person.id, person.preferredName),
        manager: named(person.manager),
        ...(managers === undefined
          ? {}
          : {
              managers: Object.fromEntries(
                Object.entries(managers).map(([month, manager]) => [
                  month,
                  named(manager),
                ]),
              ),
            }),
      })),
    },
    chart: {
      ...chart,
      people: chart.people.map((person) => ({
        ...person,
        preferredName: nameOf(person.id, person.preferredName),
      })),
    },
  };
}

// The managers given, each with the draft renaming them, for their headings.
export const managersRenamed = (
  managers: readonly { id: string; name: string }[],
  renames: ReadonlyMap<string, Renamed>,
): { id: string; name: string; draft?: Rename }[] =>
  managers.map((manager) => {
    const renamed = renames.get(manager.id);
    return renamed === undefined
      ? manager
      : { ...manager, draft: renamed.rename };
  });

// The teams people are on, each headed as the Features tab heads it, with its draft. A team the
// view takes away keeps its live name, since approved allocations still put people on it.
export const headedTeams = (
  teams: TeamMonths["teams"],
  featureTeams: FeatureTeams,
  { show, day, now }: { show: Show; day: string; now: string },
): HeadedTeam[] => {
  const byId = new Map(featureTeams.teams.map((team) => [team.id, team]));
  return teams.map((team): HeadedTeam => {
    const featureTeam = byId.get(team.id);
    const shown =
      featureTeam === undefined
        ? undefined
        : teamAsShown(featureTeam, show, day, now)?.team;
    return shown === undefined
      ? team
      : { ...team, name: shown.name, draft: shown.draft };
  });
};
