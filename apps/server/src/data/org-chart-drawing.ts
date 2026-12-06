// SPDX-License-Identifier: Apache-2.0

// What the Org chart draws from the records read for it: whose cards, under which managers, and
// what each card shows its reader. Part of the data access layer.

import { knownColour, leftBy, type OrgChartPerson } from "@fathom/shared";
import { hiddenWithoutDates } from "./listed-people.ts";
import { currentOn, notStarted } from "./people-reads.ts";
import { type KeyNumbers, keyNumberOf } from "./record-keys.ts";

// A person as the chart draws them: their position by its label, and the manager and team name in
// force today.
export interface PersonRecord {
  kind: "person";
  preferredName: string;
  employeeId: string;
  positionId: string;
  position: string | null;
  startDate: string | null;
  endDate: string | null;
  managerId: string | null;
  teamName: string | null;
}

// A planned hire's placeholder as the chart draws it: named as its People row is, with its ID when
// that stands for a name of its own, its position by its label, its manager, and the month it is
// expected.
export interface HireRecord {
  kind: "planned-hire";
  preferredName: string;
  shownId?: string;
  positionId: string;
  position: string;
  managerId: string | null;
  expected: string;
  undated?: true;
}

export type ChartRecord = PersonRecord | HireRecord;

// What a reader of the chart may see.
export interface Reader {
  seesPersonal: boolean;
  seesPositions: boolean;
  seesFeatureTeams: boolean;
  today: string;
  // The key numbers of people and planned hires, by identifier.
  keys: KeyNumbers;
  // Whether Show departed is on, drawing everyone who has left too.
  departed: boolean;
  managerShown: ManagerShown;
}

// A planned hire's placeholder card, its position only for a reader who sees the Positions list.
export function hireCard(
  id: string,
  record: HireRecord,
  { seesPositions, keys }: Pick<Reader, "seesPositions" | "keys">,
): OrgChartPerson {
  return {
    id,
    keyNumber: keyNumberOf(keys, id),
    preferredName: record.preferredName,
    employeeId: null,
    position: seesPositions ? record.position : null,
    teamName: null,
    teamColour: null,
    managerId: record.managerId,
    planned: {
      expected: record.expected,
      ...(record.undated === undefined ? {} : { undated: true }),
      ...(record.shownId === undefined ? {} : { shownId: record.shownId }),
    },
  };
}

// The chart the records give: everyone current today, with each manager they still report to, up
// the chain, as managerShown allows, even one who has left, marked as having left only for readers
// who see Personal details. With Show departed on, those readers get everyone else who has left
// too, marked; and the ids of those Show departed adds, for its count.
export function chartOf(
  records: ReadonlyMap<string, ChartRecord>,
  colours: ReadonlyMap<string, string | null>,
  { seesPersonal, seesPositions, today, keys, departed, managerShown }: Reader,
): { people: OrgChartPerson[]; departedIds: string[] } {
  // Every person on the chart is among the records.
  const recordOf = (id: string) => records.get(id) as ChartRecord;
  const left = (record: ChartRecord): boolean =>
    seesPersonal && record.kind === "person" && leftBy(record, today);
  const current = (record: ChartRecord): boolean => {
    switch (record.kind) {
      case "person":
        return currentOn(
          { startDate: record.startDate, endDate: record.endDate },
          today,
        );
      // A placeholder is drawn for as long as it is one.
      case "planned-hire":
        return true;
    }
  };
  const drawnFrom = (first: (record: ChartRecord) => boolean) => {
    const shown = new Set<string>();
    for (const [start, record] of records) {
      if (!first(record)) continue;
      // Up the chain until someone already shown, so a loop, which the rules never let in, ends.
      let id: string | null = start;
      while (id !== null && !shown.has(id) && records.has(id)) {
        shown.add(id);
        id = managerShown(recordOf(id).managerId);
      }
    }
    return shown;
  };
  const drawn = drawnFrom(current);
  const departedIds = [...records].flatMap(([id, record]) =>
    left(record) && !drawn.has(id) ? [id] : [],
  );
  const shown = departed
    ? drawnFrom((record) => current(record) || left(record))
    : drawn;
  const card = (id: string, record: ChartRecord): OrgChartPerson => {
    switch (record.kind) {
      case "person":
        return personCard(id, record);
      case "planned-hire":
        return hireCard(id, record, { seesPositions, keys });
    }
  };
  const personCard = (id: string, record: PersonRecord): OrgChartPerson => {
    const gone = leftBy(record, today);
    return {
      id,
      keyNumber: keyNumberOf(keys, id),
      preferredName: record.preferredName,
      employeeId: record.employeeId,
      position: seesPositions ? record.position : null,
      teamName: record.teamName,
      // A team whose name is removed loses its colour.
      teamColour:
        record.teamName === null ? null : knownColour(colours.get(id)),
      managerId: managerShown(record.managerId),
      ...(seesPersonal && gone ? { left: true } : {}),
    };
  };
  return {
    people: [...shown].map((id) => card(id, recordOf(id))),
    departedIds,
  };
}

export type ManagerShown = (managerId: string | null) => string | null;

// A person's start and end dates.
export type Dates = { startDate: string | null; endDate: string | null };

// The manager a card is drawn under, or none: never one not yet started, nor, for a reader who
// doesn't see start and end dates, one People doesn't list them, so their reports, people and
// planned hires alike, are drawn at the top.
export function managerOnChart(
  datesOf: ReadonlyMap<string, Dates>,
  { today, seesDates }: { today: string; seesDates: boolean },
): ManagerShown {
  return (managerId) => {
    const dates = managerId === null ? undefined : datesOf.get(managerId);
    if (dates === undefined) return managerId;
    return (
      seesDates
        ? notStarted(dates, today)
        : hiddenWithoutDates(dates, "people", today)
    )
      ? null
      : managerId;
  };
}
