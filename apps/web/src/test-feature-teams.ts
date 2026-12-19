// SPDX-License-Identifier: Apache-2.0

// Fictional feature teams and the people on them, for tests of how the chart and its details show
// a team in each Draft view.

import type { FeatureTeam, OrgChartPerson } from "@fathom/shared";

export const day = "2026-11-10";

export const person = (id: string, preferredName: string): OrgChartPerson => ({
  id,
  keyNumber: 1,
  preferredName,
  employeeId: `E-${id}`,
  position: "Fictional Engineer",
  teamName: "Fictional reporting team",
  teamColour: "teal",
  managerId: "someone",
});

// A planned hire's placeholder, named by its position and ID, as it has no name of its own.
export const hire = (id: string, shownId: string): OrgChartPerson => ({
  ...person(id, `Fictional Tester, ${shownId}`),
  employeeId: null,
  position: "Fictional Tester",
  teamName: null,
  teamColour: null,
  planned: { expected: "2027-02", shownId },
});

export const everyone = [
  person("lead", "Quinn Fictional"),
  person("m1", "Avery Fictional"),
  person("m2", "Blake Fictional"),
  person("m3", "Casey Fictional"),
  hire("h1", "TBD-1"),
];

export const team = (fields: Partial<FeatureTeam> = {}): FeatureTeam => ({
  id: "t1",
  keyNumber: 1,
  name: "Fictional Harbour",
  leadId: "lead",
  colour: "grape",
  members: ["lead", "m1"],
  names: {},
  ...fields,
});

export const draft = (
  fields: Partial<NonNullable<FeatureTeam["draft"]>> = {},
) => ({
  action: "changed" as const,
  changed: [],
  live: {},
  state: "waiting" as const,
  madeBy: "Fictional Editor",
  madeAt: "2026-10-30T15:00:00.000Z",
  ...fields,
});
