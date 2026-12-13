// SPDX-License-Identifier: Apache-2.0

// Who was on which feature team, month by month, as approved allocations make it, people and planned
// hires, for the monthly grid on Feature assignments. Part of the data access layer.

import {
  type Database,
  featureTeams,
  people,
  plannedHires,
} from "@fathom/db";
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
} from "@fathom/shared";
import { isNull } from "drizzle-orm";
import { type Actor, requirePermission, requireView } from "../access.ts";
import { readMemberships } from "./feature-team-memberships.ts";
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

// A record of a person or planned hire joining or leaving a team from a day.
interface MembershipRecord {
  teamId: string;
  memberId: string;
  member: boolean;
  fromDate: string;
}

type Membership = Omit<MembershipRecord, "memberId">;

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
  // The planned hires not yet filled, each on teams from the first day of the month it's expected.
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
  readonly memberships: readonly MembershipRecord[];
}

export async function readTeamMonths(
  database: Database,
  actor: Actor,
  { from, to }: MonthRange,
): Promise<TeamMonths> {
  requirePermission(actor, "feature-teams:view");
  requireView(actor, "featureAssignments");
  const today = await readToday(database);
  const read: TeamMonthsRead = await database.transaction(
    async (transaction) => ({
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
          .select({ id: plannedHires.id, targetDate: plannedHires.targetDate })
          .from(plannedHires)
          .where(isNull(plannedHires.filledBy))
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
      memberships: await readMemberships(transaction),
    }),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  return teamMonthsFrom(read, {
    months: monthsBetween(from, to),
    today,
    byManager: seesView("groupingByManager", actor),
    seesPeople: actor.permissions.includes("people:view"),
  });
}

export function teamMonthsFrom(
  { rows, hires, lines, teams, memberships }: TeamMonthsRead,
  {
    months,
    today,
    byManager,
    seesPeople,
  }: {
    months: readonly string[];
    today: string;
    byManager: boolean;
    seesPeople: boolean;
  },
): TeamMonths {
  const nameOf = new Map(rows.map((row) => [row.id, row.preferredName]));
  const recordsOf = bySubject(memberships, ({ memberId }) => memberId);
  const shown = rows.filter((person) =>
    months.some((month) => employedIn(person, month)),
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
    const outside = months.filter((month) => !employedIn(person, month));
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
      teams: monthsOf(person.id, person),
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
