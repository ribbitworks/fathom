// SPDX-License-Identifier: Apache-2.0

// The two kinds of row of the People table, people and planned hires: what changing or adding one
// holds, and what a row and the people on it are called.

import { count } from "./numbers.ts";
import {
  type List,
  type Person,
  type PersonChange,
  type PersonRequest,
  type RecordKeyOf,
  rowCalled,
  type RowKind,
} from "@fathom/shared";

// A change to a row: a person's, or a planned hire's.
export type RowChange = PersonChange;

// A request adding a row: a person, or a planned hire, either of which may be given a state.
export type RowRequest = PersonRequest & { kind?: RowKind };

// A person's change or request, without the kind of row it was made in.
export function personOnly<Row extends RowChange | RowRequest>(
  row: Row,
): Omit<Row, "kind"> {
  return Object.fromEntries(
    Object.entries(row).filter(([key]) => key !== "kind"),
  ) as Omit<Row, "kind">;
}

export const isHire = (row: Pick<Person, "kind">) =>
  row.kind === "planned-hire";

// What a row's Start holds: a person's start date, or a planned hire's target date, or, for readers
// sent people's dates but not the hire's target date, the month it is expected, unless that month
// comes from no date.
export function startOf(row: Person, seesHireDates: boolean): string {
  if (!isHire(row) || seesHireDates) return row.startDate ?? "";
  return row.undated === true ? "" : (row.expected ?? "");
}

// The key of someone's row in People or card on the Org chart: a planned hire's, a feature team's
// own card's, which stands for the team while it has no lead, or a person's.
export const personKeyOf = ({
  keyNumber,
  hire,
  team = false,
}: {
  keyNumber: number;
  hire: boolean;
  team?: boolean;
}): RecordKeyOf => ({
  kind: team ? "team" : hire ? "hire" : "person",
  keyNumber,
});

export { positionLabel } from "@fathom/shared";

// Which team someone is on, in words: its name, or whom they report to while it has none. Never
// "their manager's team": under a manager's name, that reads as the team they lead.
export const reportingWords = (
  teamName: string | null,
  managerName: string,
): string => teamName ?? `reports to ${managerName}`;

// What tells someone apart in a list of people to choose from: their position and the team they are
// on, leaving out either one not known.
export const aboutPerson = (
  position: string | null | undefined,
  team: string | undefined,
): string => [position, team].filter(Boolean).join(", ");

// The kinds of row, as a new row's request names them.
export const personKind = "person";
export const hireKind = "planned-hire";

// The keys of a person's built-in details held as text.
export type DetailKey =
  | "preferredName"
  | "employeeId"
  | "positionId"
  | "stateId"
  | "startDate"
  | "endDate"
  | "managerFrom"
  | "teamName"
  | "isManager"
  | "nextChange";

export const detailKeys: readonly DetailKey[] = [
  "preferredName",
  "employeeId",
  "positionId",
  "stateId",
  "startDate",
  "endDate",
  "managerFrom",
  "teamName",
  "isManager",
  "nextChange",
];

export const notShown = "Someone not shown in People";

// A manager's name, found among the people given, or someone not shown when they are not among them.
export const managerName = (
  people: readonly Person[] | undefined,
  id: string,
): string => people?.find((one) => one.id === id)?.preferredName ?? notShown;

export const stateMeaning = (
  lists: readonly List[],
  stateId: string | null | undefined,
): string | null | undefined =>
  lists
    .find(({ builtIn }) => builtIn === "hiring-states")
    ?.choices.find(({ id }) => id === stateId)?.meaning;

export const rowName = rowCalled;

export const plannedHireName = (hire: Person, lists: readonly List[]) =>
  `the planned hire ${rowName(hire, lists)}`;

// A row as a notice or menu names it, telling a planned hire from a person.
export const noticeName = (row: Person, lists: readonly List[]) =>
  isHire(row) ? plannedHireName(row, lists) : row.preferredName;

// What a notice calls the rows being added: a person, a planned hire, people, planned hires, or
// both.
export function addedNames(requests: readonly RowRequest[]): string {
  const hires = requests.filter(isHire).length;
  if (requests.length === 1) {
    return hires === 1 ? "the planned hire" : "the person";
  }
  if (hires === 0) return "the people";
  return hires === requests.length
    ? "the planned hires"
    : "the people and planned hires";
}

// Two kinds of row counted apart, the second picked out by a test, such as people and planned
// hires: what one of each is called, and several.
export interface RowKinds {
  first: readonly [one: string, several: string];
  second: readonly [one: string, several: string];
}

export const peopleKinds: RowKinds = {
  first: ["person", "people"],
  second: ["planned hire", "planned hires"],
};

// What a row of a kind is called in words.
export const kindNoun = (kind: string): string =>
  (kind === hireKind ? peopleKinds.second : peopleKinds.first)[0];

interface Counts {
  first: number;
  second: number;
}

// A kind of row: how many of it some counts hold, and what so many are called.
interface Kind {
  of: (counts: Counts) => number;
  noun: (total: number) => string;
}

const kindsFor = ({ first, second }: RowKinds): readonly [Kind, Kind] => [
  {
    of: (counts) => counts.first,
    noun: (total) => (total === 1 ? first[0] : first[1]),
  },
  {
    of: (counts) => counts.second,
    noun: (total) => (total === 1 ? second[0] : second[1]),
  },
];

const people = kindsFor(peopleKinds);

const kindsOf = <Row>(
  rows: readonly Row[],
  isSecond: (row: Row) => boolean,
): Counts => {
  const second = rows.filter(isSecond).length;
  return { first: rows.length - second, second };
};

// The kinds to name: those some rows are, and, when none is, the one there is any of in all, the
// first when there are either or neither.
const named = (
  shown: Counts,
  all: Counts,
  [first, second]: readonly [Kind, Kind],
): Kind[] => {
  const kept = [first, second].filter((kind) => kind.of(shown) > 0);
  if (kept.length > 0) return kept;
  return all.first === 0 && all.second > 0 ? [second] : [first];
};

// How many of each kind to name some rows are, such as "150 people", or, given those shown, how
// many of all are shown, such as "3 of 150 people". The kind always named comes first even when no
// row is one.
const eachKind = <Row>(
  isSecond: (row: Row) => boolean,
  kinds: readonly [Kind, Kind],
  all: readonly Row[],
  shown?: readonly Row[],
  always?: Kind,
): { kind: Kind; words: string }[] => {
  const total = kindsOf(all, isSecond);
  const seen = shown === undefined ? total : kindsOf(shown, isSecond);
  const kept = named(seen, total, kinds);
  const listed =
    always === undefined || kept.includes(always) ? kept : [always, ...kept];
  return listed.map((kind) => {
    const whole = `${count(kind.of(total))} ${kind.noun(kind.of(total))}`;
    return {
      kind,
      words:
        shown === undefined ? whole : `${count(kind.of(seen))} of ${whole}`,
    };
  });
};

const wordsOf = (parts: readonly { words: string }[], between: string) =>
  parts.map(({ words }) => words).join(between);

// How many people some rows are, then how many planned hires, as peopleAndHires words them, such as
// "150 people" then " and 6 planned hires", or, given those shown, "3 of 150 people" then " and 1 of
// 6 planned hires". With people hidden, the people are named even when no row is one, as "0
// people", so what says they are hidden follows them.
export function peopleFirst<Row>(
  isPlanned: (row: Row) => boolean,
  rows: readonly Row[],
  peopleHidden = false,
  shown?: readonly Row[],
): { people: string; rest: string } {
  const [person] = people;
  const parts = eachKind(
    isPlanned,
    people,
    rows,
    shown,
    peopleHidden ? person : undefined,
  );
  const first = parts[0]?.kind === person ? parts[0].words : "";
  const joined = wordsOf(parts, " and ");
  return { people: first, rest: joined.slice(first.length) };
}

// How many of each kind some rows are, for Metrics and the count above a table, such as "150 people
// and 6 planned hires".
export const peopleAndHires =
  <Row>(isSecond: (row: Row) => boolean, nouns: RowKinds = peopleKinds) =>
  (rows: readonly Row[]): string =>
    wordsOf(eachKind(isSecond, kindsFor(nouns), rows), " and ");

// The same under a group's heading, such as "2 people, 1 planned hire", as a month's count names them.
export const peopleAndHiresInGroup =
  <Row>(isSecond: (row: Row) => boolean, nouns: RowKinds = peopleKinds) =>
  (rows: readonly Row[]): string =>
    wordsOf(eachKind(isSecond, kindsFor(nouns), rows), ", ");

// The month first, then how many of each kind it counts, or, while something narrows the rows, how
// many of each are shown out of all.
export function monthCount<Row>(
  month: string,
  isSecond: (row: Row) => boolean,
  all: readonly Row[],
  shown?: readonly Row[],
  nouns: RowKinds = peopleKinds,
): string {
  return `${month}: ${wordsOf(eachKind(isSecond, kindsFor(nouns), all, shown), ", ")}`;
}
