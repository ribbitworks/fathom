// SPDX-License-Identifier: Apache-2.0

// What the feature team modules of the data access layer share: the record kind feature teams are
// drafted and recorded as, whom a membership record is of, and the members and days a team holds.

import { featureTeamMemberships } from "@fathom/db";
import { sql } from "drizzle-orm";
import type { Recorded } from "./draft-records.ts";

export const recordType = "feature-team";

// Whom a membership record is of: its person or its planned hire, since it names exactly one.
export const memberColumn = sql<string>`coalesce(${featureTeamMemberships.personId}, ${featureTeamMemberships.plannedHireId})`;

export const membersOf = (team: Recorded | undefined): string[] =>
  Array.isArray(team?.members) ? team.members.map(String) : [];

export const daysIn = (value: unknown): Record<string, string> =>
  typeof value === "object" && value !== null
    ? (value as Record<string, string>)
    : {};
