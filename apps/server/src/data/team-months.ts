// SPDX-License-Identifier: Apache-2.0

// Who was on which feature team, month by month, as approved allocations make it, people and planned
// hires, for the monthly grid on Feature assignments. Part of the data access layer.

import { type Database, featureTeams, people, plannedHires } from "@fathom/db";
import {
  dayReadingMonth,
  knownColour,
  type MonthRange,
  monthsBetween,
  seesView,
  type TeamMonths,
  bySubject,
  currentRecordOn,
  inForceOn,
  seesEmployment,
  type WorkedOutMembership,
} from "@fathom/shared";
import { inArray, isNull, or } from "drizzle-orm";
import { type Actor, requirePermission } from "../access.ts";
import { readMemberships, readStandIns } from "./feature-team-memberships.ts";
import { expectedMonth } from "./hire-fields.ts";
import { currentOn, employedMonths, type Employment } from "./people-reads.ts";
import { type LineRow, readLines } from "./reporting.ts";
import { readToday } from "./settings.ts";

function employedIn(person: Employment, month: string): boolean {
  const { first, last } = employedMonths(person);
  return (
    (first === undefined || first <= month) &&
    (last === undefined || last >= month)
  );
}

type Membership = Omit<WorkedOutMembership, "memberId">;

// The identifiers of the teams someone is on on a day, from their records by team, sorted.
const teamsOn = (byTeam: ReadonlyMap<string, Membership[]>, day: string) =>
  [...byTeam]
    .filter(([, records]) => inForceOn(records, day)?.member === true)
    .map(([teamId]) => teamId)
    .sort();

// Read in one transaction, so the grid is made from one moment's data.
export interface TeamMonthsRead {
  readonly rows: readonly (Employment & {
    id: string;
    preferredName: string;
  })[];
  // The planned hires not yet filled, and those standing in for their person, each on teams from the
  // first day of its own month.
  readonly hires: readonly { id: string; firstDay: string }[];
  readonly lines: ReadonlyMap<
    string,
    readonly Pick<LineRow, "managerId" | "fromDate">[]
  >;
  readonly teams: readonly {
    id: string;
    name: string;
    colour: string | null;
  }[];
  readonly memberships: readonly WorkedOutMembership[];
}

export async function readTeamMonths(
  database: Database,
  actor: Actor,
  { from, to }: MonthRange,
): Promise<TeamMonths> {
  requirePermission(actor, "feature-teams:view");
  const today = await readToday(database);
  const seesPersonal = seesEmployment(actor);
  const read: TeamMonthsRead = await database.transaction(
    async (transaction) => {
      // A reader who doesn't see people yet to start is shown a filled hire in their place.
      const standIns = seesPersonal
        ? { records: [], fillers: new Map<string, string>() }
        : await readStandIns(transaction, today);
      return {
        rows: await transaction
          .select({
            id: people.id,
            preferredName: people.preferredName,
            startDate: people.startDate,
            endDate: people.endDate,
          })
          .from(people),
        hires: (
          await transaction
            .select({
              id: plannedHires.id,
              targetDate: plannedHires.targetDate,
            })
            .from(plannedHires)
            .where(
              or(
                isNull(plannedHires.filledBy),
                inArray(plannedHires.id, [...standIns.fillers.keys()]),
              ),
            )
        ).map(({ id, targetDate }) => ({
          id,
          firstDay: `${expectedMonth({ fillerStart: null, targetDate }, today)}-01`,
        })),
        lines: await readLines(transaction),
        teams: await transaction
          .select({
            id: featureTeams.id,
            name: featureTeams.name,
            colour: featureTeams.colour,
          })
          .from(featureTeams),
        memberships: [
          ...(await readMemberships(transaction)),
          ...standIns.records,
        ],
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  return teamMonthsFrom(read, {
    months: monthsBetween(from, to),
    today,
    byManager: seesView("groupingByManager", actor),
    seesPeople: actor.permissions.includes("people:view"),
    seesPersonal,
  });
}

export function teamMonthsFrom(
  { rows, hires, lines, teams, memberships }: TeamMonthsRead,
  {
    months,
    today,
    byManager,
    seesPeople,
    seesPersonal,
  }: {
    months: readonly string[];
    today: string;
    byManager: boolean;
    seesPeople: boolean;
    seesPersonal: boolean;
  },
): TeamMonths {
  const nameOf = new Map(rows.map((row) => [row.id, row.preferredName]));
  const recordsOf = bySubject(memberships, ({ memberId }) => memberId);
  // A reader who doesn't see start and end dates sees those current today, as People shows them,
  // employed in every month, so no month tells when they start or leave.
  const employmentShown = (person: Employment): Employment =>
    seesPersonal ? person : { startDate: null, endDate: null };
  const shown = rows.filter((person) =>
    seesPersonal
      ? months.some((month) => employedIn(person, month))
      : currentOn(person, today),
  );
  const managerOn = (personId: string, day: string) => {
    const managerId =
      currentRecordOn(lines.get(personId) ?? [], day)?.managerId ?? null;
    // A reporting line always names a person who exists.
    return managerId === null
      ? null
      : { id: managerId, name: nameOf.get(managerId) as string };
  };
  // A member's teams in each month they are employed in, or a planned hire is expected by.
  const monthsOf = (id: string, employment: Employment) => {
    const byTeam = bySubject(recordsOf.get(id) ?? [], ({ teamId }) => teamId);
    return Object.fromEntries(
      months.flatMap((month): [string, string[]][] => {
        const day = dayReadingMonth(month, today);
        if (!currentOn(employment, day)) return [];
        const onTeams = teamsOn(byTeam, day);
        return onTeams.length === 0 ? [] : [[month, onTeams]];
      }),
    );
  };
  const shownPeople = shown.map((person) => {
    const outside = months.filter(
      (month) => !employedIn(employmentShown(person), month),
    );
    return {
      id: person.id,
      preferredName: person.preferredName,
      manager: managerOn(person.id, today),
      // Later months' managers are future reorganizations, so only those who group by manager get
      // each month's.
      ...(byManager
        ? {
            managers: Object.fromEntries(
              months.map((month) => [
                month,
                managerOn(person.id, dayReadingMonth(month, today)),
              ]),
            ),
          }
        : {}),
      teams: monthsOf(person.id, employmentShown(person)),
      ...(outside.length > 0 ? { outside } : {}),
    };
  });
  // Planned hires are shown as placeholders only to those who see people; others see those on a
  // team, as they see a team's members.
  const shownHires = hires
    .map(({ id, firstDay }) => ({
      id,
      teams: monthsOf(id, { startDate: firstDay, endDate: null }),
    }))
    .filter(
      ({ teams: onTeams }) => seesPeople || Object.keys(onTeams).length > 0,
    );
  return {
    months: [...months],
    teams: teams.map(({ id, name, colour }) => ({
      id,
      name,
      colour: knownColour(colour),
    })),
    people: shownPeople,
    hires: shownHires,
  };
}
