// SPDX-License-Identifier: Apache-2.0

// People's rows less those who have left by the day shown, unless Show departed is on, the Org
// chart's Show departed item, and the rows shown as they are live, made from everyone.

import { leftBy, type Person, type Show } from "@fathom/shared";
import { useMemo } from "react";
import { livePeople, peopleAsShown } from "./people-live.ts";
import { namedBy } from "./person-editing.tsx";
import type { ViewChoice } from "./views-menu.tsx";
import { emptyView, type View } from "./table-view.ts";
import {
  hiddenUnlessShown,
  namedChoice,
  shownOffered,
} from "./view-choices.ts";

export const departedChoice = namedChoice("departed");

const departedWords = {
  choice: departedChoice,
  label: "Show departed",
  records: "Departed people",
};

// Show departed's Views menu item, given how many it adds, as the Org chart offers it.
export const departedOffered = (count: number, view: View): ViewChoice[] =>
  shownOffered({ ...departedWords, count, view });

// Who has left by a day, by their end dates as the Draft menu's choice shows them.
export const departedIds = (
  people: readonly Person[],
  show: Show,
  day: string,
): Set<string> =>
  new Set(
    peopleAsShown(people, show).flatMap((person) =>
      leftBy(person, day) ? [person.id] : [],
    ),
  );

// Someone who has left by another day, from today's people, so their details can show them there
// although the day lists only those employed then; nobody for a day not given or a person still
// employed, or not yet started, then.
export const departedOn = (
  todays: readonly Person[] | undefined,
  employeeId: string,
  day: string | undefined,
): Person | undefined => {
  const person = namedBy(todays, employeeId);
  return day !== undefined && person !== undefined && leftBy(person, day)
    ? person
    : undefined;
};

export function useShownPeople(
  people: readonly Person[],
  show: Show,
  day: string,
  view: View,
): { rows: Person[]; choices: ViewChoice[] } {
  // Kept while the choice is the same, so typing in the search draws no row again.
  const on = departedChoice.on(view);
  return useMemo(() => {
    const departed = departedIds(people, show, day);
    return hiddenUnlessShown({
      ...departedWords,
      rows: people,
      hidden: ({ id }) => departed.has(id),
      view: departedChoice.turned(emptyView, on),
    });
  }, [people, show, day, on]);
}

// Kept for each array of rows, as the grid asks for them several times a draw.
const liveMade = new WeakMap<readonly Person[], Person[]>();

// The rows shown as they are live, made from everyone, so a live manager who has left, whose row
// Show departed leaves out, is still named with their Left mark.
export function liveAmong(
  everyone: readonly Person[],
  records: readonly Person[],
): Person[] {
  const made = liveMade.get(records);
  if (made !== undefined) return made;
  // The records given stand in for the same people, so their own drafts are the ones undone. Most
  // are everyone's own, so everyone's live form, which is kept, serves unless one differs.
  const given = new Map(records.map((record) => [record.id, record]));
  const own = new Map(everyone.map((person) => [person.id, person]));
  const differs = records.some((record) => own.get(record.id) !== record);
  const live = livePeople(
    differs
      ? everyone.map((person) => given.get(person.id) ?? person)
      : everyone,
  ).filter(({ id }) => given.has(id));
  liveMade.set(records, live);
  return live;
}
