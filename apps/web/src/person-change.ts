// SPDX-License-Identifier: Apache-2.0

// Saving a change to one person or planned hire, as People's cells and the Person details panel both
// do: shown at once, then saved as a draft, and dating a change of manager made from another day. A
// row being added is shown the same way.

import {
  askedColumnIds,
  changedTogether,
  changesNotBefore,
  defaultLineFrom,
  lineChangesFrom,
  lineFirstDay,
  type Person,
} from "@fathom/shared";
import { formatDay } from "./day-formats.ts";
import { withCellChange, withoutColumnValues } from "./added-columns.ts";
import { hireChange, updateHire } from "./hires.ts";
import {
  isHire,
  managerName,
  personOnly,
  type RowChange,
  type RowRequest,
} from "./people-rows.ts";
import { type PeopleData, updatePerson } from "./people.ts";
import { withManagerTeam } from "./people-live.ts";
import { withPendingChange } from "./pending-changes.ts";
import type { Change } from "./saving.ts";

// The days a change gives values from, which the server keeps as lines rather than on the row.
const onLinesOnly = [
  "positionFrom",
  "isManagerFrom",
  "valuesFrom",
] as const satisfies readonly (keyof RowChange)[];

// A row with what a request adds or changes, as the table and details show it until the server
// answers, which names its manager, with their team and whether they have left.
export function withRequested(
  row: Person,
  request: RowChange | RowRequest,
  people: readonly Person[],
  now: string,
): Person {
  const { managerId, ...details } = withoutColumnValues(request);
  const shown: Person = {
    ...row,
    ...Object.fromEntries(
      Object.entries(details).filter(
        ([key, value]) =>
          value !== undefined &&
          !(onLinesOnly as readonly string[]).includes(key),
      ),
    ),
    ...withCellChange(row, request),
  };
  if (managerId === undefined) return shown;
  const reporting: Person = {
    ...shown,
    // A new manager with no day is from the day the server gives it, where the reader sees days.
    ...(row.managerFrom !== undefined &&
    request.managerFrom === undefined &&
    managerId !== (row.manager?.id ?? null)
      ? { managerFrom: defaultLineFrom(shown.startDate, now) }
      : {}),
    manager:
      managerId === null
        ? null
        : { id: managerId, preferredName: managerName(people, managerId) },
    team: null,
  };
  delete reporting.managerLeft;
  return withManagerTeam(
    reporting,
    people.find(({ id }) => id === managerId),
    now,
  );
}

// A row with a change applied, as the table shows it before it is saved. A planned hire's ID
// cleared shows empty until the server gives it a temporary one.
export function withChangeShown(
  person: Person,
  change: RowChange,
  people: readonly Person[],
  now: string,
): Person {
  const next = withRequested(person, change, people, now);
  return draftedByServer(person, change)
    ? next
    : withPendingChange(
        person,
        next,
        change,
        isHire(person) ? [] : changedTogether.person,
        managerHeld,
      );
}

// A row holds its manager with their name, and a draft names them by identifier alone.
const managerHeld = (person: Person) => ({
  managerId: person.manager?.id ?? null,
});

// Changes whose draft only the server can tell: a planned hire's ID cleared, which it gives a
// temporary one, and a state put back, since one never recorded is worked out from the dates.
const draftedByServer = (person: Person, change: RowChange): boolean =>
  (isHire(person) && change.employeeId === "") ||
  (change.stateId !== undefined &&
    person.draft?.changed.includes("stateId") === true);

// The change that saves a person's new values, named in its failure as given.
export const personUpdate = (
  person: Person,
  change: RowChange,
  name: string,
  now: string,
): Change<PeopleData, Person> => ({
  next: (data) => {
    const after = data.people.map((other) =>
      other.id === person.id
        ? withChangeShown(other, change, data.people, now)
        : other,
    );
    const renamed = after.find(({ id }) => id === person.id);
    return {
      ...data,
      // A manager's team renamed shows on their reports' rows too.
      people:
        change.teamName === undefined
          ? after
          : after.map((other) =>
              other.manager?.id === person.id
                ? withManagerTeam(other, renamed, now)
                : other,
            ),
    };
  },
  save: () =>
    isHire(person)
      ? updateHire(person.id, hireChange(change))
      : updatePerson(person.id, personOnly(change)),
  failure: `Fathom could not save the change to ${name}.`,
});

// A change from another day: a new manager from that day, or, back to the live manager, from the live
// line's own date, so the drafted change is withdrawn rather than the line moved; a new Position or
// Has reports, or value in a column that changes over time, from that day.
export function datedChange(
  change: RowChange,
  live: Person,
  day: string,
  changing: readonly string[] = [],
): RowChange {
  const dated = askedColumnIds(change).filter((id) => changing.includes(id));
  const managerFrom =
    change.managerId === undefined
      ? undefined
      : change.managerId === (live.manager?.id ?? null)
        ? live.managerFrom
        : day;
  return {
    ...change,
    ...(typeof managerFrom === "string" ? { managerFrom } : {}),
    ...(change.positionId === undefined ? {} : { positionFrom: day }),
    ...(change.isManager === undefined ? {} : { isManagerFrom: day }),
    ...(dated.length === 0
      ? {}
      : { valuesFrom: Object.fromEntries(dated.map((id) => [id, day])) }),
  };
}

// Changes made while another day is shown. The server judges whether a line may change from the day
// by each person's line today, and judges a change from an earlier day against it too; a change from
// a later day is judged against the line live then, which an approved plan may have changed.
export interface ChangesFrom {
  day: string;
  today: ReadonlyMap<string, Person>;
  lines: ReadonlyMap<string, Person>;
  // The columns that change from the day: Reports to, and Position, Has reports and the columns that
  // change over time where the role may change values then.
  changing: readonly string[];
}

// Whether a person's manager can change from the day shown, as their line today allows.
export function managerChangesFrom(id: string, from: ChangesFrom): boolean {
  const live = from.today.get(id);
  return live !== undefined && lineChangesFrom(live, from.day);
}

// Why a person's manager can't change from the day shown: the first day it can, from their line
// today. Someone not yet approved has no line today, so it can't change on any other day.
export function managerLockedWords(id: string, from: ChangesFrom): string {
  const live = from.today.get(id);
  const first = live === undefined ? undefined : lineFirstDay(live);
  return first === undefined
    ? "Changes to manager cannot be made on another date."
    : changesNotBefore("manager", formatDay(first));
}

// A change made while another day is shown, dated against the person's live line. Only a person
// whose manager can change from the day is changed then, so they are live today and on the day.
export const changedFrom = (
  change: RowChange,
  id: string,
  from: ChangesFrom,
): RowChange =>
  datedChange(change, from.lines.get(id) as Person, from.day, from.changing);
