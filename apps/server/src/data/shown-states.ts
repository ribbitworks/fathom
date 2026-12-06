// SPDX-License-Identifier: Apache-2.0

// The hiring state a reader is shown for a person, and when a draft changes it. Part of the data
// access layer.

import type { Recorded } from "./draft-records.ts";

// A person's state on a day, as their end date gives it.
export type StateOf = (person: Recorded, day: string) => string;

interface Reading {
  stateOf: StateOf;
  seesDates: boolean;
  day: string;
}

// A person's state as a reader sees it: from the end date they see, the live one for a reader who
// doesn't see dates, so a drafted end date reveals nothing to them.
export const shownStateOf = (
  person: Recorded,
  before: Recorded | undefined,
  { stateOf, seesDates, day }: Reading,
): string =>
  stateOf(
    { ...person, endDate: (seesDates ? person : (before ?? person)).endDate },
    day,
  );

// The fields a draft changes, with State among them when a drafted end date changes the state the
// reader sees, so the live row shows its own.
export function withStateMoved(
  fields: readonly string[],
  before: Recorded | undefined,
  after: Recorded | undefined,
  reading: Reading,
): readonly string[] {
  if (before === undefined || after === undefined || fields.includes("stateId"))
    return fields;
  const shown = (person: Recorded) => shownStateOf(person, before, reading);
  return shown(after) === shown(before) ? fields : [...fields, "stateId"];
}
