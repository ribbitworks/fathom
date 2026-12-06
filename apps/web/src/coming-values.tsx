// SPDX-License-Identifier: Apache-2.0

// A person's coming Position and Has reports, the first planned for a later day, shown in grey after
// today's value, as the coming manager is.

import type { Choice, Person } from "@fathom/shared";
import { ComingText, comingWidestChars } from "./coming-manager.tsx";
import { formatDay } from "./day-formats.ts";
import type { Column } from "./people-grid.tsx";

// A dated detail's coming value as a person holds it, live or drafted.
interface Coming {
  value: string | boolean | null | undefined;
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
  key: "positionId" | "isManager";
  // The draft's names for a change to the coming value, which mark the cell as drafted.
  keys: readonly string[];
  coming: typeof comingPosition;
  // A value in words, such as a Position's name or Yes.
  words: (value: string | boolean, choices: readonly Choice[]) => string;
  // Today's value of a person, as held.
  today: (person: Person) => string | boolean | undefined;
  // The room a cell keeps for a value to come, drafted after the table opens.
  room: number;
}

const details: Detail[] = [
  {
    key: "positionId",
    keys: ["comingPositionId", "comingPositionFrom"],
    coming: comingPosition,
    words: (value, choices) =>
      choices.find(({ id }) => id === value)?.label ?? "A position not shown",
    today: ({ positionId }) => positionId,
    room: comingWidestChars,
  },
  {
    key: "isManager",
    keys: ["comingIsManager", "comingIsManagerFrom"],
    coming: comingMark,
    words: (value) => (value === true ? "Yes" : "No"),
    today: ({ isManager }) => isManager === true,
    // A box, then Yes or No from a day.
    room: 24,
  },
];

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

// A column of a dated detail with its coming value: in grey after the value, with room for it, kept
// from the start for a reader who sees planned values, a
// draft changing only the coming value marking the cell and leaving today's value live, and the tip
// of that draft naming today's value and the coming one before it.
export function withComingValue(column: Column, roomKept = false): Column {
  const detail = details.find(({ key }) => key === column.key);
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
    facts: (person) => <ComingText words={drafted(person)} />,
    // The words and the margin before them, when either is shown.
    trailingChars: (person) => {
      const longest = Math.max(
        drafted(person)?.length ?? 0,
        live(person)?.length ?? 0,
      );
      return longest === 0 ? 0 : longest + 1;
    },
    widestChars: comingWidestChars,
    ...(roomKept ? { roomChars: detail.room } : {}),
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
