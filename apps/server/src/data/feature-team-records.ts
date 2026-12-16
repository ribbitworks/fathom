// SPDX-License-Identifier: Apache-2.0

// What the feature team modules of the data access layer share: the record kind feature teams are
// drafted and recorded as, and the days a team holds.

export const recordType = "feature-team";

export const daysIn = (value: unknown): Record<string, string> =>
  typeof value === "object" && value !== null
    ? (value as Record<string, string>)
    : {};

// Whether a team's draft makes a person its lead or no longer, from a day of its own.
export const datesPerson = (team: Readonly<Record<string, unknown>>): boolean =>
  Object.keys(daysIn(team.leadFrom)).length > 0;
