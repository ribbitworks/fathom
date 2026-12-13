// SPDX-License-Identifier: Apache-2.0

// People's timelines read from the database, one person's or many at once, as the reader's role may
// see each. Part of the data access layer.

import {
  changes,
  changeSets,
  type Database,
  datedValues,
  featureTeamLeads,
  featureTeams,
  inChunks,
  listItems,
  people,
  plannedHires,
  reportingLines,
} from "@fathom/db";
import {
  byKey,
  dayIn,
  seesField,
  seesHiringPlan,
  type Timeline,
  type TimelineDay,
} from "@fathom/shared";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { type Actor, seesSensitivity } from "../access.ts";
import { NotFoundError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import { readMemberships } from "./feature-team-memberships.ts";
import { ledTeamMembers, reportsOf } from "./manager-timeline.ts";
import {
  leadingDays,
  seenLines,
  timelineDays,
  type TimelineSources,
} from "./person-timeline.ts";
import { plansLine } from "./planned-lines.ts";
import { readKeyNumbers } from "./record-keys.ts";
import { readTimeZone } from "./settings.ts";
import {
  draftedLineDays,
  draftedSources,
  type DraftReads,
  draftsOf,
  withDraftMarks,
} from "./timeline-drafts.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { seesColumn } from "./column-types.ts";
import { readColumnHistories } from "./dated-reads.ts";
import { heldValueOf } from "./person-fields.ts";
import type { TableColumns } from "./values.ts";

// A person's timeline as read, and whether it named a planned hire, or held a planned manager,
// theirs or a report's, or a planned value, which the access history records.
export interface TimelineRead {
  days: TimelineDay[];
  includedHiringPlan: boolean;
  includedReorganizations: boolean;
  // Whether the person's reports include a planned move.
  plannedReports: boolean;
  includedPlannedValues: boolean;
}

// Which of a person's lines the reader sees: those until today with Past managers, later ones with
// Future reorganizations.
interface LineSight {
  past: boolean;
  later: boolean;
}

// A person's reporting lines, and the days of those the reader sees.
interface LinesRead {
  all: TimelineSources["lines"];
  seen: ReadonlySet<string>;
}

// Each person's reporting lines, each with how many others were given the same manager that day,
// leaving out those starting with them, as the reader sees them. A line's change from the one before
// it is worked out from every line, so a later line seen alone still says what it changes from.
async function linesOf(
  reader: Transaction,
  sees: LineSight,
  starts: ReadonlyMap<string, string | null>,
  today: string,
): Promise<Map<string, LinesRead>> {
  const ids = [...starts.keys()];
  const manager = alias(people, "manager");
  const all = await reader
    .select({
      personId: reportingLines.personId,
      fromDate: reportingLines.fromDate,
      managerId: reportingLines.managerId,
      managerName: manager.preferredName,
    })
    .from(reportingLines)
    .leftJoin(manager, eq(manager.id, reportingLines.managerId))
    .where(inArray(reportingLines.personId, ids))
    .orderBy(reportingLines.fromDate);
  const shared = await reader.execute<{
    person_id: string;
    from_date: string;
    manager_id: string | null;
    others: number;
  }>(sql`
    SELECT mine.person_id, line.from_date::text AS from_date, line.manager_id,
      count(*)::int AS others
    FROM fathom.reporting_lines AS mine
    JOIN fathom.reporting_lines AS line
      ON line.from_date = mine.from_date AND line.manager_id = mine.manager_id
        AND line.person_id <> mine.person_id
    WHERE mine.person_id = ANY(${sql.param(ids)}::uuid[])
      AND EXISTS (
        SELECT 1 FROM fathom.reporting_lines AS earlier
        WHERE earlier.person_id = line.person_id AND earlier.from_date < line.from_date
      )
    GROUP BY mine.person_id, line.from_date, line.manager_id
  `);
  const lineKey = (
    personId: string,
    fromDate: string,
    managerId: string | null,
  ) => JSON.stringify([personId, fromDate, managerId]);
  const othersBy = new Map(
    shared.rows.map((row) => [
      lineKey(row.person_id, row.from_date, row.manager_id),
      row.others,
    ]),
  );
  const othersOn = (
    personId: string,
    fromDate: string,
    managerId: string | null,
  ) => othersBy.get(lineKey(personId, fromDate, managerId)) ?? 0;
  const linesBy = byKey(all, ({ personId }) => personId);
  return new Map(
    ids.map((personId) => {
      const own = linesBy.get(personId) ?? [];
      const seen = seenLines(
        own,
        { today, start: starts.get(personId) ?? null },
        sees,
      );
      return [
        personId,
        {
          all: own.map(({ fromDate, managerId, managerName }) => ({
            fromDate,
            // A line's manager is always someone People holds.
            manager:
              managerId === null
                ? null
                : { id: managerId, name: String(managerName) },
            others: othersOn(personId, fromDate, managerId),
          })),
          seen: new Set(seen.map(({ fromDate }) => fromDate)),
        },
      ];
    }),
  );
}

type DatedRead = Pick<
  TimelineSources,
  "positions" | "managerMarks" | "columns"
>;

// Each person's positions, manager marks and dated column values, earliest first, with which kinds
// the reader sees: a position or column value with its list's or column's class too, and a value
// before today's with past values' class, one to come with planned values'.
async function valuesOf(
  reader: Transaction,
  actor: Actor,
  ids: readonly string[],
  { today, columns }: { today: string; columns: TableColumns },
): Promise<Map<string, DatedRead>> {
  const rows = await reader
    .select({
      personId: datedValues.personId,
      builtIn: datedValues.builtIn,
      fromDate: datedValues.fromDate,
      flag: datedValues.flag,
      choiceId: datedValues.choiceId,
      label: listItems.label,
    })
    .from(datedValues)
    .leftJoin(listItems, eq(listItems.id, datedValues.choiceId))
    .where(
      and(
        inArray(datedValues.personId, [...ids]),
        isNotNull(datedValues.builtIn),
      ),
    )
    .orderBy(sql`${datedValues.fromDate} ASC NULLS FIRST`);
  const positionSeen = seesSensitivity(actor, columns.positionTier);
  const sees = {
    current: true,
    past: seesField(actor, "pastValues"),
    planned: seesField(actor, "plannedValues"),
  };
  const seesOwn = (seen: boolean) => ({
    current: seen,
    past: seen && sees.past,
    planned: seen && sees.planned,
  });
  const dated = columns.filter(
    (column) => column.dated && seesColumn(actor, column),
  );
  const histories = await readColumnHistories(
    reader,
    ids,
    dated.map(({ id }) => id),
  );
  const rowsBy = new Map<string, typeof rows>(ids.map((id) => [id, []]));
  // Every row read is of one of the people given.
  for (const row of rows) (rowsBy.get(row.personId) as typeof rows).push(row);
  return new Map(
    ids.map((personId) => {
      const own = rowsBy.get(personId) as typeof rows;
      return [
        personId,
        {
          positions: {
            values: own.flatMap(({ builtIn, fromDate, choiceId, label }) =>
              builtIn === "positionId"
                ? [
                    {
                      fromDate,
                      value: { id: String(choiceId), name: String(label) },
                    },
                  ]
                : [],
            ),
            today,
            sees: seesOwn(positionSeen),
          },
          managerMarks: {
            values: own.flatMap(({ builtIn, fromDate, flag }) =>
              builtIn === "isManager"
                ? [{ fromDate, value: flag === true }]
                : [],
            ),
            today,
            sees,
          },
          columns: dated.map(({ id, name }) => ({
            column: { id, name },
            source: {
              values: (histories.get(personId)?.get(id) ?? []).map(
                ({ fromDate, value }) => ({
                  fromDate,
                  value: heldValueOf(id, value),
                }),
              ),
              today,
              sees: seesOwn(true),
            },
          })),
        },
      ];
    }),
  );
}

// The feature teams each person's allocations put them on and took them off, for a role that sees
// feature teams, and the teams they led, for one that also sees the days leads change. A lead need
// not be on the team.
async function teamsOf(
  reader: Transaction,
  actor: Actor,
  ids: readonly string[],
): Promise<Map<string, Pick<TimelineSources, "memberships" | "leads">>> {
  if (!actor.permissions.includes("feature-teams:view")) return new Map();
  // Read by people's ids, each member is a person.
  const records = (await readMemberships(reader, { members: ids })).map(
    ({ memberId, teamId, member, fromDate }) => ({
      personId: memberId,
      teamId,
      member,
      fromDate,
    }),
  );
  const leadRecords = seesField(actor, "featureTeamDates")
    ? await leadsOfTeamsLedBy(reader, ids)
    : [];
  const teamIds = [
    ...new Set([...records, ...leadRecords].map(({ teamId }) => teamId)),
  ];
  if (teamIds.length === 0) return new Map();
  const names = new Map<string, string>();
  for (const chunk of inChunks(teamIds)) {
    for (const { id, name } of await reader
      .select({ id: featureTeams.id, name: featureTeams.name })
      .from(featureTeams)
      .where(inArray(featureTeams.id, chunk))) {
      names.set(id, name);
    }
  }
  const teamOf = (teamId: string) => ({
    id: teamId,
    name: String(names.get(teamId)),
  });
  const membershipsOf = byKey(records, ({ personId }) => personId);
  const leadsOf = byKey(leadRecords, ({ teamId }) => teamId);
  return new Map(
    ids.map((personId) => [
      personId,
      {
        memberships: (membershipsOf.get(personId) ?? []).map(
          ({ teamId, member, fromDate }) => ({
            fromDate,
            team: teamOf(teamId),
            member,
          }),
        ),
        leads: [...leadsOf].flatMap(([teamId, teamLeads]) =>
          leadingDays(personId, teamLeads).map(({ fromDate, leads }) => ({
            fromDate,
            team: teamOf(teamId),
            leads,
          })),
        ),
      },
    ]),
  );
}

// Every lead record of the teams any of those given ever led.
async function leadsOfTeamsLedBy(
  reader: Transaction,
  ids: readonly string[],
): Promise<{ teamId: string; leadId: string | null; fromDate: string }[]> {
  const led = new Set<string>();
  for (const chunk of inChunks([...ids])) {
    for (const { teamId } of await reader
      .selectDistinct({ teamId: featureTeamLeads.teamId })
      .from(featureTeamLeads)
      .where(inArray(featureTeamLeads.leadId, chunk))) {
      led.add(teamId);
    }
  }
  const found: { teamId: string; leadId: string | null; fromDate: string }[] =
    [];
  for (const chunk of inChunks([...led])) {
    found.push(
      ...(await reader
        .select({
          teamId: featureTeamLeads.teamId,
          leadId: featureTeamLeads.leadId,
          fromDate: featureTeamLeads.fromDate,
        })
        .from(featureTeamLeads)
        .where(inArray(featureTeamLeads.teamId, chunk))),
    );
  }
  return found;
}

// The planned hires each person filled, each on the day its fill was last approved, for a role that
// sees the hiring plan.
async function fillsOf(
  reader: Transaction,
  actor: Actor,
  ids: readonly string[],
  timeZone: string,
): Promise<Map<string, TimelineSources["fills"]>> {
  if (!seesHiringPlan(actor)) return new Map();
  const hires = await reader
    .select({ id: plannedHires.id, filledBy: plannedHires.filledBy })
    .from(plannedHires)
    .where(inArray(plannedHires.filledBy, [...ids]));
  if (hires.length === 0) return new Map();
  const hireIds = hires.map(({ id }) => id);
  const filledBy = new Map(hires.map(({ id, filledBy: by }) => [id, by]));
  const approvals = await reader
    .select({
      hireId: changes.recordId,
      madeAt: changeSets.madeAt,
    })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .innerJoin(
      plannedHires,
      and(
        sql`${plannedHires.id}::text = ${changes.recordId}`,
        sql`${changes.newValue} = to_jsonb(${plannedHires.filledBy}::text)`,
      ),
    )
    .where(
      and(
        eq(changes.recordType, "planned-hire"),
        inArray(changes.recordId, hireIds),
        eq(changes.field, "filledBy"),
        eq(changes.draft, false),
        eq(changeSets.kind, "approval"),
      ),
    )
    .orderBy(changeSets.madeAt);
  // Earliest first, so each hire is left with its latest approval filling it with its person.
  const latest = new Map(
    approvals.map(({ hireId, madeAt }) => [hireId, madeAt] as const),
  );
  const keys = await readKeyNumbers(reader, "hire", hireIds);
  return byKey(
    [...latest.entries()].map(([hireId, madeAt]) => ({
      personId: String(filledBy.get(hireId)),
      day: dayIn(timeZone, madeAt),
      hire: {
        id: hireId,
        name: `HIRE-${String(keys.get(hireId))}`,
        keyNumber: Number(keys.get(hireId)),
      },
    })),
    ({ personId }) => personId,
  );
}

// What a caller already read for the reader, so reading timelines doesn't read it again: drafts and
// columns, and the people to read, each with their start and end dates.
export interface TimelineReads extends DraftReads {
  people: readonly { id: string; start: string | null; end: string | null }[];
}

// The timelines of the people given who exist, as the reader's role may see each, read within one
// transaction.
export async function readTimelines(
  reader: Transaction,
  actor: Actor,
  ids: readonly string[],
  today: string,
  read?: TimelineReads,
): Promise<Map<string, TimelineRead>> {
  const persons =
    read?.people ??
    (await reader
      .select({ id: people.id, start: people.startDate, end: people.endDate })
      .from(people)
      .where(inArray(people.id, [...ids])));
  const found = persons.map(({ id }) => id);
  const timeZone = await readTimeZone(reader);
  const fills = await fillsOf(reader, actor, found, timeZone);
  const startOf = new Map(persons.map(({ id, start }) => [id, start]));
  const sees: LineSight = {
    past: seesField(actor, "managerHistory"),
    later: seesField(actor, "futureReorganizations"),
  };
  const lines = await linesOf(reader, sees, startOf, today);
  const teams = await teamsOf(reader, actor, found);
  const reports = await reportsOf(reader, actor, found, today);
  const columns =
    read?.columns ?? (await columnsWithAdded(reader, actor.user.id));
  const values = await valuesOf(reader, actor, found, { today, columns });
  const members = await ledTeamMembers(
    reader,
    new Map([...teams].map(([id, { leads }]) => [id, leads])),
  );
  const drafts = await draftsOf(reader, actor, startOf, today, {
    ...read,
    columns,
  });
  return new Map(
    persons.map(({ id, start, end }) => {
      // Every person read has an entry in each of these.
      const own = lines.get(id) as LinesRead;
      const ownFills = fills.get(id) ?? [];
      const ownReports = reports.get(id);
      const sources: TimelineSources = {
        start,
        end,
        fills: ownFills,
        lines: own.all,
        memberships: teams.get(id)?.memberships ?? [],
        leads: teams.get(id)?.leads ?? [],
        ...(values.get(id) as DatedRead),
        reports: ownReports?.changes ?? [],
        members: members.get(id) ?? [],
      };
      const draft = drafts.get(id);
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
        ...own.seen,
        ...(drafted === undefined
          ? []
          : draftedLineDays(
              sources.lines,
              drafted.lines,
              { today, start },
              sees,
            )),
      ]);
      const shown = days.flatMap((day) => {
        const kept = day.changes.filter(
          ({ field }) => field !== "manager" || linesSeen.has(day.day),
        );
        return kept.length === 0 ? [] : [{ ...day, changes: kept }];
      });
      return [
        id,
        {
          days: shown,
          includedHiringPlan: ownFills.length > 0,
          includedPlannedValues: shown.some(
            ({ day, changes: held }) =>
              day > today &&
              held.some(
                ({ field }) =>
                  field === "position" ||
                  field === "hasReports" ||
                  field === "column",
              ),
          ),
          plannedReports: ownReports?.planned === true,
          includedReorganizations:
            ownReports?.planned === true ||
            [...linesSeen].some((day) =>
              plansLine({ managerFrom: day, startDate: start }, today),
            ),
        },
      ];
    }),
  );
}

// A person's timeline as the reader's role may see it, all read at one moment, with what the access
// history records of it; refused for a person who doesn't exist.
export async function readPersonTimeline(
  database: Database,
  actor: Actor,
  personId: string,
): Promise<
  Omit<TimelineRead, "days" | "plannedReports"> & { timeline: Timeline }
> {
  return database.transaction(
    async (reader) => {
      const today = dayIn(await readTimeZone(reader));
      const read = (await readTimelines(reader, actor, [personId], today)).get(
        personId,
      );
      if (read === undefined) throw new NotFoundError();
      return {
        timeline: { days: read.days },
        includedHiringPlan: read.includedHiringPlan,
        includedReorganizations: read.includedReorganizations,
        includedPlannedValues: read.includedPlannedValues,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
