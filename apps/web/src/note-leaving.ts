// SPDX-License-Identifier: Apache-2.0

// Leaving a note open from one of the shared table's cells for another record's details: one being
// changed is asked about first, and any other closes, so no note stands under another record's name.

import { useMemo, useSyncExternalStore } from "react";
import { askedAgain } from "./details-focus.ts";
import { noteQuestion, useDiscardQuestion } from "./discard-question.tsx";
import type { useGridState } from "./grid-selection.ts";
import type { GridRecord, RecordTable } from "./record-table.ts";
import { useSteady } from "./steady.ts";
import { useUnsavedWork } from "./unsaved-work.tsx";

export function useNoteLeaving<Rec extends GridRecord, Change, Request>(
  table: RecordTable<Rec, Change, Request>,
  state: Pick<
    ReturnType<typeof useGridState<Rec, Change>>,
    "panelOpen" | "noteChanged" | "setProblem" | "closeEditing"
  >,
) {
  const question = useDiscardQuestion();
  // Leaving the page or its tab asks about a note being changed too.
  const noteChanged = useSyncExternalStore(
    state.noteChanged.subscribe,
    state.noteChanged.get,
  );
  useUnsavedWork({
    question: noteChanged ? noteQuestion : undefined,
    discard: () => {
      state.setProblem(undefined);
      state.closeEditing();
    },
  });
  // Goes on to show something of a record, leaving any other record's note.
  const leavingNote = useSteady((recordId: string, go: () => void) => {
    const { panelOpen, noteChanged, setProblem, closeEditing } = state;
    if (panelOpen === undefined || panelOpen.row.record?.id === recordId) {
      go();
      return;
    }
    const askAgain = askedAgain();
    question.ask(noteChanged.get() ? noteQuestion : undefined, () => {
      setProblem(undefined);
      closeEditing();
      askAgain();
      go();
    });
  });
  // However the details are asked for, by a click, the keyboard or a menu.
  const asking = useMemo(() => {
    const { showDetails } = table;
    if (showDetails === undefined) return table;
    return {
      ...table,
      showDetails: (record: Rec) => {
        leavingNote(record.id, () => {
          showDetails(record);
        });
      },
    };
  }, [table, leavingNote]);
  return { table: asking, leavingNote, leavingQuestion: question.dialog };
}
