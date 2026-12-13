// SPDX-License-Identifier: Apache-2.0

// What the feature team modules of the data access layer share: the record kind feature teams are
// drafted and recorded as, and the members and days a team holds.

import type { Recorded } from "./draft-records.ts";

export const recordType = "feature-team";

export const membersOf = (team: Recorded | undefined): string[] =>
  Array.isArray(team?.members) ? team.members.map(String) : [];

export const daysIn = (value: unknown): Record<string, string> =>
  typeof value === "object" && value !== null
    ? (value as Record<string, string>)
    : {};
