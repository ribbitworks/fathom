// SPDX-License-Identifier: Apache-2.0

// Reading feature teams: the live teams on a day, each person's and planned hire's teams, the records
// their drafts would make, and every team as a reader sees it. Part of the data access layer.

import {
  type Database,
  featureTeamLeads,
  featureTeams,
  inChunks,
  people,
  type Reader,
  readInChunks,
} from "@fathom/db";
import {
  byName,
  disbandedMonth,
  type FeatureTeam,
  type FeatureTeamDraft,
  type FeatureTeams,
  knownColour,
  type PersonFeatureTeam,
  type Tier,
  type WorkedOutMembership,
  bySubject,
  inForceOn,
  removedWhenApplied,
  seesEmployment,
  seesField,
} from "@fathom/shared";
import { and, inArray, or, sql } from "drizzle-orm";
import { type Actor, requirePermission, requireView } from "../access.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import { draftMakers } from "./draft-makers.ts";
import { type DraftsRead, draftsForRules, draftsRead } from "./drafts.ts";
import {
  type Everyone,
  hasLeft,
  isPlannedHire,
  leftBy,
  type Member,
} from "./feature-team-rules.ts";
import {
  discardsWholeTeam,
  draftAsSeen,
  draftedOn,
  type FillerSight,
  hireDayOn,
  hireLeadDaySeen,
  hireOnTeamSeen,
  membersSeen,
  type LeadRecord,
  type LeadRun,
  leadRunOf,
  namesSeen,
  peopleAsTodayOn,
  peopleNamed,
  seesTeamField,
  type TeamSight,
  teamSight,
  toldOf,
  withoutLeavers,
} from "./feature-team-sight.ts";
import { expectedShown, recordType as hireRecordType } from "./hire-fields.ts";
import { hiresOf } from "./hire-reads.ts";
import { notStarted } from "./people-reads.ts";
import { type KeyNumbers, keyNumberOf, readKeyNumbers } from "./record-keys.ts";
import { readToday } from "./settings.ts";
import { builtInTier } from "./values.ts";
import {
  type Membership,
  readMemberships,
  readStandIns,
} from "./feature-team-memberships.ts";
import { recordType } from "./feature-team-records.ts";
import { text } from "./reporting.ts";

// Whom a lead record names: its person or its planned hire, or null for no lead.
export const leadColumn = sql<
  string | null
>`coalesce(${featureTeamLeads.leadId}, ${featureTeamLeads.leadPlannedHireId})`;

interface LiveTeams {
  // Each team as recorded and drafted: its name and lead on the day asked for.
  teams: Map<string, Recorded>;
  // Each team's members on the day, as allocations make them, kept apart so no draft holds them.
  members: Map<string, string[]>;
  colours: Map<string, string | null>;
  // By team, the day each member on it then joined it, and the day its lead then started to lead it.
  since: Map<string, TeamDays>;
  // The teams' memberships on every day, as read, for what else the read works out from them.
  memberships: Membership[];
}

interface TeamDays {
  members: Map<string, string>;
  lead?: LeadRun;
}

// The live teams given, or every team, with their members and lead as of a day, leaving out those
// who have left by the day their employment is judged on, which is that same day unless the reader
// is shown people as they are today.
export async function readLiveTeams(
  reader: Reader,
  day: string,
  {
    ids,
    employmentDay = day,
    known,
  }: {
    ids?: readonly string[];
    employmentDay?: string;
    known?: readonly Membership[];
  } = {},
): Promise<LiveTeams> {
  const rows: (typeof featureTeams.$inferSelect)[] = [];
  const leadRecords: (LeadRecord & { teamId: string })[] = [];
  const read = async (chunk?: readonly string[]) => {
    leadRecords.push(
      ...(await reader
        .select({
          teamId: featureTeamLeads.teamId,
          leadId: leadColumn,
          personId: featureTeamLeads.leadId,
          fromDate: featureTeamLeads.fromDate,
        })
        .from(featureTeamLeads)
        .where(
          and(
            chunk === undefined
              ? undefined
              : inArray(featureTeamLeads.teamId, [...chunk]),
            sql`${featureTeamLeads.fromDate} <= ${day}`,
          ),
        )),
    );
    rows.push(
      ...(await reader
        .select()
        .from(featureTeams)
        .where(
          chunk === undefined
            ? undefined
            : inArray(featureTeams.id, [...chunk]),
        )),
    );
  };
  if (ids === undefined) await read();
  else for (const chunk of inChunks([...ids])) await read(chunk);
  // Membership is worked out from every allocation, so a read of some teams that already has it
  // passes it on.
  const asked = new Set(ids);
  const everyDay =
    known === undefined
      ? await readMemberships(reader, ids === undefined ? {} : { teams: ids })
      : known.filter(({ teamId }) => asked.has(teamId));
  const memberships = everyDay.filter(({ fromDate }) => fromDate <= day);
  const joined = joinedOn(memberships, day);
  const leads = bySubject(leadRecords, ({ teamId }) => teamId);
  const everyone = await readMembers(
    reader,
    [
      ...memberships.map(({ memberId }) => memberId),
      ...leadRecords.flatMap(({ leadId }) => leadId ?? []),
    ],
    employmentDay,
    undefined,
  );
  const teams = new Map<string, Recorded>();
  const members = new Map<string, string[]>();
  const since = new Map<string, TeamDays>();
  const gone = (id: string) => hasLeft(everyone.get(id));
  for (const row of rows) {
    const onTeam = [...(joined.get(row.id)?.keys() ?? [])];
    const leadRecordsOn = leads.get(row.id) ?? [];
    const leading = inForceOn(leadRecordsOn, day);
    const leadId = leading?.leadId ?? null;
    const ledSince = leading && leadRunOf(leadRecordsOn, leading);
    since.set(row.id, {
      members: joined.get(row.id) ?? new Map<string, string>(),
      ...(ledSince === undefined ? {} : { lead: ledSince }),
    });
    teams.set(row.id, withoutLeavers({ name: row.name, leadId }, everyone));
    members.set(row.id, onTeam.filter((id) => !gone(id)).sort());
  }
  return {
    teams,
    members,
    colours: new Map(rows.map(({ id, colour }) => [id, colour])),
    since,
    memberships: everyDay,
  };
}

// By team, those on it as of a day and the day each then joined, from records of joining and leaving:
// each member's latest record says whether they are on it, and the record that put them back on it
// after a leave, the day they joined.
function joinedOn(
  memberships: readonly WorkedOutMembership[],
  day: string,
): Map<string, Map<string, string>> {
  const joined = new Map<string, Map<string, string>>();
  for (const { teamId, memberId, member, fromDate } of memberships) {
    if (fromDate > day) continue;
    const days = joined.get(teamId) ?? new Map<string, string>();
    // Allocations give each member's joining and leaving in turn, never two of one in a row.
    if (member) days.set(memberId, fromDate);
    else days.delete(memberId);
    joined.set(teamId, days);
  }
  return joined;
}

// A planned hire on a team as of a day through the allocations its fill moved, with who filled it
// and the day it joined.
export interface StandInOnTeam {
  hireId: string;
  filledBy: string;
  from: string;
}

// By team, the planned hires on teams as of a day through the months their fills moved, of people
// who start after the day their employment is judged on.
async function readStandInsOn(
  reader: Reader,
  day: string,
  employmentDay: string,
): Promise<Map<string, StandInOnTeam[]>> {
  const { records, fillers } = await readStandIns(reader, employmentDay);
  return new Map(
    [...joinedOn(records, day)].map(([teamId, days]) => [
      teamId,
      [...days].map(([hireId, from]) => ({
        hireId,
        filledBy: String(fillers.get(hireId)),
        from,
      })),
    ]),
  );
}

// A team as People names it, by name, with its colour.
export const namedTeam = (
  id: string,
  name: unknown,
  colour: string | null | undefined,
): PersonFeatureTeam => ({
  id,
  name: String(name),
  colour: knownColour(colour),
});

// The drafts renaming the teams given, as the reader is told of them where the teams are listed,
// with each team's name as drafted. Only the rename is told: who leads a team is no part of the teams
// a person is on.
async function teamRenamesSeen(
  reader: Reader,
  told: { actor: Actor; today: string },
  teams: ReadonlyMap<string, Recorded>,
  day: string,
): Promise<Map<string, { name: string; draft: FeatureTeamDraft }>> {
  const { actor, today } = told;
  const drafts = [...(await teamDraftsTold(reader, actor, [...teams.keys()]))];
  const seen = (field: string) =>
    field === "name" && seesTeamField(actor)(field);
  // Its makers are those of the rename alone, as are those the draft names.
  const makers = await draftMakers(
    reader,
    recordType,
    drafts.map(([id]) => id),
    seen,
    actor,
  );
  const sight: TeamSight = {
    ...teamSight(actor, new Map(), { day, today }),
    seesPeople: false,
    seesDays: false,
    approves: false,
    seen,
  };
  return new Map(
    drafts.flatMap(([id, draft]) => {
      const before = teams.get(id);
      const after = draftedOn(before, before, draft);
      // A removal renames nothing.
      if (after === undefined) return [];
      const told = draftAsSeen(
        sight,
        { before, teamToday: before, after, team: after },
        draft,
        makers.get(id),
      ).draft;
      return told === undefined
        ? []
        : [[id, { name: String(after.name), draft: told }] as const];
    }),
  );
}

// The live teams each person and planned hire is on as of a day, by name, each with its colour, by
// person or planned hire, and, when hires stand in for people, each filled hire whose person starts
// later on the teams its fill's months make. A reader told of drafts has each team named as its
// draft renames it, with the rename beside.
export async function readTeamsOfMembers(
  reader: Reader,
  day: string,
  hiresStandIn: boolean,
  told?: { actor: Actor; today: string },
): Promise<Map<string, PersonFeatureTeam[]>> {
  const { teams, members, colours } = await readLiveTeams(reader, day);
  const renamed =
    told === undefined
      ? new Map<string, { name: string; draft: FeatureTeamDraft }>()
      : await teamRenamesSeen(reader, told, teams, day);
  const standIns = hiresStandIn
    ? await readStandInsOn(reader, day, day)
    : new Map<string, StandInOnTeam[]>();
  const teamsOf = new Map<string, PersonFeatureTeam[]>();
  for (const [id, team] of teams) {
    // Every live team has its list of members, if empty.
    for (const memberId of [
      ...(members.get(id) as string[]),
      ...(standIns.get(id) ?? []).map(({ hireId }) => hireId),
    ]) {
      const rename = renamed.get(id);
      teamsOf.set(memberId, [
        ...(teamsOf.get(memberId) ?? []),
        rename === undefined
          ? namedTeam(id, team.name, colours.get(id))
          : {
              ...namedTeam(id, rename.name, colours.get(id)),
              draft: rename.draft,
            },
      ]);
    }
  }
  for (const held of teamsOf.values()) held.sort(byName);
  return teamsOf;
}

// The teams' drafts, of the teams given or every team, as the reader is told of them, with their own
// changes in place.
async function teamDraftsTold(
  reader: Reader,
  actor: Actor,
  ids?: readonly string[],
): Promise<Map<string, Draft>> {
  return new Map(
    [
      ...(await readTeamDrafts(reader, ids, actor.user.id, {
        shown: true,
        beneathOwn: (submitted) => toldOf(actor, submitted),
      })),
    ].flatMap(([id, draft]) => {
      const told = toldOf(actor, draft);
      return told === undefined ? [] : [[id, told] as const];
    }),
  );
}

// Whether the actor's discard of a team's draft takes it whole, judged by the draft they are told of.
export const discardTakesWholeTeam = async (
  reader: Reader,
  actor: Actor,
  id: string,
): Promise<boolean> =>
  discardsWholeTeam(
    seesField(actor, "featureTeamDates"),
    (await teamDraftsTold(reader, actor, [id])).get(id),
  );

export const readTeamDrafts = (
  reader: Reader,
  ids?: readonly string[],
  viewer?: string,
  read?: DraftsRead,
) => draftsRead(reader, recordType, ids, viewer, read);

// Every lead record of the teams any of the people or planned hires given has led or will lead,
// theirs and other leads'.
export async function readLeadsOfTeamsLedBy(
  reader: Reader,
  ids: readonly string[],
): Promise<{ teamId: string; leadId: string | null; fromDate: string }[]> {
  const led = [];
  for (const chunk of inChunks([...ids])) {
    led.push(
      ...(await reader
        .select({ teamId: featureTeamLeads.teamId })
        .from(featureTeamLeads)
        .where(
          or(
            inArray(featureTeamLeads.leadId, chunk),
            inArray(featureTeamLeads.leadPlannedHireId, chunk),
          ),
        )),
    );
  }
  const records = [];
  for (const chunk of inChunks([...new Set(led.map(({ teamId }) => teamId))])) {
    records.push(
      ...(await reader
        .select({
          teamId: featureTeamLeads.teamId,
          leadId: leadColumn,
          fromDate: featureTeamLeads.fromDate,
        })
        .from(featureTeamLeads)
        .where(inArray(featureTeamLeads.teamId, chunk))),
    );
  }
  return records;
}

// Every team's draft, as the editor, when given, sees the drafts, with its team.
export async function teamDraftsOf(reader: Reader, editor: string | undefined) {
  return [...(await readTeamDrafts(reader, undefined, editor))].map(
    ([teamId, { fields }]) => ({ teamId, fields }),
  );
}

// The people given who are live, with whether each has started and left as of a day, and the planned
// hires given: each one's first day on teams, the first of the month it's expected then, as
// allocations count it, whether it's filled, and whether a draft, as the viewer, when given, sees
// the drafts, removes it.
export async function readMembers(
  reader: Reader,
  ids: readonly string[],
  day: string,
  viewer: string | undefined,
): Promise<Map<string, Member>> {
  const found = new Map<string, Member>();
  for (const chunk of inChunks([...new Set(ids)])) {
    for (const person of await reader
      .select({
        id: people.id,
        preferredName: people.preferredName,
        startDate: people.startDate,
        endDate: people.endDate,
      })
      .from(people)
      .where(inArray(people.id, chunk))) {
      found.set(person.id, {
        kind: "person",
        preferredName: person.preferredName,
        startDate: person.startDate,
        endDate: person.endDate,
        started: !notStarted(person, day),
        left: leftBy(person, day),
      });
    }
  }
  const hires = await hiresOf(
    reader,
    [...new Set(ids)].filter((id) => !found.has(id)),
    day,
  );
  if (hires.size === 0) return found;
  const removing = await removalsDrafted(reader, [...hires.keys()], viewer);
  for (const [id, hire] of hires) {
    found.set(id, {
      kind: "planned-hire",
      preferredName: hire.called,
      name: hire.name,
      shownId: hire.shownId,
      position: hire.position,
      firstDay: `${expectedShown(hire, day, false).expected}-01`,
      targetDate: hire.targetDate,
      fillerStart: hire.fillerStart,
      filledBy: hire.filledBy,
      removing: removing.has(id),
    });
  }
  return found;
}

// The planned hires given that a draft removes, as the viewer, when given, sees the drafts, unless
// the removal was rejected, which keeps the hire.
async function removalsDrafted(
  reader: Reader,
  ids: readonly string[],
  viewer: string | undefined,
): Promise<Set<string>> {
  const drafts = [
    ...(await draftsForRules(reader, hireRecordType, ids, viewer)),
  ];
  return new Set(
    drafts.flatMap(([id, draft]) =>
      removedWhenApplied({ draft }) ? [id] : [],
    ),
  );
}

// The month each team disbands from, by the memberships given, which depends on when people and
// planned hires join and leave teams, which is General, and on people's end dates, so only those
// who see end dates are told it. A planned hire has no end date.
async function readDisbandedMonths(
  reader: Reader,
  memberships: readonly Membership[],
): Promise<Map<string, string>> {
  const endDates = await readInChunks(
    memberships.flatMap(({ personId }) => personId ?? []),
    (chunk) =>
      reader
        .select({ id: people.id, value: people.endDate })
        .from(people)
        .where(inArray(people.id, chunk)),
  );
  const records = memberships.map((record) => ({
    ...record,
    endDate: endDates.get(record.memberId) ?? null,
  }));
  const disbanded = new Map<string, string>();
  for (const [teamId, rows] of bySubject(records, ({ teamId }) => teamId)) {
    const month = disbandedMonth([
      ...bySubject(rows, ({ memberId }) => memberId).values(),
    ]);
    if (month !== undefined) disbanded.set(teamId, month);
  }
  return disbanded;
}

// The planned hires among those a team names, each named and described as its details show it to
// the reader, General as their names on the team are.
function hiresNamed(
  names: Record<string, string>,
  everyone: Everyone,
  {
    keys,
    positionTier,
    day,
  }: { keys: KeyNumbers; positionTier: Tier; day: string },
  fillerSight: FillerSight,
): Pick<FeatureTeam, "names" | "hires"> {
  const seen = Object.keys(names)
    .sort()
    .flatMap((id) => {
      const hire = everyone.get(id);
      return hire?.kind === "planned-hire"
        ? [
            [
              id,
              hireOnTeamSeen(
                hire,
                { keyNumber: keyNumberOf(keys, id), positionTier, day },
                fillerSight,
              ),
            ] as const,
          ]
        : [];
    });
  return {
    names: {
      ...names,
      ...Object.fromEntries(seen.map(([id, { name }]) => [id, name])),
    },
    ...(seen.length === 0
      ? {}
      : {
          hires: Object.fromEntries(seen.map(([id, { hire }]) => [id, hire])),
        }),
  };
}

// The days the planned hires on a team, as approved, joined it, a filled one standing in for its
// person the day they did, and the day one leading it started to, which every reader sees, since a
// planned hire's days are General; but the day it took over from a person, the day the person
// stopped leading, only a reader who sees Feature team dates.
function hireDaysOn(
  { team, members }: { team: Recorded; members: readonly string[] },
  live: Recorded | undefined,
  since: TeamDays | undefined,
  { everyone, seesDays }: Pick<TeamSight, "everyone" | "seesDays">,
  standingIn: readonly StandInOnTeam[],
): Pick<FeatureTeam, "hiresFrom" | "hireLeadFrom"> {
  const hires = members.flatMap((id): [string, string][] => {
    const day = hireDayOn(id, since?.members, standingIn);
    return isPlannedHire(everyone, id) && day !== undefined ? [[id, day]] : [];
  });
  const lead = typeof team.leadId === "string" ? team.leadId : undefined;
  const leadDay =
    lead !== undefined && lead === live?.leadId && isPlannedHire(everyone, lead)
      ? hireLeadDaySeen(since?.lead, seesDays)
      : undefined;
  return {
    ...(hires.length === 0 ? {} : { hiresFrom: Object.fromEntries(hires) }),
    ...(leadDay === undefined ? {} : { hireLeadFrom: leadDay }),
  };
}

// Every feature team on a day, today unless another is given, as the reader's drafts make it, with
// its draft beside, for those who see feature teams. Planned hires on a team are shown to all of
// them, by their placeholder names, as allocations name them. Members and a lead who have not
// started are left out for readers who do not see Personal details, and those who have left for
// everyone. Those who do not see people get teams as approved, with no drafts. Another day needs
// every class of data other dates need. On another day, only teams with members then, or with a
// draft, are listed.
export async function readFeatureTeams(
  database: Database,
  actor: Actor,
  on?: string,
): Promise<FeatureTeams> {
  requirePermission(actor, "feature-teams:view");
  const today = await readToday(database);
  if (on !== undefined && on !== today) {
    requireView(actor, "orgChartOtherDates");
  }
  const day = on ?? today;
  const employmentDay = peopleAsTodayOn(actor, day, today) ? today : day;
  const seesDrafts = actor.permissions.includes("people:view");
  return database.transaction(
    async (transaction) => {
      const live = await readLiveTeams(transaction, day, { employmentDay });
      const draftsNow = seesDrafts
        ? await teamDraftsTold(transaction, actor)
        : new Map<string, Draft>();
      const liveToday =
        day === today
          ? live
          : await readLiveTeams(transaction, today, {
              ids: [...draftsNow.keys()],
              known: live.memberships,
            });
      const makers = await draftMakers(
        transaction,
        recordType,
        [...draftsNow.keys()],
        seesTeamField(actor),
        actor,
      );
      const ids = [
        ...live.teams.keys(),
        ...[...draftsNow.keys()].filter((id) => !live.teams.has(id)),
      ];
      const versions = ids.map((id) => {
        const before = live.teams.get(id);
        const teamToday = liveToday.teams.get(id);
        const draft = draftsNow.get(id);
        const after = draftedOn(before, teamToday, draft);
        return { id, before, teamToday, draft, after, team: after ?? before };
      });
      const standIns = seesEmployment(actor)
        ? new Map<string, StandInOnTeam[]>()
        : await readStandInsOn(transaction, day, employmentDay);
      const everyone = await readMembers(
        transaction,
        [
          ...versions.flatMap(({ id, team, before, teamToday, draft }) => [
            ...(live.members.get(id) ?? []),
            ...peopleNamed(team),
            ...peopleNamed(before),
            ...peopleNamed(teamToday),
            ...peopleNamed(draft?.shared?.fields),
          ]),
          ...[...standIns.values()]
            .flat()
            .flatMap(({ hireId, filledBy }) => [hireId, filledBy]),
        ],
        employmentDay,
        actor.user.id,
      );
      const hireIds = [...everyone].flatMap(([id, { kind }]) =>
        kind === "planned-hire" ? [id] : [],
      );
      const hireNaming = {
        keys: await readKeyNumbers(transaction, "hire", hireIds),
        positionTier: await builtInTier(transaction, "positions"),
        day: employmentDay,
      };
      // Those who fill the hires, kept apart from those the teams name, and judged as they are.
      const fillers = teamSight(
        actor,
        await readMembers(
          transaction,
          [...everyone.values()].flatMap((member) =>
            member.kind === "planned-hire" && member.filledBy !== null
              ? [member.filledBy]
              : [],
          ),
          employmentDay,
          actor.user.id,
        ),
        { day, today },
      );
      const sight = teamSight(actor, everyone, { day, today });
      const { shown } = sight;
      // Disbanded months are worked out from the months allocations end.
      const disbanded = sight.seesPeople
        ? await readDisbandedMonths(transaction, live.memberships)
        : new Map<string, string>();
      const keys = await readKeyNumbers(transaction, "team");
      const teams = versions.flatMap(
        ({ id, before, teamToday, draft, after, team }): FeatureTeam[] => {
          // A draft changing a team that is not live, as when seed data is removed, makes none.
          if (team === undefined) return [];
          const onTeam = live.members.get(id) ?? [];
          const standingIn = standIns.get(id) ?? [];
          const members = membersSeen(onTeam, standingIn, sight);
          const names = namesSeen(sight, [
            ...members,
            ...onTeam,
            ...peopleNamed(team),
            ...peopleNamed(before),
            ...peopleNamed(draft?.shared?.fields),
          ]);
          const withDraft = draftAsSeen(
            sight,
            { before, teamToday, after, team },
            draft,
            makers.get(id),
          );
          // On a chosen day, a team is there while someone leads it or is on it, or a draft names it.
          const isEmpty = members.length === 0 && text(before?.leadId) === null;
          if (on !== undefined && isEmpty && !withDraft.draft) return [];
          return [
            {
              id,
              keyNumber: keyNumberOf(keys, id),
              name: String(team.name),
              leadId: shown(team.leadId) ? team.leadId : null,
              colour: knownColour(live.colours.get(id)),
              members,
              ...hiresNamed(names, everyone, hireNaming, fillers),
              ...hireDaysOn(
                { team, members },
                before,
                live.since.get(id),
                sight,
                standingIn,
              ),
              ...(disbanded.has(id)
                ? { disbandedFrom: disbanded.get(id) }
                : {}),
              ...withDraft,
            },
          ];
        },
      );
      teams.sort(byName);
      return { teams };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

// Every team's name, live or in a draft as the editor, when given, sees the drafts, with its team.
export async function readTeamNames(
  transaction: Reader,
  editor: string | undefined,
): Promise<[string, string][]> {
  const live = await transaction
    .select({ id: featureTeams.id, name: featureTeams.name })
    .from(featureTeams);
  return [
    ...live.map(({ id, name }): [string, string] => [id, name]),
    ...[...(await readTeamDrafts(transaction, undefined, editor))].map(
      ([id, draft]): [string, unknown] => [id, draft.fields.name],
    ),
  ].filter((named): named is [string, string] => typeof named[1] === "string");
}
