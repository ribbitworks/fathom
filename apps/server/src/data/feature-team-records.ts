// SPDX-License-Identifier: Apache-2.0

// What the feature team modules of the data access layer share: the record kind feature teams are
// drafted and recorded as, and whom a membership record is of.

import { featureTeamMemberships } from "@fathom/db";
import { sql } from "drizzle-orm";

export const recordType = "feature-team";

// Whom a membership record is of: its person or its planned hire, since it names exactly one.
export const memberColumn = sql<string>`coalesce(${featureTeamMemberships.personId}, ${featureTeamMemberships.plannedHireId})`;
