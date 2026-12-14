// SPDX-License-Identifier: Apache-2.0

// A month grid's table for tests of the grid itself: each fictional person's teams by month, on the
// shared month grid, as Capacity's tabs build theirs.

import { monthOf, type TeamMonths } from "@fathom/shared";
import { TeamLabels } from "./team-labels.tsx";
import {
  monthGridTable,
  monthGroupings,
  peopleRows,
  type PersonMonths,
} from "./team-months.tsx";

export const teamsTable = (
  data: TeamMonths,
  today: string,
  managers: readonly { id: string; name: string }[] | undefined,
) =>
  monthGridTable<PersonMonths>({
    rows: peopleRows,
    months: data.months,
    currentMonth: monthOf(today),
    label: "Feature teams by month",
    choices: data.teams,
    content: (person, month) => (
      <TeamLabels teams={person.teamsIn.get(month) ?? []} />
    ),
    readOnly: () => true,
    groupings: monthGroupings(managers, data),
    filter: {
      button: "Feature teams",
      label: "Feature team",
      none: "No feature team",
    },
  });
