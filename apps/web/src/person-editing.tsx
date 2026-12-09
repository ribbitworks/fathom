// SPDX-License-Identifier: Apache-2.0

// What changing a person or planned hire needs beyond any record's editing: its notes and discussion,
// each in a panel of its own under the details, and which person the address names.

import { freshFor } from "./api.ts";
import type { ClassAccess, Person } from "@fathom/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  type NoteContext,
  type NoteOpening,
  useNoteEditing,
} from "./note-editing.tsx";
import { useDiscussionOpening } from "./discussion-opening.tsx";
import { isPending } from "./grid-drafts.ts";
import { useOpenOnce } from "./new-form.ts";
import { peopleQuery } from "./people.ts";
import type { RowChange } from "./people-rows.ts";
import {
  type SaveChange as RecordSaveChange,
  useRecordEditing,
} from "./record-editing.tsx";

export const personPanelId = "person-panel";
export const personPanelTitleId = "person-panel-title";

export type SaveChange = RecordSaveChange<Person, RowChange>;
export type EditingContext = NoteContext<Person, RowChange>;

const titleOfDetails = `${personPanelId}-title`;

export const usePersonNotes = () => useNoteEditing(titleOfDetails);

export const usePersonDiscussion = (access: ClassAccess) =>
  useDiscussionOpening(access, titleOfDetails);

export const usePersonEditing = (notes: NoteOpening) =>
  useRecordEditing<Person, RowChange, EditingContext>(notes);

// The person an Employee ID names, matched whatever its letters' case.
export const namedBy = (
  people: readonly Person[] | undefined,
  employeeId: string | undefined,
): Person | undefined =>
  people?.find(
    (person) => person.employeeId.toLowerCase() === employeeId?.toLowerCase(),
  );

// Today's people, while another day is shown: to judge a change from it by the line today, to
// show someone open who has left by then, and to name someone open not yet employed then, whose
// timeline still follows them.
export const useTodaysPeople = ({
  day,
  changesFrom,
  people,
  open,
}: {
  day: string | undefined;
  changesFrom: string | undefined;
  people: readonly Person[] | undefined;
  open: string | undefined;
}) =>
  useQuery({
    ...peopleQuery,
    staleTime: freshFor,
    enabled:
      day !== undefined &&
      (changesFrom !== undefined ||
        (people !== undefined &&
          open !== undefined &&
          namedBy(people, open) === undefined)),
  });

// Fathom's own ID for the record the address names by its ID, kept while that ID changes and the
// address has not yet followed it, so what is open for the record stays open.
export function useShownId(
  open: string | undefined,
  people: readonly Person[] | undefined,
): string | undefined {
  const [followed, setFollowed] = useState<{ open: string; id: string }>();
  const named = namedBy(people, open);
  if (
    open !== undefined &&
    named !== undefined &&
    (followed === undefined ||
      followed.id !== named.id ||
      followed.open !== open)
  ) {
    setFollowed({ open, id: named.id });
  }
  if (named !== undefined) return named.id;
  return followed !== undefined && followed.open === open
    ? followed.id
    : undefined;
}

// Opens a person's details once the people list them as saved, given which person.
export function useOpenOnceListed(
  people: readonly Person[] | undefined,
  onOpen: ((employeeId: string, replace: boolean) => void) | undefined,
): (wanted: (person: Person) => boolean) => void {
  const [wanted, setWanted] = useState<(person: Person) => boolean>();
  const listed =
    wanted === undefined
      ? undefined
      : people?.find((one) => wanted(one) && !isPending(one));
  useOpenOnce(listed?.employeeId, (employeeId) => {
    setWanted(undefined);
    onOpen?.(employeeId, true);
  });
  return (match) => {
    setWanted(() => match);
  };
}
