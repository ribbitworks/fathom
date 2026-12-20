// SPDX-License-Identifier: Apache-2.0

// The rules for drafting a change to a feature team, and the refusals of its lead, name and the
// lead's day, as pure functions of what the data access layer reads.

import {
  type ClassAccess,
  type FeatureTeamChange,
  monthInWords,
  monthOf,
  seesEmployment,
  seesHiringPlan,
} from "@fathom/shared";
import { type Recorded, tidy, same } from "./draft-records.ts";
import { daysIn } from "./feature-team-records.ts";
import { currentOn, notStarted } from "./people-reads.ts";
import { text } from "./reporting.ts";

export { daysIn } from "./feature-team-records.ts";

const chooseFromPeople = "Choose the lead from People.";

export type Person = Recorded & {
  kind: "person";
  preferredName: string;
  started: boolean;
  left: boolean;
};

// A planned hire on feature teams, or leading one, from the first day of its own month, filled or
// not, since its person's start month would tell a reader not shown the fill of it. It has no start
// or end date, so it is never hidden as not started or left. Its name, ID and position's label name
// it as People does.
export interface PlannedHire {
  kind: "planned-hire";
  preferredName: string;
  name: string | null;
  shownId: string;
  position: string;
  firstDay: string;
  targetDate: string | null;
  fillerStart: string | null;
  filledBy: string | null;
  removing: boolean;
}

export type Member = Person | PlannedHire;

// Everyone a team names, by identifier: people and planned hires, whose identifiers never collide.
export type Everyone = ReadonlyMap<string, Member>;

export const isPlannedHire = (everyone: Everyone, id: string): boolean =>
  everyone.get(id)?.kind === "planned-hire";

// Whether a member is a person whose end date has passed.
export const hasLeft = (member: Member | undefined): boolean =>
  member?.kind === "person" && member.left;

// Whether a member is a person whose start date is still to come.
export const notYetStarted = (member: Member | undefined): boolean =>
  member?.kind === "person" && !member.started;

// The day a team's draft changes its lead, held under the lead, a person's or a planned hire's.
export const leadDatesOf = (
  team: Recorded | undefined,
): Record<string, string> => ({
  ...daysIn(team?.leadFrom),
  ...daysIn(team?.hireLeadFrom),
});

// Whether the day a change of lead gives is planned hires' alone, so General: the live and the new
// lead are each a planned hire or none, and one of them is a hire. A change of lead to or from a
// person keeps its day with people's, in Feature team dates, so no day it gives says when a person
// starts or stops leading.
export function datesOnlyHires(
  leads: readonly (string | null)[],
  isHire: (id: string) => boolean,
): boolean {
  const dated = leads.filter((lead): lead is string => lead !== null);
  return dated.length > 0 && dated.every(isHire);
}

// The field holding the day a change of lead gives: planned hires' own when it dates only them, or
// people's.
export function leadDayFields(
  leadDay: [string, string] | undefined,
  onlyHires: boolean,
): Recorded {
  return leadDay === undefined
    ? {}
    : {
        [onlyHires ? "hireLeadFrom" : "leadFrom"]: Object.fromEntries([
          leadDay,
        ]),
      };
}

// A filled planned hire made a team's lead, with the person who fills it.
export interface FilledLead {
  fillerId: string;
  teamId: string;
}

// The filled planned hires the lead records given name, each with the first team it is made lead of.
export function filledLeads(
  records: readonly {
    teamId: string;
    leadPlannedHireId?: string | null | undefined;
  }[],
  everyone: Everyone,
): Map<string, FilledLead> {
  const filled = new Map<string, FilledLead>();
  for (const { teamId, leadPlannedHireId: id } of records) {
    const member = typeof id === "string" ? everyone.get(id) : undefined;
    if (
      member?.kind === "planned-hire" &&
      member.filledBy !== null &&
      !filled.has(String(id))
    ) {
      filled.set(String(id), { fillerId: member.filledBy, teamId });
    }
  }
  return filled;
}

// Whether a fill has its person lead a team after their end date.
export const leadsAfterEnd = (
  leads: readonly { leadId: string | null; fromDate: string }[],
  endDate: string | null,
): boolean =>
  endDate !== null &&
  leads.some(({ leadId, fromDate }) => leadId !== null && fromDate > endDate);

// A team's draft, as far as who it makes lead and from when.
export interface TeamDrafted {
  teamId: string;
  fields: Recorded;
}

// The team drafts a fill of the hire waits on: each draft, published or not, that makes the
// hire its lead, or is of a team the hire leads today or later, since approving it would change
// what the fill carries, or act on a place the person then holds.
export function teamDraftsBlockingFill(
  drafts: readonly TeamDrafted[],
  hireTeams: readonly string[],
  hireId: string,
): TeamDrafted[] {
  return drafts.filter(
    ({ teamId, fields }) =>
      hireTeams.includes(teamId) || fields.leadId === hireId,
  );
}

// Whether someone's end date has passed by a day.
export const leftBy = (person: Recorded, day: string): boolean =>
  !notStarted(person, day) && !currentOn(person, day);

// Whether another team has a name, ignoring letter case.
export function nameIsTaken(
  names: readonly [string, string][],
  name: string,
  except: string,
): boolean {
  const lowered = name.trim().toLowerCase();
  return names.some(
    ([id, other]) => id !== except && other.trim().toLowerCase() === lowered,
  );
}

// Why a planned hire can't lead a team: it is filled, so its person takes its place, or a draft
// removes it; undefined when it can. A reader not shown the fill may choose a filled hire, since a
// refusal would tell of the fill. A reader who doesn't see the hiring plan isn't shown its drafts, so
// is told only that it can't.
export function plannedHireRefusal(
  hire: PlannedHire,
  sees: { fill: boolean; drafts: boolean },
): string | undefined {
  if (hire.filledBy !== null && sees.fill) {
    return "This planned hire has been filled. Choose the person who filled it.";
  }
  if (!hire.removing) return undefined;
  const cantLead = "This planned hire can't lead a team.";
  return sees.drafts
    ? "This planned hire is drafted to be removed, so it can't lead a team."
    : cantLead;
}

// What is wrong with a team's new lead: not a live person or planned hire, or one who has left, or
// whom the actor may not see, as People hides them, or a planned hire that can't lead; undefined
// when nothing is. A lead need not be allocated to the team's work.
export function leadRefusal(
  access: ClassAccess,
  leadId: string,
  everyone: Everyone,
): string | undefined {
  const seesPeople = seesEmployment(access);
  const lead = everyone.get(leadId);
  // Someone hidden from the actor is not there for them, as People hides them.
  if (
    lead === undefined ||
    (!seesPeople && (notYetStarted(lead) || hasLeft(lead)))
  ) {
    return chooseFromPeople;
  }
  if (hasLeft(lead)) return "Someone who has left can't lead a team.";
  return lead.kind === "planned-hire"
    ? plannedHireRefusal(lead, {
        fill: seesPeople,
        drafts: seesHiringPlan(access),
      })
    : undefined;
}

// A person or planned hire becoming a team's lead from a day.
export interface LeadDay {
  teamId: string;
  memberId: string;
  from: string;
}

export type DayRefusal = (day: LeadDay) => string;

export interface DayRefusals {
  beforeStart: DayRefusal;
  afterEnd: DayRefusal;
  // Given the month the planned hire is expected, which is General.
  beforeExpected: (day: LeadDay, month: string) => string;
}

// Only those who see the exact days choose another day, so they are told them.
export const draftingRefusals: DayRefusals = {
  beforeStart: () => "Someone can't lead a team before their start date.",
  afterEnd: () => "Someone can't lead a team after their end date.",
  beforeExpected: (_, month) =>
    `This planned hire is expected in ${month}. Choose a day from then on.`,
};

// Why a day falls outside someone's employment, or before the month a planned hire is expected, or
// undefined when it does not.
export function employmentDayRefusal(
  day: LeadDay,
  everyone: Everyone,
  refusals: DayRefusals,
): string | undefined {
  const member = everyone.get(day.memberId);
  if (member?.kind === "planned-hire") {
    return day.from < member.firstDay
      ? refusals.beforeExpected(day, monthInWords(monthOf(member.firstDay)))
      : undefined;
  }
  const person = { ...member };
  if (notStarted(person, day.from)) return refusals.beforeStart(day);
  if (leftBy(person, day.from)) return refusals.afterEnd(day);
  return undefined;
}

// The days a new lead is checked against their employment from: the day the change gives, or today
// for a planned hire, whose expected month is General. A person given no day isn't checked: one
// who has left is refused by leadRefusal, and one yet to start may be drafted to lead, as Personal
// data that only readers who see people are told of.
export function leadDaysChecked(
  teamId: string,
  { leadId, day }: { leadId: string | null; day: string | undefined },
  everyone: Everyone,
  today: string,
): LeadDay[] {
  return leadId !== null &&
    (day !== undefined || isPlannedHire(everyone, leadId))
    ? [{ teamId, memberId: leadId, from: day ?? today }]
    : [];
}

// Why a team's lead can't change from a day, which must be after the team's latest change of lead.
export function leadDayRefusal(
  from: string,
  leadDates: readonly string[],
): string | undefined {
  const last = [...leadDates].sort().at(-1);
  return last !== undefined && from <= last
    ? `This team's lead last changed on ${last}. Choose a later date.`
    : undefined;
}

// A team's draft once a change is made to it.
export interface NextTeamDraft {
  after: Recorded;
  // Whether the day the change gives is planned hires' alone, as datesOnlyHires sets out.
  datesOnlyHires: boolean;
}

// A team's draft with a change made, from the day given, or from today when none is: the team as it
// is live, before, and as its draft makes it now.
export function nextTeamDraft(
  { before, team }: { before: Recorded | undefined; team: Recorded },
  change: FeatureTeamChange,
  {
    from,
    isHire = () => false,
  }: {
    from: string | undefined;
    isHire?: (id: string) => boolean;
  },
): NextTeamDraft {
  const leadId =
    change.leadId !== undefined ? change.leadId : text(team.leadId);
  const wasLead = text(before?.leadId);
  const setsLead = change.leadId !== undefined;
  const onlyHires = datesOnlyHires(
    setsLead && leadId !== wasLead ? [wasLead, leadId] : [],
    isHire,
  );
  // A change of lead keeps its own day, set only by the edit that changes the lead, and held under
  // the new lead, or the old one when none replaces them.
  const [keptLeadDay] = Object.values(leadDatesOf(team));
  const leadDay = setsLead ? from : keptLeadDay;
  const leadByHires = setsLead
    ? onlyHires
    : Object.keys(daysIn(team.hireLeadFrom)).length > 0;
  const rest = { ...team };
  delete rest.leadFrom;
  delete rest.hireLeadFrom;
  return {
    after: tidy({
      ...rest,
      name: change.name ?? team.name,
      leadId,
      ...(leadId === wasLead || leadDay === undefined
        ? {}
        : leadDayFields([String(leadId ?? wasLead), leadDay], leadByHires)),
    }),
    datesOnlyHires: onlyHires,
  };
}

// The lead a change to a team changes to, from the team as it is live and before the change, with
// the day, or undefined when it keeps the lead.
export function leadChanged(
  live: Recorded | undefined,
  team: Recorded | undefined,
  after: Recorded,
): { id: string | null; day?: string } | undefined {
  const leadId = text(after.leadId);
  const [day] = Object.values(leadDatesOf(after));
  // A lead the team has live is no change; one the draft already had is a change only where this one
  // gives it another day.
  const leadKept =
    leadId === text(live?.leadId) ||
    (leadId === text(team?.leadId) &&
      same(leadDatesOf(after), leadDatesOf(team)));
  return leadKept
    ? undefined
    : { id: leadId, ...(day === undefined ? {} : { day }) };
}
