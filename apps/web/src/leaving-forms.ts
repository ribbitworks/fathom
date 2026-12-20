// SPDX-License-Identifier: Apache-2.0

// A page's forms, such as a New form or a message being written, held in the register of unsaved
// work, and the page's two ways of going on: within the page, or to another page or tab.

import { noteQuestion, type useDiscardQuestion } from "./discard-question.tsx";
import type { NoteEditing } from "./note-editing.tsx";
import { useUnsavedWork } from "./unsaved-work.tsx";

// A form the page may close to go on, such as a New form stacked under a record's details.
export interface LeftForm {
  saving: boolean;
  // What to ask before giving up what it holds, if anything is entered.
  question: { title: string; keep: string } | undefined;
  close: () => void;
}

const questionOf = (forms: readonly LeftForm[]) =>
  forms.find(({ question }) => question !== undefined)?.question;

// Nothing goes on while a form is saving.
export function useLeavingForms(
  forms: readonly LeftForm[],
  notes: Pick<NoteEditing, "changing" | "discard">,
  ask: ReturnType<typeof useDiscardQuestion>["ask"],
) {
  const closeForms = () => {
    for (const form of forms) form.close();
  };
  useUnsavedWork({
    // Read as the page is left, since a message being written draws nothing. A form saving has had
    // Add chosen, and its record shows already, so leaving loses nothing of it.
    get question() {
      return questionOf(forms.filter((form) => !form.saving));
    },
    discard: () => {
      for (const form of forms) if (!form.saving) form.close();
    },
  });
  const saving = () => forms.some((form) => form.saving);
  return {
    // Showing something else on the page gives up its forms and a note being changed, asking first,
    // and keeps a table's new row, which still shows.
    leave: (go: () => void) => {
      if (saving()) return;
      ask(
        questionOf(forms) ?? (notes.changing ? noteQuestion : undefined),
        () => {
          notes.discard();
          closeForms();
          go();
        },
      );
    },
    // Another page or tab is asked about once by the register, with all else held, as the address
    // changes, so this closes only what holds nothing.
    leavePlace: (go: () => void) => {
      if (saving()) return;
      if (!notes.changing) notes.discard();
      for (const form of forms) if (form.question === undefined) form.close();
      go();
    },
  };
}
