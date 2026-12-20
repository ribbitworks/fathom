// SPDX-License-Identifier: Apache-2.0

// What a reader sees of a feature team and its draft, by their role and the classes of data it
// sees, as pure functions of what the data access layer reads.

import {
  type ClassAccess,
  type DataClasses,
  decides,
  type FeatureTeam,
  type FeatureTeamDraft,
  hireCalled,
  type OrgChartPerson,
  recordsReads,
  seesClass,
  seesEmployment,
  seesField,
  seesView,
  type TeamHire,
  type Tier,
  unseenMark,
} from "@fathom/shared";
import { stableJson } from "./changes.ts";
import {
  type Draft,
  drafted,
  draftFields,
  listedDraft,
  touchedIn,
  type Recorded,
  takesBack,
  tidy,
  wantsNoDraft,
} from "./draft-records.ts";
import { type Maker } from "./draft-makers.ts";
import {
  draftStanding,
  fieldEditorsOf,
  sharedFieldsOf,
  sharedVersion,
} from "./draft-standing.ts";
import {
  daysIn,
  type Everyone,
  hasLeft,
  leadDatesOf,
  notYetStarted,
  type PlannedHire,
} from "./feature-team-rules.ts";
import { datesPerson } from "./feature-team-records.ts";
import { expectedShown } from "./hire-fields.ts";
import { text } from "./reporting.ts";

// The days people start and stop leading are in Feature team dates' class; the rest, and planned
// hires' days, which come from no one's Personal details, are General.
export const featureTeamTier =
  (classes: DataClasses) =>
  (field: string): Tier =>
    field === "leadFrom" ? classes.featureTeamDates : "general";

// Everyone who sees feature teams sees a team's General details, whether or not they see people.
export const seesTeamField = (access: ClassAccess) => (field: string) =>
  seesClass(access.permissions, featureTeamTier(access.dataClasses)(field));

// Whether a reader is told of a draft. One dating a person's change from another day is held only for
// those who see the days changes take effect from, so no one sees a later change drawn as if it were
// today's. Planned hires' days are General, so dating only them hides nothing.
export const isToldOf = (access: ClassAccess, draft: Draft): boolean =>
  seesField(access, "featureTeamDates") ||
  !datesPerson(listedDraft(draft).fields);

// What a reader is told of a submitted draft, on its own or beneath their own change: all of it, or,
// where it dates a later lead they are not told of, the rest, marked as told in part. Its reason goes
// with a later lead, since it may name them.
export function toldOf(
  access: ClassAccess,
  submitted: Draft,
): Draft | undefined {
  if (isToldOf(access, submitted)) return submitted;
  const fields = Object.fromEntries(
    Object.entries(submitted.fields).filter(
      ([field]) => field !== "leadId" && field !== "leadFrom",
    ),
  );
  const told = { ...submitted, fields, reason: null, toldInPart: true };
  return wantsNoDraft(told) ? undefined : told;
}

// A role that does not see future reorganizations is shown people as they are today on a future
// day, as the org chart draws them, so their employment is judged today.
export const peopleAsTodayOn = (
  access: ClassAccess,
  day: string,
  today: string,
): boolean => day > today && !seesView("orgChartFutureDates", access);

// A team without a lead who has left, or the day they start or stop leading. Only people leave, so
// planned hires' days are kept as they are.
export function withoutLeavers(team: Recorded, everyone: Everyone): Recorded {
  const gone = (id: unknown) =>
    typeof id === "string" && hasLeft(everyone.get(id));
  const leadDays = Object.entries(daysIn(team.leadFrom)).filter(
    ([id]) => !gone(id),
  );
  const rest = { ...team };
  delete rest.leadFrom;
  return {
    ...rest,
    ...(gone(team.leadId) ? { leadId: null } : {}),
    ...(leadDays.length === 0
      ? {}
      : { leadFrom: Object.fromEntries(leadDays) }),
  };
}

// Those a draft changes something about, from a team to the team as drafted: its lead, old and new,
// when it changes the lead.
export const peopleDraftChanges = (
  before: Recorded | undefined,
  after: Recorded | undefined,
): string[] =>
  before?.leadId === after?.leadId
    ? []
    : [text(before?.leadId), text(after?.leadId)].filter((one) => one !== null);

// Whether a draft changes anything about someone who has not started, from a team to the team as
// drafted.
export const draftHoldsNotStarted = (
  before: Recorded | undefined,
  after: Recorded | undefined,
  everyone: Everyone,
): boolean =>
  peopleDraftChanges(before, after).some((one) =>
    notYetStarted(everyone.get(one)),
  );

// Everyone a team and its draft name: its lead, and whoever a change of lead is dated under.
export const peopleNamed = (team: Recorded | undefined): string[] => [
  ...Object.keys(leadDatesOf(team)),
  ...[team?.leadId].flatMap((id) => (typeof id === "string" ? [id] : [])),
];

// Whether a reader sees someone on a team: never once they have left, and, before they have started,
// only with Personal details.
export const seenBy =
  (everyone: Everyone, seesPersonal: boolean) =>
  (memberId: unknown): memberId is string => {
    const member =
      typeof memberId === "string" ? everyone.get(memberId) : undefined;
    return (
      member !== undefined &&
      !hasLeft(member) &&
      (seesPersonal || !notYetStarted(member))
    );
  };

// Those on a team whom the reader sees, sorted. A planned hire whose fill moved its allocations to
// someone yet to start stays on the teams its months make, unfilled, for a reader who doesn't see
// people, so the fill doesn't show in the hire leaving them.
export function membersSeen(
  onTeam: readonly string[],
  standingIn: readonly { hireId: string; filledBy: string }[],
  {
    everyone,
    seesPeople,
    shown,
  }: Pick<TeamSight, "everyone" | "seesPeople" | "shown">,
): string[] {
  const standIns = seesPeople
    ? []
    : standingIn.flatMap(({ hireId, filledBy }) =>
        notYetStarted(everyone.get(filledBy)) && shown(hireId) ? [hireId] : [],
      );
  return [...new Set([...onTeam.filter(shown), ...standIns])].sort();
}

// The day a planned hire joined a team: its own, or, standing in for the person who filled it, the
// day the allocations its fill moved put it there.
export function hireDayOn(
  hireId: string,
  days: ReadonlyMap<string, string> | undefined,
  standingIn: readonly { hireId: string; from: string }[],
): string | undefined {
  return (
    days?.get(hireId) ?? standingIn.find((one) => one.hireId === hireId)?.from
  );
}

// A team on a day, with its draft's changes, judged against the team today, laid over it: a lead
// it changes is its lead. A draft adding the team makes it as drafted, and one removing it makes
// none.
export function draftedOn(
  onDay: Recorded | undefined,
  today: Recorded | undefined,
  draft: Draft | undefined,
): Recorded | undefined {
  const draftedToday = drafted(today, draft);
  if (draft === undefined || draft.action !== "changed") return draftedToday;
  if (draftedToday === undefined) return undefined;
  const leadChanged = text(draftedToday.leadId) !== text(today?.leadId);
  return tidy({
    ...draftedToday,
    leadId: leadChanged ? text(draftedToday.leadId) : text(onDay?.leadId),
  });
}

// Whether a reader's discard of their private change over a team's draft takes that whole draft,
// each maker's part going back to them, though only others made it. A role not told of later days
// can't leave the draft as it sees it, so takes it all and no submitted work is lost; but a change
// only setting the draft back, as such a role is shown it, is all it may discard.
export const discardsWholeTeam = (
  seesDays: boolean,
  draft: Draft | undefined,
): boolean => !seesDays && draft !== undefined && !takesBack(draft);

// What a reader sees of feature teams on a day: whom of the people read, which of a team's fields,
// and whether the days changes take effect from.
export interface TeamSight {
  everyone: Everyone;
  seesPeople: boolean;
  seesDays: boolean;
  seesTier: (tier: Tier) => boolean;
  seen: (field: string) => boolean;
  shown: (personId: unknown) => personId is string;
  // Whether the reader's role approves feature teams' drafts, so is told of one it can't approve.
  approves: boolean;
}

export function teamSight(
  access: ClassAccess,
  everyone: Everyone,
  { day, today }: { day: string; today: string },
): TeamSight {
  const seesPeople = seesEmployment(access);
  return {
    everyone,
    seesPeople,
    seesDays: seesField(access, "featureTeamDates"),
    seesTier: (tier) => seesClass(access.permissions, tier),
    seen: seesTeamField(access),
    shown: seenBy(everyone, seesPeople && !peopleAsTodayOn(access, day, today)),
    approves: decides(access.permissions, { kind: "feature-team" }),
  };
}

// The names of those given, on a team or named by it, whom the reader sees.
export function namesSeen(
  { everyone, shown }: TeamSight,
  ids: readonly string[],
): Record<string, string> {
  const named = new Set(ids);
  return Object.fromEntries(
    [...everyone]
      .filter(([personId]) => named.has(personId) && shown(personId))
      .map(([personId, { preferredName }]) => [personId, preferredName]),
  );
}

// A team as live today, on the day read, and as its draft makes it then.
export interface TeamVersions {
  before: Recorded | undefined;
  teamToday: Recorded | undefined;
  after: Recorded | undefined;
  team: Recorded;
}

// Whether a reader sees all of a team's draft, as deciding it needs: each field it changes, and,
// unless they see people, no one it names who has not started, judged by the team today.
export const seesWholeDraft = (
  {
    seen,
    seesPeople,
    everyone,
  }: Pick<TeamSight, "seen" | "seesPeople" | "everyone">,
  teamToday: Recorded | undefined,
  draft: Draft,
  before: Recorded | undefined = teamToday,
): boolean =>
  draftFields(before, draft).every(seen) &&
  (seesPeople ||
    !draftHoldsNotStarted(teamToday, drafted(teamToday, draft), everyone));

// A team's draft as the reader sees it, or none when it changes nothing they may see. Readers who do
// not see the days changes take effect from are not told them. A draft holding someone who has not
// started is judged as it was made, against the team today.
export function draftAsSeen(
  { everyone, seesPeople, seesDays, seen, shown, approves }: TeamSight,
  { before, teamToday, after, team }: TeamVersions,
  draft: Draft | undefined,
  maker: Maker | undefined,
): { draft?: FeatureTeamDraft } {
  if (draft === undefined) return {};
  // Whom of a team's lead the reader sees.
  const seenIn = (version: Recorded | undefined) =>
    [version?.leadId].filter(shown);
  // A change taking back the published draft is judged by what that draft makes the team.
  const listedAfter = takesBack(draft)
    ? draftedOn(before, teamToday, draft.shared)
    : after;
  // Each draft is judged by the team it makes, as a private lead says nothing of the submitted one.
  const changesWhoIsSeen = (field: string, judged: readonly Draft[]) =>
    field !== "leadId" ||
    judged.some(
      (one) =>
        stableJson(seenIn(before)) !==
        stableJson(
          seenIn(
            one === draft ? listedAfter : draftedOn(before, teamToday, one),
          ),
        ),
    );
  const shownDays = (held: unknown) =>
    Object.entries(daysIn(held)).filter(([personId]) => shown(personId));
  const leadDay = seesDays ? shownDays(team.leadFrom)[0]?.[1] : undefined;
  const hireLeadDay = shownDays(team.hireLeadFrom)[0]?.[1];
  const changedIn = (judged: readonly Draft[]) =>
    touchedIn(before, judged.map(listedDraft)).filter(
      (field) =>
        seen(field) &&
        changesWhoIsSeen(field, judged) &&
        (field !== "leadFrom" || leadDay !== undefined) &&
        (field !== "hireLeadFrom" || hireLeadDay !== undefined),
    );
  const changed = changedIn([draft]);
  // Nothing left to show those who see start and end dates means only a lead who has left remains in
  // the draft, so it stays listed for them to clear. For others it may hide someone who has not
  // started.
  if (
    changed.length === 0 &&
    !seesPeople &&
    sharedFieldsOf(draft, changedIn).length === 0
  )
    return {};
  const valuesOf = (sent: readonly string[]) => (version: Recorded) => ({
    ...(sent.includes("name") ? { name: String(version.name) } : {}),
    ...(sent.includes("leadId")
      ? { leadId: shown(version.leadId) ? version.leadId : null }
      : {}),
  });
  const sight = { seen, seesPeople, everyone };
  // A rejected draft's reason covers all of it, so is shown only to those who see all of it.
  const reasonShown = (rejected: Draft) =>
    seesWholeDraft(sight, teamToday, rejected, before);
  // The draft decided is the one submitted, judged as deciding it judges it, by the team today.
  const decided = draft.unpublished === true ? draft.shared : draft;
  return {
    draft: {
      action: draft.action,
      changed: takesBack(draft) ? [] : changed,
      live: before === undefined ? {} : valuesOf(changed)(before),
      ...sharedVersion(draft, {
        before,
        fieldsIn: changedIn,
        valuesOf,
        maker,
        reasonShown,
        discardsWhole: discardsWholeTeam(seesDays, draft),
      }),
      ...(leadDay === undefined ? {} : { leadDay }),
      ...(hireLeadDay === undefined ? {} : { hireLeadDay }),
      ...unseenMark(
        decided === undefined ||
          (decided.toldInPart !== true &&
            seesWholeDraft(sight, teamToday, decided))
          ? "all"
          : "part",
        approves,
      ),
      ...draftStanding(draft, maker, { reasonShown }),
      changedBy: fieldEditorsOf(maker, changed),
    },
  };
}

// A team's lead record: whom it names, a person or a planned hire, or null for no lead, and that
// lead again when a person.
export interface LeadRecord {
  leadId: string | null;
  personId: string | null;
  fromDate: string;
}

// When the lead in force took over: the day its run of records naming it began, so a repeated
// record keeps the first day, and whether it took over from a person.
export interface LeadRun {
  from: string;
  afterPerson: boolean;
}

// The lead's run, from a team's lead records, earliest first, ending with the one in force.
export function leadRunOf(
  records: readonly LeadRecord[],
  inForce: LeadRecord,
): LeadRun {
  let first = inForce;
  let previous: LeadRecord | undefined;
  for (const record of records.slice(0, records.indexOf(inForce)).reverse()) {
    if (record.leadId !== inForce.leadId) {
      previous = record;
      break;
    }
    first = record;
  }
  return {
    from: first.fromDate,
    afterPerson: (previous?.personId ?? null) !== null,
  };
}

// The day a planned hire leading a team started to, as a reader sees it: General, as a planned
// hire's days are, unless it took over from a person, when it is also the day the person stopped
// leading, a Feature team date.
export const hireLeadDaySeen = (
  run: LeadRun | undefined,
  seesDays: boolean,
): string | undefined =>
  run !== undefined && (seesDays || !run.afterPerson) ? run.from : undefined;

// Who sees those who fill planned hires, judged as anyone on a team is.
export type FillerSight = Pick<
  TeamSight,
  "everyone" | "seesPeople" | "seesTier" | "shown"
>;

// A planned hire as a team's details name it, as People does: by its name, or by its position and
// ID, the position only for a reader who sees the Positions list's class. Who fills it, someone not
// yet started while the hire is on a team, reveals a reporting line to come, so is named only to a
// reader who sees Personal details, with the day they start; to anyone else the hire shows as not
// yet filled, as its placeholder does.
export function hireOnTeamSeen(
  hire: PlannedHire,
  {
    keyNumber,
    positionTier,
    day,
  }: { keyNumber: number; positionTier: Tier; day: string },
  { everyone, seesPeople, seesTier, shown }: FillerSight,
): { name: string; hire: TeamHire } {
  const fillerId =
    seesPeople && hire.filledBy !== null && shown(hire.filledBy)
      ? hire.filledBy
      : undefined;
  const filler = fillerId === undefined ? undefined : everyone.get(fillerId);
  const starts = filler?.kind === "person" ? text(filler.startDate) : null;
  return {
    name: hireCalled(
      hire.name,
      hire.shownId,
      seesTier(positionTier) ? hire.position : undefined,
    ),
    hire: {
      keyNumber,
      ...(hire.name === null ? { shownId: hire.shownId } : {}),
      ...expectedShown(hire, day, fillerId !== undefined),
      ...(fillerId === undefined || filler === undefined
        ? {}
        : {
            filledBy: {
              id: fillerId,
              name: filler.preferredName,
              ...(starts === null ? {} : { starts }),
            },
          }),
    },
  };
}

// Whether a reader is shown hires filled by people yet to start, which tells them something of
// their start dates, while start dates are above General: a view of Personal details the access
// history records, whichever page shows them.
export const showsFillsAbovePersonal = (
  access: ClassAccess,
  fills: readonly (TeamHire | OrgChartPerson)[],
): boolean => recordsReads(access.dataClasses.startDate) && fills.length > 0;

// Whether a reader is told who fills a hire on a team, a view of Personal details as any fill shown
// is.
export const namesFillerAbovePersonal = (
  access: ClassAccess,
  teams: readonly FeatureTeam[],
): boolean =>
  showsFillsAbovePersonal(
    access,
    teams.flatMap(({ hires }) =>
      Object.values(hires ?? {}).filter(
        ({ filledBy }) => filledBy !== undefined,
      ),
    ),
  );

// The views reading these feature teams, today or on another day, records. Seeing the days people
// start or stop leading is recorded while their class is above General: the one a draft gives, and
// those a reader who sees them can tell from teams on a chosen day. The month a team disbands is
// recorded as an end date.
export const teamViewsOf = (
  access: ClassAccess,
  teams: readonly FeatureTeam[],
  on?: string,
) => ({
  personal:
    (recordsReads(access.dataClasses.featureTeamDates) &&
      (on === undefined
        ? teams.some(({ draft }) => draft?.leadDay !== undefined)
        : seesField(access, "featureTeamDates"))) ||
    (recordsReads(access.dataClasses.endDate) &&
      teams.some(({ disbandedFrom }) => disbandedFrom !== undefined)) ||
    namesFillerAbovePersonal(access, teams),
  hiringPlan: false,
  reorganizations: false,
});
