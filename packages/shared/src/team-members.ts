// SPDX-License-Identifier: Apache-2.0

// Who is on a feature team: whoever is allocated to its features and activities, month by month.

import { percentageIn, type AllocationMonths } from "./allocations.ts";

// One person's or planned hire's allocation to a feature or activity, with the team that delivers
// it, or null for work no team delivers.
export interface AllocationOnTeam {
  memberId: string;
  teamId: string | null;
  months: AllocationMonths;
}

// Someone joining or leaving a team from the first day of a month.
export interface WorkedOutMembership {
  teamId: string;
  memberId: string;
  member: boolean;
  fromDate: string;
}

// The records of joining and leaving teams that allocations make, earliest first: someone is on a
// team in each month any of their allocations to its work holds a share, whatever the work's state.
export function membershipsFromAllocations(
  allocations: readonly AllocationOnTeam[],
): WorkedOutMembership[] {
  const records: WorkedOutMembership[] = [];
  const pairs = new Map<string, AllocationOnTeam[]>();
  for (const allocation of allocations) {
    if (allocation.teamId === null) continue;
    const key = `${allocation.teamId} ${allocation.memberId}`;
    pairs.set(key, [...(pairs.get(key) ?? []), allocation]);
  }
  for (const ofPair of pairs.values()) {
    const { teamId, memberId } = ofPair[0] as AllocationOnTeam;
    const changes = [
      ...new Set(ofPair.flatMap(({ months }) => Object.keys(months))),
    ].sort();
    let was = false;
    for (const month of changes) {
      const member = ofPair.some(
        ({ months }) => (percentageIn(months, month) ?? 0) > 0,
      );
      if (member !== was) {
        records.push({
          teamId: String(teamId),
          memberId,
          member,
          fromDate: `${month}-01`,
        });
      }
      was = member;
    }
  }
  return records.sort((one, other) =>
    one.fromDate.localeCompare(other.fromDate),
  );
}
