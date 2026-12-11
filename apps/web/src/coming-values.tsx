// SPDX-License-Identifier: Apache-2.0

// A person's coming Position, Has reports and values in columns that change over time, the first
// planned for a later day, for their columns.

import {
  type Choice,
  columnOfComing,
  comingDayField,
  comingValueField,
  type HeldColumnValues,
  type Person,
} from "@fathom/shared";
import { ComingText } from "./coming-manager.tsx";
import { formatDay } from "./day-formats.ts";
import { heldValues } from "./draft-details.tsx";
import { isEmpty, neverEmpty, shown } from "./grid-columns.tsx";
import type { Column } from "./people-grid.tsx";
import type { CellValue } from "./table-view.ts";

// A dated detail's value, such as a cell's or Has reports.
type DetailValue = CellValue | boolean;

// A dated detail's coming value as a person holds it, live or drafted.
interface Coming {
  value: DetailValue | null | undefined;
  from: string | null | undefined;
}

type Held = Person | NonNullable<Person["draft"]>["live"] | undefined;

// The coming value of a detail, as drafted or as live beside a draft changing it.
const comingPosition = (held: Held): Coming => ({
  value: held?.comingPositionId,
  from: held?.comingPositionFrom,
});

const comingMark = (held: Held): Coming => ({
  value: held?.comingIsManager,
  from: held?.comingIsManagerFrom,
});

interface Detail {
  key: string;
  // The draft's names for a change to the coming value, which mark the cell as drafted.
  keys: readonly string[];
  coming: (held: Held) => Coming;
  // A value in words, such as a Position's name or Yes.
  words: (value: DetailValue, choices: readonly Choice[]) => string;
  // Today's value of a person, as held.
  today: (person: Person) => DetailValue | undefined;
}

const details: Detail[] = [
  {
    key: "positionId",
    keys: ["comingPositionId", "comingPositionFrom"],
    coming: comingPosition,
    words: (value, choices) =>
      choices.find(({ id }) => id === value)?.label ?? "A position not shown",
    today: ({ positionId }) => positionId,
  },
  {
    key: "isManager",
    keys: ["comingIsManager", "comingIsManagerFrom"],
    coming: comingMark,
    words: (value) => (value === true ? "Yes" : "No"),
    today: ({ isManager }) => isManager === true,
  },
];

// The draft's names for changes to every coming value but a column's.
const comingValueKeys = details.flatMap(({ keys }) => keys);

// The draft's names for changes to a column's coming value and its day.
const comingColumnKeys = (key: string) => [
  comingValueField(key),
  comingDayField(key),
];

export const isComingKey = (key: string) =>
  comingValueKeys.includes(key) || columnOfComing(key) !== null;

// Values held apart from a person, such as those coming, as a person holding them, for a column to
// read.
const heldPerson = (held: HeldColumnValues | undefined): Person => ({
  ...({} as Person),
  ...heldValues(held),
});

// Whether a column's value is empty, which a tick box's never is: it says No.
const emptyIn = (column: Column, value: CellValue | null) =>
  value === null || (!neverEmpty(column) && isEmpty(value));

// Added columns' values held apart from a person, such as a timeline's, in words: null for an empty
// value, and none for one that can't be read, from a column not among those given or records not
// read. The columns are built once, when first asked for.
export interface HeldWords {
  (id: string, held: HeldColumnValues): string | null | undefined;
  // A column's name as the page shows it, such as a drafted rename; none for one not among those
  // given.
  columnName?: (id: string) => string | undefined;
}

export function heldWords(columns: () => readonly Column[]): HeldWords {
  let built: readonly Column[] | undefined;
  const columnOf = (id: string) => {
    built ??= columns();
    return built.find(({ key }) => key === id);
  };
  const words = (id: string, held: HeldColumnValues) => {
    const column = columnOf(id);
    if (column === undefined) return undefined;
    const value = column.value(heldPerson(held));
    if (emptyIn(column, value)) return null;
    const inWords = shown(column, value);
    return inWords === "" ? undefined : inWords;
  };
  return Object.assign(words, {
    columnName: (id: string) => columnOf(id)?.field?.name,
  });
}

// A column that changes over time as a dated detail, its coming value held in the maps a person's
// own values are in.
const columnDetail = (column: Column): Detail => ({
  key: column.key,
  keys: comingColumnKeys(column.key),
  coming: (held) => {
    const from = held?.comingValuesFrom?.[column.key];
    return {
      // A column emptied from a later day has no value from then, said as None.
      value:
        from === undefined
          ? undefined
          : (column.value(heldPerson(held?.comingValues)) ?? ""),
      from,
    };
  },
  // A value is always a cell's here.
  words: (value) =>
    emptyIn(column, value as CellValue)
      ? "None"
      : shown(column, value as CellValue),
  today: (person) => column.value(person),
});

const detailOf = (column: Column): Detail | undefined =>
  details.find(({ key }) => key === column.key) ??
  (column.field?.dated === true ? columnDetail(column) : undefined);

// A coming value in words, such as Senior Engineer from Mar 1, 2027, or undefined with none coming.
function inWords(
  detail: Detail,
  { value, from }: Coming,
  choices: readonly Choice[],
): string | undefined {
  if (typeof from !== "string" || value === null || value === undefined) {
    return undefined;
  }
  return `${detail.words(value, choices)} from ${formatDay(from)}`;
}

// A column of a dated detail with its coming value: in grey after the value in the person's details,
// never in a table's cells, a draft changing only the coming value marking the cell and leaving
// today's value live, and the tip of that draft naming today's value and the coming one before it.
export function withComingValue(column: Column): Column {
  const detail = detailOf(column);
  if (detail === undefined) return column;
  const drafted = (person: Person) =>
    inWords(detail, detail.coming(person), column.choices);
  const live = (person: Person) =>
    inWords(detail, detail.coming(person.draft?.live), column.choices);
  const comingOnly = (person: Person) =>
    person.draft?.action === "changed" &&
    !person.draft.changed.includes(detail.key) &&
    detail.keys.some((key) => person.draft?.changed.includes(key) === true);
  return {
    ...column,
    changesWith: [detail.key, ...detail.keys],
    live: (draft, person) =>
      person !== undefined && comingOnly(person)
        ? column.value(person)
        : column.live(draft, person),
    detailFacts: (person) => <ComingText words={drafted(person)} />,
    liveWords: (person) => {
      if (!comingOnly(person)) return undefined;
      const now = detail.today(person);
      return [
        now === undefined ? undefined : detail.words(now, column.choices),
        live(person),
      ]
        .filter((part) => part !== undefined)
        .join(", ");
    },
  };
}
