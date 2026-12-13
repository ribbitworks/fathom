// SPDX-License-Identifier: Apache-2.0

// Who is on which feature team, as approved allocations make it: whoever is allocated to a team's
// features and activities is on it, month by month. Part of the data access layer.

import {
  activities,
  allocations,
  features,
  inChunks,
  type Reader,
} from "@fathom/db";
import {
  type AllocationMonths,
  membershipsFromAllocations,
  type WorkedOutMembership,
} from "@fathom/shared";
import { and, eq, inArray, or, type SQL, sql } from "drizzle-orm";

// Someone joining or leaving a team from a day, with whether they are a person or a planned hire.
export interface Membership extends WorkedOutMembership {
  personId: string | null;
  plannedHireId: string | null;
}

const teamOfWork = sql<
  string | null
>`coalesce(${features.featureTeamId}, ${activities.featureTeamId})`;

// The records of joining and leaving teams that the approved allocations make, earliest first: of
// the teams given, or of the people and planned hires given, or of everyone.
export async function readMemberships(
  reader: Reader,
  only: { teams?: readonly string[]; members?: readonly string[] } = {},
): Promise<Membership[]> {
  const rows: {
    personId: string | null;
    plannedHireId: string | null;
    teamId: string | null;
    months: AllocationMonths;
  }[] = [];
  const read = async (where?: SQL) => {
    rows.push(
      ...(await reader
        .select({
          personId: allocations.personId,
          plannedHireId: allocations.plannedHireId,
          teamId: teamOfWork,
          months: allocations.months,
        })
        .from(allocations)
        .leftJoin(features, eq(features.id, allocations.featureId))
        .leftJoin(activities, eq(activities.id, allocations.activityId))
        // Work on no team makes no membership, so it isn't sent.
        .where(and(sql`${teamOfWork} is not null`, where))),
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
