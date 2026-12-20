// SPDX-License-Identifier: Apache-2.0

// Feature teams, through the server's API, and the cards the org chart draws for them, with their
// drafts.

import {
  byName,
  capitalized,
  type FeatureTeam,
  type FeatureTeamChange,
  type FeatureTeamDraft,
  type FeatureTeamRequest,
  type FeatureTeams,
  featureTeamsSchema,
  type OrgChart,
  type OrgChartPerson,
  mergeRows,
  type PaletteColour,
  type RowsTouched,
  savedFeatureTeamsAnswerSchema,
  savedSchema,
  type Show,
  type TeamHire,
} from "@fathom/shared";
import { z } from "zod";
import { dayQuery, sendDeleteFor, sendJson, sendJsonFor } from "./api.ts";
import type { Saved } from "./saving.ts";
import { expectedWords, formatDay } from "./day-formats.ts";
import {
  type ChartPerson,
  dayUnlessShown,
  type FillerWords,
} from "./org-chart.ts";
import { takenBackIn, besideLive } from "./draft-marks.ts";
import { type DraftedPart } from "./status-mark.tsx";

// The teams on a day, today unless another is given, with drafts for those who see them.
export const featureTeamsQueryOn = dayQuery(
  "feature-teams",
  "/api/feature-teams",
  featureTeamsSchema,
);

export const featureTeamsQuery = featureTeamsQueryOn(undefined);

const teamPath = (id: string) => `/api/feature-teams/${encodeURIComponent(id)}`;

// The teams with the rows a save touched merged in.
export const withSavedTeams = (
  data: FeatureTeams,
  rows: RowsTouched<FeatureTeam>,
): FeatureTeams => ({ ...data, teams: mergeRows(data.teams, rows) });

export async function createFeatureTeam(
  request: FeatureTeamRequest,
): Promise<Saved<FeatureTeam> & { id: string }> {
  return sendJsonFor(
    "POST",
    "/api/feature-teams",
    request,
    savedFeatureTeamsAnswerSchema.extend({ id: z.string() }),
  );
}

// Each save but removing a team answers with the rows it touched, as the teams now show them.
export async function updateFeatureTeam(
  id: string,
  change: FeatureTeamChange,
): Promise<Saved<FeatureTeam>> {
  return sendJsonFor(
    "PATCH",
    teamPath(id),
    change,
    savedFeatureTeamsAnswerSchema,
  );
}

// Drafts removing a team, or discards the draft of one only drafted to be added.
export async function deleteFeatureTeam(id: string): Promise<string | null> {
  return (await sendDeleteFor(teamPath(id), savedSchema)).changeSetId;
}

export async function discardFeatureTeamDraft(
  id: string,
): Promise<Saved<FeatureTeam>> {
  return sendDeleteFor(`${teamPath(id)}/draft`, savedFeatureTeamsAnswerSchema);
}

// Sends a rejected draft for approval again, unchanged.
export async function resubmitFeatureTeamDraft(
  id: string,
): Promise<Saved<FeatureTeam>> {
  return sendDeleteFor(
    `${teamPath(id)}/draft/rejection`,
    savedFeatureTeamsAnswerSchema,
  );
}

export async function setFeatureTeamColour(
  id: string,
  colour: PaletteColour | null,
): Promise<void> {
  await sendJson("PUT", `${teamPath(id)}/colour`, { colour });
}

// Names someone a team holds whom the reader cannot be shown.
export const someoneUnseen = "Someone this role can't see";

// Someone on a team as it names them, and, for a planned hire, what the team says of it.
export interface TeamPerson {
  name: string;
  hire?: TeamHire;
}

// Finds someone on a team: anyone it names by the team's own names, which include those who have not
// started and planned hires as People names them, then by the org chart. The team says which are
// planned hires, and what its details show of each.
export function teamPersonOf(
  team: FeatureTeam,
  people: readonly OrgChartPerson[],
): (personId: string) => TeamPerson {
  const names = new Map(Object.entries(team.names));
  const cards = new Map(people.map((person) => [person.id, person]));
  const hires = new Map(Object.entries(team.hires ?? {}));
  return (personId) => {
    const name =
      names.get(personId) ??
      cards.get(personId)?.preferredName ??
      someoneUnseen;
    const hire = hires.get(personId);
    return hire === undefined ? { name } : { name, hire };
  };
}

export const filledByWords = "Filled by";

export const fillerWords = ({
  name,
  starts,
}: NonNullable<TeamHire["filledBy"]>): FillerWords => ({
  name,
  ...(starts === undefined ? {} : { starts: `starts ${formatDay(starts)}` }),
});

// When a planned hire on a team starts: by whom it's filled, from the day they start where given;
// otherwise the month it's expected, or that it has no target date.
export function teamHireWords(hire: TeamHire): string {
  const { filledBy } = hire;
  if (filledBy === undefined) return capitalized(expectedWords(hire));
  const { name, starts } = fillerWords(filledBy);
  return [
    `${filledByWords} ${name}`,
    ...(starts === undefined ? [] : [starts]),
  ].join(", ");
}

type HireStart = "filled" | "expected" | "undated";

// Filled hires first, then those expected, with no target date last.
const startRank: Record<HireStart, number> = {
  filled: 0,
  expected: 1,
  undated: 2,
};

const startOf = ({ filledBy, undated }: TeamHire): HireStart => {
  if (filledBy !== undefined) return "filled";
  return undated === true ? "undated" : "expected";
};

// Planned hires on a team by when they start, then by name.
export const plannedHireOrder = (
  a: { name: string; hire: TeamHire },
  b: { name: string; hire: TeamHire },
): number =>
  startRank[startOf(a.hire)] - startRank[startOf(b.hire)] ||
  a.hire.expected.localeCompare(b.hire.expected) ||
  byName(a, b);

export function teamPersonNamer(
  team: FeatureTeam,
  people: readonly OrgChartPerson[],
): (personId: string) => string {
  const personOf = teamPersonOf(team, people);
  return (personId) => personOf(personId).name;
}

// A team as it is live: its draft's changes taken back, or none for one only drafted to be added.
export function liveTeam(team: FeatureTeam): FeatureTeam | undefined {
  const { draft } = team;
  if (draft === undefined) return team;
  if (draft.action === "created") return undefined;
  return {
    ...team,
    ...(draft.live.name === undefined ? {} : { name: draft.live.name }),
    ...(draft.live.leadId === undefined ? {} : { leadId: draft.live.leadId }),
  };
}

// A team as a Draft view shows it, keeping its draft, so the Draft view decides how it is marked:
// live, with a rejected draft taken back, or as drafted; none where it isn't there.
export const teamIn = (
  team: FeatureTeam,
  show: Show,
): FeatureTeam | undefined =>
  show === "live" || takenBackIn(team.draft, show) ? liveTeam(team) : team;

// The day a drafted change of lead takes effect: its day, or today for a change given no day.
export const draftedDay = (draft: FeatureTeamDraft, now: string): string =>
  draft.leadDay ?? draft.hireLeadDay ?? now;

// When a drafted change of lead takes effect, unless that is the day shown.
export const takesEffect = (
  draft: FeatureTeamDraft,
  shown: string,
  now: string,
): string | undefined => dayUnlessShown(draftedDay(draft, now), shown);

// Someone leading a team as a Draft view shows it: what the team's draft does to their lead of it,
// whatever the view, which decides how it shows, and from when a change of lead takes effect, where
// that isn't the day shown.
export interface TeamLead {
  id: string;
  part: DraftedPart | undefined;
  from: string | undefined;
}

export interface LeadChange {
  draft: FeatureTeamDraft;
  liveLeadId: string | null;
  from: string | undefined;
}

export interface TeamAsShown {
  // As the Draft view shows it, keeping its draft.
  team: FeatureTeam;
  // The draft marking it, unless the view takes it back.
  draft: FeatureTeamDraft | undefined;
  // Whether the draft adds or removes the team itself.
  part: DraftedPart | undefined;
  renamed: boolean;
  lead: TeamLead | undefined;
  // The draft changing the lead, the live lead it replaces, and from when it takes effect, where
  // that isn't the day shown.
  leadChange: LeadChange | undefined;
  // Beside live, the live lead a draft takes off the team's lead.
  replaced: TeamLead | undefined;
}

// What a draft adding or removing a team does to it, and so to its lead.
const teamParts: Record<FeatureTeamDraft["action"], DraftedPart | undefined> = {
  created: "added",
  deleted: "removed",
  changed: undefined,
};

// A team as a Draft view shows it on a day; none where it isn't there. Allocations make its
// members, so a draft changes only its name and lead.
export function teamAsShown(
  team: FeatureTeam,
  show: Show,
  day: string,
  now: string,
): TeamAsShown | undefined {
  const shown = teamIn(team, show);
  if (shown === undefined) return undefined;
  const draft = takenBackIn(team.draft, show) ? undefined : team.draft;
  const live = liveTeam(team);
  const changesLead =
    draft?.action === "changed" && draft.changed.includes("leadId");
  const from = changesLead ? takesEffect(draft, day, now) : undefined;
  const part = draft === undefined ? undefined : teamParts[draft.action];
  const partOf = (id: string): DraftedPart | undefined => {
    if (part !== undefined || !changesLead) return part;
    return id === team.leadId ? "added" : "removed";
  };
  const leadOf = (id: string | null): TeamLead | undefined => {
    if (id === null) return undefined;
    const part = partOf(id);
    return { id, part, from: part === undefined ? undefined : from };
  };
  const liveLead = live?.leadId ?? null;
  return {
    team: shown,
    draft,
    part,
    renamed: draft?.action === "changed" && draft.changed.includes("name"),
    lead: leadOf(shown.leadId),
    leadChange: changesLead ? { draft, liveLeadId: liveLead, from } : undefined,
    replaced:
      besideLive(show) && changesLead && liveLead !== shown.leadId
        ? leadOf(liveLead)
        : undefined,
  };
}

export interface LedTeam {
  team: FeatureTeam;
  // What the team's draft does to their lead of it, or that it renames the team, and from when a
  // change of lead takes effect, where that isn't the day shown.
  part: DraftedPart | undefined;
  from: string | undefined;
}

// The teams someone leads in a Draft view. A lead need not be a member.
export function teamsLedBy(
  teams: readonly FeatureTeam[],
  personId: string,
  show: Show,
  shownDay: string,
  now: string,
): LedTeam[] {
  return teams.flatMap((team): LedTeam[] => {
    const shown = teamAsShown(team, show, shownDay, now);
    const led = [shown?.lead, shown?.replaced].find(
      (lead) => lead?.id === personId,
    );
    if (shown === undefined || led === undefined) return [];
    return [
      {
        team: shown.team,
        part: led.part ?? (shown.renamed ? "changed" : undefined),
        from: led.from,
      },
    ];
  });
}

// The card id of a person on a team, since someone on two teams has a card under each.
export const memberCardId = (teamId: string, personId: string) =>
  `${teamId} ${personId}`;

// The id of a team's own card while it has no lead.
export const teamCardId = (teamId: string) => `${teamId} team`;

// The cards feature teams are drawn from: the chart's people, and the filled hires it draws on their
// teams alone.
export const teamCardPeople = ({
  people,
  filled = [],
}: Pick<OrgChart, "people" | "filled">): OrgChartPerson[] => [
  ...people,
  ...filled,
];

// The chart's people as feature teams: each team's lead, or a card naming it while it has none,
// with its members under it, from the people the org chart draws. A team's colour reaches its lead's
// card, which names it as a manager's team is named.
export function featureTeamPeople(
  teams: readonly FeatureTeam[],
  everyone: readonly OrgChartPerson[],
  show: Show,
  day: string,
  now: string,
): ChartPerson[] {
  const byId = new Map(everyone.map((person) => [person.id, person]));
  return teams.flatMap((team): ChartPerson[] => {
    const asShown = teamAsShown(team, show, day, now);
    if (asShown === undefined) return [];
    const { team: shown, draft } = asShown;
    const live = liveTeam(team);
    // A lead's card, or the team's own while it has none, marked with what the draft does to it,
    // and from when, on a line of its own, as a move from another day is. Live only leaves the
    // card unmarked: Live's dot on a person's name would read as their own removal waiting.
    const ledBy = (lead: TeamLead | undefined): Partial<ChartPerson> =>
      show === "live" || draft === undefined || lead?.part === undefined
        ? {}
        : {
            teamPart: { draft, part: lead.part },
            ...(lead.from === undefined ? {} : { movedFrom: lead.from }),
          };
    const liveName = live?.name ?? null;
    const hires = new Map(Object.entries(team.hires ?? {}));
    // A planned hire's card says who fills it, as its team's details do, where the team names them.
    const onTeam = (person: OrgChartPerson): ChartPerson => {
      const hire = hires.get(person.id);
      return hire?.filledBy === undefined
        ? person
        : {
            ...person,
            filled: {
              ...fillerWords(hire.filledBy),
              personId: hire.filledBy.id,
            },
          };
    };
    const found = shown.leadId === null ? undefined : byId.get(shown.leadId);
    const lead = found === undefined ? undefined : onTeam(found);
    const rootId =
      lead === undefined ? teamCardId(team.id) : memberCardId(team.id, lead.id);
    const card: ChartPerson =
      lead === undefined
        ? {
            id: rootId,
            keyNumber: team.keyNumber,
            preferredName: shown.name,
            employeeId: null,
            position: "No feature lead",
            teamName: shown.name,
            teamColour: team.colour,
            managerId: null,
            approvedTeamName: liveName,
            featureTeam: shown.name,
            featureTeamId: team.id,
            teamKeyNumber: team.keyNumber,
            teamCard: true,
            ...ledBy({ id: rootId, part: asShown.part, from: undefined }),
          }
        : {
            ...lead,
            id: rootId,
            ownId: lead.id,
            teamName: shown.name,
            teamColour: team.colour,
            managerId: null,
            approvedTeamName: liveName,
            featureTeam: shown.name,
            featureTeamId: team.id,
            teamKeyNumber: team.keyNumber,
            ...ledBy(asShown.lead),
          };
    // A draft renaming the team, in any Draft view, which decides how it shows, with the live name
    // drawn under it beside live, all marked on its root card's team name.
    const renaming = asShown.renamed ? draft : undefined;
    const teamMarks: Partial<ChartPerson> = {
      ...(renaming === undefined
        ? show === "live" && draft !== undefined
          ? { teamDraft: draft }
          : {}
        : {
            renamed: {
              live: besideLive(show) ? liveName : null,
              draft: {
                teamName: shown.name,
                state: renaming.state,
                unpublished: renaming.unpublished === true,
              },
            },
          }),
    };
    const root: ChartPerson = { ...card, ...teamMarks };
    const members = shown.members.flatMap((personId): ChartPerson[] => {
      const person = byId.get(personId);
      if (person === undefined || personId === lead?.id) return [];
      return [
        {
          ...onTeam(person),
          id: memberCardId(team.id, personId),
          ownId: personId,
          teamName: null,
          teamColour: null,
          managerId: rootId,
          featureTeam: shown.name,
          featureTeamId: team.id,
        },
      ];
    });
    // The live lead a draft replaces is drawn under the team only while off it, since a member's card
    // is there already.
    const replaced = asShown.replaced;
    const replacedPerson =
      replaced === undefined || shown.members.includes(replaced.id)
        ? undefined
        : byId.get(replaced.id);
    const leaving: ChartPerson[] =
      replaced === undefined || replacedPerson === undefined
        ? []
        : [
            {
              ...onTeam(replacedPerson),
              id: memberCardId(team.id, replaced.id),
              ownId: replaced.id,
              teamName: null,
              teamColour: null,
              managerId: rootId,
              featureTeam: shown.name,
              featureTeamId: team.id,
              ...ledBy(replaced),
            },
          ];
    return [root, ...leaving, ...members];
  });
}
