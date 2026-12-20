// SPDX-License-Identifier: Apache-2.0

// People's and feature teams' names on Capacity as the Draft view shows them: people's as their
// drafts rename them, sent with the team months, and teams' as their own drafts do, each with the
// draft that marks it.

import type {
  FeatureTeams,
  OrgChart,
  RenameDraft,
  Show,
  TeamMonths,
} from "@fathom/shared";
import { changedValue } from "./draft-marks.ts";
import { teamAsShown } from "./feature-teams.ts";
import type { Renaming } from "./grid-drafts.ts";
import { viewedDraft } from "./status-mark.tsx";
import type { HeadedTeam } from "./team-months.tsx";

// A draft renaming someone or some work, as a line or a heading marks it, with the live name.
export type Rename = RenameDraft;

// Someone's drafted name, with the draft that gives it, which holds the live one.
export type Renamed = NonNullable<TeamMonths["people"][number]["rename"]>;

// A name as it is live: the draft's live name, where a draft renames it.
export const liveNameOf = ({
  name,
  rename,
}: {
  name: string;
  rename?: Rename | undefined;
}): string => (typeof rename?.live.name === "string" ? rename.live.name : name);

export const personLiveName = ({ name, draft }: Renamed): string =>
  liveNameOf({ name, rename: draft });

export const noRenames: ReadonlyMap<string, Renamed> = new Map();

// The drafts renaming people, by person, as the team months tell them to the reader.
export const personRenames = (
  teamMonths: TeamMonths,
): ReadonlyMap<string, Renamed> =>
  new Map(
    teamMonths.people.flatMap(({ id, rename }): [string, Renamed][] =>
      rename === undefined ? [] : [[id, rename]],
    ),
  );

// A row's name as a table marks a value another draft changes: the rename's mark, its tip naming
// the live name.
export function nameRenaming(renamed: Renamed): Renaming | undefined {
  const draft = changedValue(renamed.draft, "name");
  return draft === undefined
    ? undefined
    : { draft, by: undefined, live: undefined, was: personLiveName(renamed) };
}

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
      viewedDraft(renamed.draft, show).draft === undefined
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
      : { ...manager, draft: renamed.draft };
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
