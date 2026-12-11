// SPDX-License-Identifier: Apache-2.0

// A person's dated values in the fictional organization: their position and manager mark from the
// start, with an earlier position for a few, a planned one for one of them, and a later manager mark
// for one, and their values in the columns that change over time, with an earlier level for those
// promoted, and an earlier site for a few others, one of them planned to move again, so timelines
// have past and planned changes to show.

import {
  type FictionalColumn,
  type FictionalList,
  type FictionalOrganization,
  type FictionalPerson,
  levelColumn,
} from "@fathom/fixtures";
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

// How many others moved site after their first year and a half.
const movedCount = 2;
const movedAfter = 18;

// A row keeping a column's choice from a day, or from the start.
interface ColumnRow {
  personId: string;
  fieldId: string;
  fromDate: string | null;
  choiceId: string;
}

// The values the organization gives a person in its columns that change over time, from the days
// they changed, as the rows keeping them.
export function seededColumnRows(
  organization: FictionalOrganization,
): (person: FictionalPerson) => ColumnRow[] {
  const dated = organization.columns.filter(
    (column): column is Extract<FictionalColumn, { type: "choice" }> =>
      column.type === "choice" && column.dated,
  );
  const promoted = new Set(promotedIn(organization).map(({ id }) => id));
  const moved = organization.people
    .filter(
      ({ id, isManager, startDate }) =>
        !isManager &&
        !promoted.has(id) &&
        startDate !== null &&
        startDate <= addMonths(organization.referenceDate, -2 * firstYear),
    )
    .slice(0, movedCount)
    .map(({ id }) => id);
  const [movedFirst] = moved;
  // The lists the columns draw on are the organization's own.
  const choicesOf = (column: (typeof dated)[number]) =>
    (organization.lists.find(({ id }) => id === column.listId) as FictionalList)
      .choices;
  // Someone promoted had the level before theirs in their first year; someone who moved was at the
  // next site first, and the first of them is planned to move to the one after.
  const changesOf = (
    person: FictionalPerson,
    column: (typeof dated)[number],
    at: number,
  ) => {
    const sites = choicesOf(column).length;
    if (column.id === levelColumn.id) {
      return promoted.has(person.id) && at > 0
        ? { earlier: at - 1, after: firstYear, planned: [] }
        : undefined;
    }
    return moved.includes(person.id)
      ? {
          earlier: (at + 1) % sites,
          after: movedAfter,
          planned: person.id === movedFirst ? [(at + 2) % sites] : [],
        }
      : undefined;
  };
  return (person) =>
    dated.flatMap((column) =>
      // Everyone has one site and one level.
      (person.values[column.id] as string[]).flatMap((own) => {
        const row = (fromDate: string | null, at: number): ColumnRow => ({
          personId: person.id,
          fieldId: column.id,
          fromDate,
          // The place is one in the column's list.
          // eslint-disable-next-line security/detect-object-injection
          choiceId: (choicesOf(column)[at] as { id: string }).id,
        });
        const at = choicesOf(column).findIndex(({ id }) => id === own);
        const changes = changesOf(person, column, at);
        if (changes === undefined) return [row(null, at)];
        return [
          row(null, changes.earlier),
          row(addMonths(String(person.startDate), changes.after), at),
          ...changes.planned.map((next) =>
            row(addMonths(organization.referenceDate, plannedIn), next),
          ),
        ];
      }),
    );
}
