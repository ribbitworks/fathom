// SPDX-License-Identifier: Apache-2.0

// Who is on which feature team, as approved allocations make it: whoever is allocated to a team's
// features and activities is on it, month by month. Part of the data access layer.

import {
  activities,
  allocations,
  features,
  inChunks,
  people,
  type Reader,
} from "@fathom/db";
import {
  type AllocationMonths,
  membershipsFromAllocations,
  type WorkedOutMembership,
} from "@fathom/shared";
import {
  and,
  eq,
  gt,
  inArray,
  isNotNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";

// Someone joining or leaving a team from a day, with whether they are a person or a planned hire.
export interface Membership extends WorkedOutMembership {
  personId: string | null;
  plannedHireId: string | null;
}

const teamOfWork = sql<
  string | null
>`coalesce(${features.featureTeamId}, ${activities.featureTeamId})`;

type AllocationScope = {
  teams?: readonly string[];
  members?: readonly string[];
};

interface AllocationRow {
  personId: string | null;
  plannedHireId: string | null;
  filledFromHireId: string | null;
  teamId: string | null;
  months: AllocationMonths;
}

// The approved allocations to work on a team: of the teams given, or of the people and planned hires
// given, or of everyone.
async function readAllocationRows(
  reader: Reader,
  only: AllocationScope,
  which?: SQL,
  monthsOf:
    SQL<AllocationMonths> | typeof allocations.months = allocations.months,
): Promise<AllocationRow[]> {
  const rows: AllocationRow[] = [];
  const read = async (where?: SQL) => {
    rows.push(
      ...(await reader
        .select({
          personId: allocations.personId,
          plannedHireId: allocations.plannedHireId,
          filledFromHireId: allocations.filledFromHireId,
          teamId: teamOfWork,
          months: monthsOf,
        })
        .from(allocations)
        .leftJoin(features, eq(features.id, allocations.featureId))
        .leftJoin(activities, eq(activities.id, allocations.activityId))
        // Work on no team makes no membership, so it isn't sent.
        .where(and(sql`${teamOfWork} is not null`, which, where))),
    );
  };
  if (only.teams !== undefined) {
    for (const chunk of inChunks([...only.teams])) {
      await read(
        or(
          inArray(features.featureTeamId, chunk),
          inArray(activities.featureTeamId, chunk),
        ),
      );
    }
  } else if (only.members !== undefined) {
    for (const chunk of inChunks([...only.members])) {
      await read(
        or(
          inArray(allocations.personId, chunk),
          inArray(allocations.plannedHireId, chunk),
        ),
      );
    }
  } else {
    await read();
  }
  return rows;
}

// The records of joining and leaving teams that the approved allocations make, earliest first: of
// the teams given, or of the people and planned hires given, or of everyone.
export async function readMemberships(
  reader: Reader,
  only: AllocationScope = {},
): Promise<Membership[]> {
  const rows = await readAllocationRows(reader, only);
  const hires = new Set(
    rows.flatMap(({ plannedHireId }) => plannedHireId ?? []),
  );
  return membershipsFromAllocations(
    rows.map(({ personId, plannedHireId, teamId, months }) => ({
      memberId: String(personId ?? plannedHireId),
      teamId,
      months,
    })),
  ).map((record) => ({
    ...record,
    personId: hires.has(record.memberId) ? null : record.memberId,
    plannedHireId: hires.has(record.memberId) ? record.memberId : null,
  }));
}

// The records of joining and leaving teams that the months fills moved would make for their hires,
// earliest first, of hires whose people start after the day given, with who filled each hire, so
// a reader who doesn't see people can be shown the hire in their place.
export async function readStandIns(
  reader: Reader,
  startingAfter: string,
): Promise<{
  records: WorkedOutMembership[];
  fillers: Map<string, string>;
}> {
  const rows = await readAllocationRows(
    reader,
    {},
    and(
      isNotNull(allocations.filledFromHireId),
      inArray(
        allocations.personId,
        reader
          .select({ id: people.id })
          .from(people)
          .where(gt(people.startDate, startingAfter)),
      ),
    ),
    // The months the hire held, which a check keeps on every allocation a fill marks.
    sql<AllocationMonths>`${allocations.filledFromMonths}`,
  );
  return {
    records: membershipsFromAllocations(
      rows.map(({ filledFromHireId, teamId, months }) => ({
        memberId: String(filledFromHireId),
        teamId,
        months,
      })),
    ),
    fillers: new Map(
      rows.map(({ filledFromHireId, personId }) => [
        String(filledFromHireId),
        String(personId),
      ]),
    ),
  };
}
