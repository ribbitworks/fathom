// SPDX-License-Identifier: Apache-2.0

// A person's timeline: each day something about them changed, or will, as the reader's role may see
// it. Part of the data access layer.

import { mayHaveDraft } from "./drafts.ts";
import { lineSeen, plansLine } from "./planned-lines.ts";
import {
  draftedLineDays,
  draftedSources,
  draftOf,
  withDraftMarks,
} from "./timeline-drafts.ts";
import {
  ledTeamMembers,
  reportsOf,
  type TeamChange,
} from "./manager-timeline.ts";
import {
  byName,
  dayIn,
  seesField,
  seesHiringPlan,
  type Timeline,
  type TimelineChange,
  type TimelineDay,
  type TimelineField,
  type TimelineRecord,
  type TimelineValue,
  timelineFieldSchema,
  inForceOn,
} from "@fathom/shared";
import {
  changes,
  changeSets,
  type Database,
  featureTeamLeads,
  featureTeamMemberships,
  datedValues,
  featureTeams,
  listItems,
  people,
  plannedHires,
  reportingLines,
} from "@fathom/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { type Actor, seesSensitivity } from "../access.ts";
import { NotFoundError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import { readKeyNumbers } from "./record-keys.ts";
import { readTimeZone } from "./settings.ts";
import { readBuiltInTiers } from "./values.ts";

// What a person's timeline is made from, each part but the fills earliest first.
export interface TimelineSources {
  start: string | null;
  end: string | null;
  fills: readonly { day: string; hire: TimelineRecord }[];
  // Each reporting line, with how many others were given the same manager from the same day.
  lines: readonly {
    fromDate: string;
    manager: TimelineRecord | null;
    others: number;
  }[];
  memberships: readonly {
    fromDate: string;
    team: TimelineRecord;
    member: boolean;
  }[];
  leads: readonly { fromDate: string; team: TimelineRecord; leads: boolean }[];
  // A person's positions and manager marks, with which of them the reader sees.
  positions: DatedSource<TimelineRecord>;
  managerMarks: DatedSource<boolean>;
  // For a manager, the reports who joined and left their team, and the members of feature teams they
  // led then.
  reports?: readonly TeamChange[];
  members?: readonly TeamChange[];
}

// Changes of the same part on the same day, to the same team, as one: the first by name, with how
// many others; on a day, those added before those removed, then by team.
export function grouped(
  field: "reports" | "members",
  changes: readonly TeamChange[],
): { day: string; change: TimelineChange }[] {
  const groups = new Map<string, TeamChange[]>();
  for (const change of changes) {
    const key = [change.day, change.part, change.team?.id ?? ""].join(" ");
    groups.set(key, [...(groups.get(key) ?? []), change]);
  }
  // On a day, those added before those removed, then by team.
  const order = (change: TeamChange) =>
    [
      change.day,
      change.part === "added" ? "0" : "1",
      change.team?.name ?? "",
    ].join(" ");
  return [...groups.values()]
    .toSorted((a, b) =>
      order(a[0] as TeamChange).localeCompare(order(b[0] as TeamChange)),
    )
    .map((group) => {
      const [first] = group.toSorted((a, b) => byName(a.person, b.person)) as [
        TeamChange,
      ];
      return {
        day: first.day,
        change: {
          field,
          value: first.person,
          part: first.part,
          ...(group.length > 1 ? { others: group.length - 1 } : {}),
          ...(first.team === undefined ? {} : { team: first.team }),
        },
      };
    });
}

// A dated detail's values, the first, which has no day, earliest, with the day the timeline is read
// on and the kinds of value the reader sees: the one in force that day, those before it, and those
// to come.
export interface DatedSource<Value> {
  values: readonly { fromDate: string | null; value: Value }[];
  today: string;
  sees: { current: boolean; past: boolean; planned: boolean };
}

export const noDatedValues = {
  values: [],
  today: "",
  sees: { current: false, past: false, planned: false },
} as const satisfies DatedSource<never>;

const sameValue = (one: TimelineValue, other: TimelineValue) =>
  typeof one === "object" && one !== null && typeof other === "object"
    ? one.id === other?.id
    : one === other;

// The changes of a dated detail the reader sees, each from the day it takes effect, with what it
// changed from; a value kept as it was is no change. The Start day shows the value in force then,
// where asked for, and only later values are changes. A change from a value before today's needs
// sight of past values, so today's value says what it changed from only to those who see them.
export function datedChanges<Value extends TimelineValue>(
  field: TimelineField,
  { values, today, sees }: DatedSource<Value>,
  start: string | null,
  { showsFirst }: { showsFirst: boolean },
): { day: string; change: TimelineChange }[] {
  const current = inForceOn(values, today);
  const first =
    start === null ? values[0] : (inForceOn(values, start) ?? values[0]);
  const seen = (place: number, saysWas: boolean) => {
    const at = values.indexOf(current as (typeof values)[number]);
    if (place < at) return sees.past;
    if (place > at) return sees.planned;
    return sees.current && (!saysWas || sees.past);
  };
  const from = first === undefined ? values.length : values.indexOf(first);
  return values.flatMap(({ fromDate, value }, place) => {
    if (place < from) return [];
    if (place === from) {
      return showsFirst && start !== null && seen(place, false)
        ? [{ day: start, change: { field, value } }]
        : [];
    }
    const before = values[place - 1] as (typeof values)[number];
    return fromDate === null ||
      sameValue(value, before.value) ||
      !seen(place, true)
      ? []
      : [{ day: fromDate, change: { field, value, was: before.value } }];
  });
}

const fieldOrder = new Map<TimelineField, number>(
  timelineFieldSchema.options.map((field, place) => [field, place]),
);

// Two changes of a day in the order a day lists them.
export const byFieldOrder = (
  first: TimelineChange,
  second: TimelineChange,
): number =>
  Number(fieldOrder.get(first.field)) - Number(fieldOrder.get(second.field));

// The days of a person's timeline, earliest first, each with its changes in the order a day lists
// them. On the day someone leaves, the feature teams and leads that end with them aren't listed
// again: End says it.
export function timelineDays({
  start,
  end,
  fills,
  lines,
  memberships,
  leads,
  positions,
  managerMarks,
  reports = [],
  members = [],
}: TimelineSources): TimelineDay[] {
  const byDay = new Map<string, TimelineChange[]>();
  const add = (day: string, change: TimelineChange) => {
    byDay.set(day, [...(byDay.get(day) ?? []), change]);
  };
  const leaving = (day: string, part: "added" | "removed") =>
    part === "removed" && end !== null && day >= end;
  for (const { day, hire } of fills) add(day, { field: "filled", value: hire });
  if (start !== null) add(start, { field: "start" });
  for (const { day, change } of [
    ...datedChanges("position", positions, start, { showsFirst: true }),
    ...datedChanges("hasReports", managerMarks, start, { showsFirst: false }),
    ...grouped("reports", reports),
    ...grouped("members", members),
  ]) {
    add(day, change);
  }
  lines.forEach(({ fromDate, manager, others }, place) => {
    const before = lines[place - 1];
    add(fromDate, {
      field: "manager",
      value: manager,
      ...(before === undefined ? {} : { was: before.manager }),
      ...(before === undefined || others === 0 ? {} : { others }),
    });
  });
  for (const { fromDate, team, member } of memberships) {
    const part = member ? "added" : "removed";
    if (!leaving(fromDate, part)) {
      add(fromDate, { field: "featureTeams", value: team, part });
    }
  }
  for (const { fromDate, team, leads: leading } of leads) {
    const part = leading ? "added" : "removed";
    if (!leaving(fromDate, part)) {
      add(fromDate, { field: "leads", value: team, part });
    }
  }
  if (end !== null) add(end, { field: "end" });
  return [...byDay.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([day, held]) => ({
      day,
      changes: held.toSorted(byFieldOrder),
    }));
}

// The days someone began and stopped leading a team: they lead from a lead record naming them while
// they are a member, as a team's lead is read on any day, until the team's next record or the end
// of their membership.
export function leadingDays(
  personId: string,
  records: readonly { leadId: string | null; fromDate: string }[],
  memberships: readonly { member: boolean; fromDate: string }[],
): { fromDate: string; leads: boolean }[] {
  const earliestFirst = <Row extends { fromDate: string }>(
    rows: readonly Row[],
  ) =>
    rows.toSorted((first, second) =>
      first.fromDate.localeCompare(second.fromDate),
    );
  const teamLeads = earliestFirst(records);
  const teamMemberships = earliestFirst(memberships);
  const days = [
    ...new Set(
      [...teamLeads, ...teamMemberships].map(({ fromDate }) => fromDate),
    ),
  ].sort();
  const leadsOn = (day: string) =>
    inForceOn(teamLeads, day)?.leadId === personId &&
    inForceOn(teamMemberships, day)?.member === true;
  return days.flatMap((day, place) => {
    const before = days[place - 1];
    const leads = leadsOn(day);
    const led = before !== undefined && leadsOn(before);
    return leads === led ? [] : [{ fromDate: day, leads }];
  });
}

// The reporting lines a reader sees: those in force until today with Past managers' class, those
// from a later day with Future reorganizations'.
export function seenLines<Line extends { fromDate: string }>(
  lines: readonly Line[],
  { today, start }: { today: string; start: string | null },
  sees: { past: boolean; later: boolean },
): Line[] {
  return lines.filter(({ fromDate }) =>
    lineSeen(fromDate, { today, start }, sees),
  );
}

// A person's reporting lines, each with how many others were given the same manager that day,
// leaving out those starting with them, as the reader sees them. A line's change from the one before
// it is worked out from every line, so a later line seen alone still says what it changes from.
async function linesOf(
  reader: Transaction,
  actor: Actor,
  personId: string,
  { today, start }: { today: string; start: string | null },
): Promise<{
  all: TimelineSources["lines"];
  seen: ReadonlySet<string>;
  sees: { past: boolean; later: boolean };
}> {
  const manager = alias(people, "manager");
  const all = await reader
    .select({
      fromDate: reportingLines.fromDate,
      managerId: reportingLines.managerId,
      managerName: manager.preferredName,
    })
    .from(reportingLines)
    .leftJoin(manager, eq(manager.id, reportingLines.managerId))
    .where(eq(reportingLines.personId, personId))
    .orderBy(reportingLines.fromDate);
  const shared = await reader.execute<{
    from_date: string;
    manager_id: string | null;
    others: number;
  }>(sql`
    SELECT line.from_date::text AS from_date, line.manager_id, count(*)::int AS others
    FROM fathom.reporting_lines AS line
    WHERE line.person_id <> ${personId}
      AND (line.from_date, line.manager_id) IN (
        SELECT mine.from_date, mine.manager_id FROM fathom.reporting_lines AS mine
        WHERE mine.person_id = ${personId}
      )
      AND EXISTS (
        SELECT 1 FROM fathom.reporting_lines AS earlier
        WHERE earlier.person_id = line.person_id AND earlier.from_date < line.from_date
      )
    GROUP BY line.from_date, line.manager_id
  `);
  const othersOn = (fromDate: string, managerId: string | null) =>
    shared.rows.find(
      (row) => row.from_date === fromDate && row.manager_id === managerId,
    )?.others ?? 0;
  const sees = {
    past: seesField(actor, "managerHistory"),
    later: seesField(actor, "futureReorganizations"),
  };
  const seen = seenLines(all, { today, start }, sees);
  return {
    all: all.map(({ fromDate, managerId, managerName }) => ({
      fromDate,
      // A line's manager is always someone People holds.
      manager:
        managerId === null
          ? null
          : { id: managerId, name: String(managerName) },
      others: othersOn(fromDate, managerId),
    })),
    seen: new Set(seen.map(({ fromDate }) => fromDate)),
    sees,
  };
}

// A person's positions and manager marks, earliest first, with which kinds the reader sees: a
// position with its list's class too, and a value before today's with past values' class, one to
// come with planned values'.
async function valuesOf(
  reader: Transaction,
  actor: Actor,
  personId: string,
  today: string,
): Promise<Pick<TimelineSources, "positions" | "managerMarks">> {
  const rows = await reader
    .select({
      builtIn: datedValues.builtIn,
      fromDate: datedValues.fromDate,
      flag: datedValues.flag,
      choiceId: datedValues.choiceId,
      label: listItems.label,
    })
    .from(datedValues)
    .leftJoin(listItems, eq(listItems.id, datedValues.choiceId))
    .where(eq(datedValues.personId, personId))
    .orderBy(sql`${datedValues.fromDate} ASC NULLS FIRST`);
  const { positionTier } = await readBuiltInTiers(reader);
  const positionSeen = seesSensitivity(actor, positionTier);
  const sees = {
    current: true,
    past: seesField(actor, "pastValues"),
    planned: seesField(actor, "plannedValues"),
  };
  return {
    positions: {
      values: rows.flatMap(({ builtIn, fromDate, choiceId, label }) =>
        builtIn === "positionId"
          ? [{ fromDate, value: { id: String(choiceId), name: String(label) } }]
          : [],
      ),
      today,
      sees: {
        current: positionSeen,
        past: positionSeen && sees.past,
        planned: positionSeen && sees.planned,
      },
    },
    managerMarks: {
      values: rows.flatMap(({ builtIn, fromDate, flag }) =>
        builtIn === "isManager" ? [{ fromDate, value: flag === true }] : [],
      ),
      today,
      sees,
    },
  };
}

// The feature teams a person joined and left, and led, for a role that sees feature teams and their
// dates.
async function teamsOf(
  reader: Transaction,
  actor: Actor,
  personId: string,
): Promise<Pick<TimelineSources, "memberships" | "leads">> {
  if (
    !actor.permissions.includes("feature-teams:view") ||
    !seesField(actor, "featureTeamDates")
  ) {
    return { memberships: [], leads: [] };
  }
  const memberships = await reader
    .select({
      teamId: featureTeamMemberships.teamId,
      name: featureTeams.name,
      member: featureTeamMemberships.member,
      fromDate: featureTeamMemberships.fromDate,
    })
    .from(featureTeamMemberships)
    .innerJoin(featureTeams, eq(featureTeams.id, featureTeamMemberships.teamId))
    .where(eq(featureTeamMemberships.personId, personId))
    .orderBy(featureTeamMemberships.fromDate);
  if (memberships.length === 0) return { memberships: [], leads: [] };
  const teams = new Map(
    memberships.map(({ teamId, name }) => [teamId, { id: teamId, name }]),
  );
  const leadRecords = await reader
    .select({
      teamId: featureTeamLeads.teamId,
      leadId: featureTeamLeads.leadId,
      fromDate: featureTeamLeads.fromDate,
    })
    .from(featureTeamLeads)
    .where(inArray(featureTeamLeads.teamId, [...teams.keys()]));
  const ofTeam = <Row extends { teamId: string }>(
    rows: readonly Row[],
    teamId: string,
  ) => rows.filter((row) => row.teamId === teamId);
  return {
    memberships: memberships.map(({ teamId, name, member, fromDate }) => ({
      fromDate,
      team: { id: teamId, name },
      member,
    })),
    leads: [...teams.values()].flatMap((team) =>
      leadingDays(
        personId,
        ofTeam(leadRecords, team.id),
        ofTeam(memberships, team.id),
      ).map(({ fromDate, leads }) => ({ fromDate, team, leads })),
    ),
  };
}

// The planned hires a person filled, each on the day its fill was last approved, for a role that sees
// the hiring plan.
async function fillsOf(
  reader: Transaction,
  actor: Actor,
  personId: string,
  timeZone: string,
): Promise<TimelineSources["fills"]> {
  if (!seesHiringPlan(actor)) return [];
  const hires = await reader
    .select({ id: plannedHires.id })
    .from(plannedHires)
    .where(eq(plannedHires.filledBy, personId));
  if (hires.length === 0) return [];
  const ids = hires.map(({ id }) => id);
  const approvals = await reader
    .select({ hireId: changes.recordId, madeAt: changeSets.madeAt })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        eq(changes.recordType, "planned-hire"),
        inArray(changes.recordId, ids),
        eq(changes.field, "filledBy"),
        eq(changes.draft, false),
        eq(changeSets.kind, "approval"),
        sql`${changes.newValue} = ${JSON.stringify(personId)}::jsonb`,
      ),
    )
    .orderBy(changeSets.madeAt);
  // Earliest first, so each hire is left with its latest.
  const latest = new Map(
    approvals.map(({ hireId, madeAt }) => [hireId, madeAt]),
  );
  const keys = await readKeyNumbers(reader, "hire", ids);
  return [...latest.entries()].map(([hireId, madeAt]) => ({
    day: dayIn(timeZone, madeAt),
    hire: {
      id: hireId,
      name: `HIRE-${String(keys.get(hireId))}`,
      keyNumber: Number(keys.get(hireId)),
    },
  }));
}

// A person's timeline as the reader's role may see it, all read at one moment, and whether it named
// a planned hire or held a planned manager, theirs or a report's, which the access history records;
// refused for a person who doesn't exist.
export async function readPersonTimeline(
  database: Database,
  actor: Actor,
  personId: string,
): Promise<{
  timeline: Timeline;
  includedHiringPlan: boolean;
  includedReorganizations: boolean;
  includedPlannedValues: boolean;
}> {
  return database.transaction(
    async (reader) => {
      const [person] = await reader
        .select({
          start: people.startDate,
          end: people.endDate,
          mayHaveDraft: mayHaveDraft("person", people.id, actor.user.id),
        })
        .from(people)
        .where(eq(people.id, personId));
      if (person === undefined) throw new NotFoundError();
      const timeZone = await readTimeZone(reader);
      const today = dayIn(timeZone);
      const fills = await fillsOf(reader, actor, personId, timeZone);
      const lines = await linesOf(reader, actor, personId, {
        today,
        start: person.start,
      });
      const teams = await teamsOf(reader, actor, personId);
      const reports = await reportsOf(reader, actor, personId, today);
      const sources: TimelineSources = {
        start: person.start,
        end: person.end,
        fills,
        lines: lines.all,
        ...teams,
        ...(await valuesOf(reader, actor, personId, today)),
        reports: reports.changes,
        members: await ledTeamMembers(reader, personId, teams.leads),
      };
      const draft = person.mayHaveDraft
        ? await draftOf(reader, actor, personId, {
            today,
            start: person.start,
          })
        : undefined;
      const drafted =
        draft === undefined
          ? undefined
          : draftedSources(sources, draft.fields, { today, ...draft });
      const days =
        draft === undefined || drafted === undefined
          ? timelineDays(sources)
          : withDraftMarks(
              timelineDays(sources),
              timelineDays(drafted),
              draft.mark,
            );
      // A manager's change shows only on a day whose line the reader sees, drafted or not.
      const linesSeen = new Set([
        ...lines.seen,
        ...(drafted === undefined
          ? []
          : draftedLineDays(
              sources.lines,
              drafted.lines,
              { today, start: person.start },
              lines.sees,
            )),
      ]);
      const shown = days.flatMap((day) => {
        const kept = day.changes.filter(
          ({ field }) => field !== "manager" || linesSeen.has(day.day),
        );
        return kept.length === 0 ? [] : [{ ...day, changes: kept }];
      });
      return {
        timeline: { days: shown },
        includedHiringPlan: fills.length > 0,
        includedPlannedValues: shown.some(
          ({ day, changes }) =>
            day > today &&
            changes.some(
              ({ field }) => field === "position" || field === "hasReports",
            ),
        ),
        includedReorganizations:
          reports.planned ||
          [...linesSeen].some((day) =>
            plansLine({ managerFrom: day, startDate: person.start }, today),
          ),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
