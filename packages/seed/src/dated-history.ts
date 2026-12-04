// SPDX-License-Identifier: Apache-2.0

// A person's dated values in the fictional organization: their position and manager mark from the
// start, with an earlier position for a few, a planned one for one of them, and a later manager mark
// for one, so timelines have past and planned changes to show.

import type { FictionalOrganization, FictionalPerson } from "@fathom/fixtures";
import { type DatedDetails, datedRows } from "@fathom/db";
import { addMonths } from "@fathom/shared";
import { otherPosition } from "./drafts.ts";

// How many people held another position before their first year was out.
const promotedCount = 3;
const firstYear = 12;
// How many months ahead the first of them is planned to move again.
const plannedIn = 3;

// The people promoted after their first year: the first non-managers to have started at least two
// years before the organization's day.
const promotedIn = (organization: FictionalOrganization) =>
  organization.people
    .filter(
      ({ isManager, startDate }) =>
        !isManager &&
        startDate !== null &&
        startDate <= addMonths(organization.referenceDate, -2 * firstYear),
    )
    .slice(0, promotedCount);

// The first manager who had no reports when they started, marked a manager from the day their first
// report came, by manager.
function laterManager(
  organization: FictionalOrganization,
): Map<string, string> {
  return new Map(
    organization.people
      .flatMap(({ id, isManager, startDate }) => {
        const [first] = organization.reportingLines
          .filter(({ managerId }) => managerId === id)
          .map(({ fromDate }) => fromDate)
          .sort();
        return isManager &&
          startDate !== null &&
          first !== undefined &&
          first > startDate
          ? [[id, first] as const]
          : [];
      })
      .slice(0, 1),
  );
}

// The dated values the organization gives a person.
export function seededDatedValues(
  organization: FictionalOrganization,
): (person: FictionalPerson) => ReturnType<typeof datedRows> {
  const promoted = new Set(promotedIn(organization).map(({ id }) => id));
  const [promotedFirst] = promoted;
  const later = laterManager(organization);
  // The position someone promoted held first, so the planned move is to another.
  const earlierLabel = (person: FictionalPerson) =>
    organization.positions
      .filter(
        ({ id }) => id === otherPosition(organization, person, ["Manager"]),
      )
      .map(({ label }) => label);
  const rowsOf = (person: FictionalPerson) => {
    const own: DatedDetails = {
      personId: person.id,
      positionId: person.positionId,
      isManager: person.isManager,
    };
    if (promoted.has(person.id)) {
      const planned =
        person.id === promotedFirst
          ? datedRows(
              {
                personId: person.id,
                positionId: otherPosition(organization, person, [
                  "Manager",
                  ...earlierLabel(person),
                ]),
              },
              addMonths(organization.referenceDate, plannedIn),
            )
          : [];
      return [
        ...datedRows(
          {
            ...own,
            positionId: otherPosition(organization, person, ["Manager"]),
          },
          null,
        ),
        ...datedRows(
          { personId: person.id, positionId: person.positionId },
          addMonths(String(person.startDate), firstYear),
        ),
        ...planned,
      ];
    }
    const marked = later.get(person.id);
    if (marked !== undefined) {
      return [
        ...datedRows({ ...own, isManager: false }, null),
        ...datedRows({ personId: person.id, isManager: true }, marked),
      ];
    }
    return datedRows(own, null);
  };
  return rowsOf;
}
