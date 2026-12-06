// SPDX-License-Identifier: Apache-2.0

// A person's coming manager, the first change of manager planned for a later day, shown in grey
// after today's manager, as a direct report not yet started shows when they start.

import type { Person } from "@fathom/shared";
import { Text } from "@mantine/core";
import { formatDay } from "./day-formats.ts";
import { notShown } from "./draft-details.tsx";

// The draft's names for a change to the coming manager, which marks the manager's cell as drafted.
export const comingKeys = ["comingManagerId", "comingFrom"];

// The coming manager in words, such as Ana Ruiz from Mar 1, 2027, or undefined with none coming.
export function comingWords(person: Person): string | undefined {
  if (person.comingFrom === undefined) return undefined;
  const who = person.comingManager?.preferredName ?? "No manager";
  return `${who} from ${formatDay(person.comingFrom)}`;
}

// A value to come, in grey after the value in force.
export function ComingText({ words }: { words: string | undefined }) {
  return (
    words !== undefined && (
      <Text component="span" fz="sm" c="dimmed" ml={8}>
        {words}
      </Text>
    )
  );
}

export function ComingManager({ person }: { person: Person }) {
  return <ComingText words={comingWords(person)} />;
}

// The coming manager live, before a draft that changes it, named among the people given.
export function liveComing(
  person: Person,
  people: readonly Person[],
): string | undefined {
  const live = person.draft?.live;
  if (typeof live?.comingFrom !== "string") return undefined;
  const id = live.comingManagerId;
  return comingWords({
    ...person,
    comingFrom: live.comingFrom,
    comingManager:
      typeof id === "string"
        ? {
            id,
            preferredName:
              people.find((one) => one.id === id)?.preferredName ?? notShown,
          }
        : null,
  });
}

// Today's manager and the coming one before a draft changing only the coming one, for its tip.
export function liveWithComing(
  person: Person,
  people: readonly Person[],
): string | undefined {
  const draft = person.draft;
  if (
    draft?.action !== "changed" ||
    draft.changed.includes("managerId") ||
    !draft.changed.includes("comingFrom")
  ) {
    return undefined;
  }
  return [
    person.manager?.preferredName ?? "No manager",
    liveComing(person, people),
  ]
    .filter((part) => part !== undefined)
    .join(", ");
}

// Room for a manager's name and a coming one with its whole day, unless their names are long.
export const comingWidestChars = 48;

// The room the coming manager takes after the manager's name, the margin included, as drafted or
// live, whichever is longer, since the live one shows in the Live row.
export const comingChars =
  (people: readonly Person[]) =>
  (person: Person): number => {
    const longest = Math.max(
      comingWords(person)?.length ?? 0,
      liveComing(person, people)?.length ?? 0,
    );
    return longest === 0 ? 0 : longest + 1;
  };
