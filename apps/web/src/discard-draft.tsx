// SPDX-License-Identifier: Apache-2.0

// Asking before a submitted draft is discarded, which takes it away for everyone at once.

import {
  type ReactNode,
  createContext,
  useContext,
  useRef,
  useState,
} from "react";
import { useDialogState } from "./dialog-actions.tsx";
import { type DraftTarget, discardUndoable } from "./draft-targets.ts";
import { focusFoundSoon, focusOrigin, nowhere } from "./focus.ts";
import { type AddingDraft, discardRemoves } from "./grid-drafts.ts";
import { tableCellOrHeading } from "./grid-row.tsx";
import {
  type DiscardedDraft,
  discardedWords,
  discardsPrivately,
  draftSubject,
} from "./draft-marks.ts";
import { notifySuccess } from "./notices.tsx";
import { useSteady } from "./steady.ts";
import { DiscardChangesModal } from "./unpublished.tsx";

// The draft asked about, as its notification names it, such as "the draft of Mobile Approvals", and
// whether its discard can be undone.
export interface DiscardAsked {
  subject: string;
  undoable: boolean;
}

// Discards a draft, asking first where it is submitted, since that takes it away for everyone.
export type AskDiscard = (
  draft: DiscardedDraft,
  asked: DiscardAsked,
  discard: () => void,
) => void;

// Moves focus once the question about the discard just asked for is answered, rather than while it
// is open, since it keeps focus until then: told whether the draft was discarded.
export type AfterDiscardAsked = (move: (discarded: boolean) => void) => void;

const outsideProvider = (): never => {
  throw new Error("A discard is asked for outside DiscardDraftProvider");
};

const DiscardDraftContext = createContext<{
  ask: AskDiscard;
  after: AfterDiscardAsked;
}>({ ask: outsideProvider, after: outsideProvider });

export const useAskDiscard = () => useContext(DiscardDraftContext).ask;

export const useAfterDiscardAsked = () => useContext(DiscardDraftContext).after;

// Says a discard that can't be undone is made, once the server made one.
export function notifyDiscarded(
  subject: string,
  changeSetId: string | null,
): void {
  if (changeSetId !== null) notifySuccess(discardedWords(subject));
}

// A draft to discard, what it is a draft of, and its record's name, or the words naming the draft
// where a name alone doesn't.
export type DiscardOf = { draft: AddingDraft; target: DraftTarget } & (
  { name: string } | { subject: string }
);

// Saving a discard: the save itself, told its failure's words and what follows once it is saved,
// and, where the discard can be undone, saying it is done with its Undo.
export interface DiscardSaving<Before> {
  save: (
    failure: string,
    onSaved: (changeSetId: string | null, before: Before) => void,
  ) => void;
  done?: (words: string, changeSetId: string | null, before: Before) => void;
}

// Discards a record's draft as every page does: asking first where it is submitted, then saving it
// and saying it is done, with an Undo where the discard can be undone.
export function discardAsking<Before>(
  ask: AskDiscard,
  of: DiscardOf,
  { save, done }: DiscardSaving<Before>,
): void {
  const asked =
    "subject" in of
      ? of.subject
      : draftSubject(of.name, discardRemoves(of.draft));
  const undoable = discardUndoable(of.target);
  ask(of.draft, { subject: asked, undoable }, () => {
    save(`Fathom could not discard ${asked}.`, (changeSetId, before) => {
      if (undoable && done !== undefined) {
        done(discardedWords(asked), changeSetId, before);
      } else notifyDiscarded(asked, changeSetId);
    });
  });
}

interface Asking extends DiscardAsked {
  discard: () => void;
}

// Where focus goes once the question just opened is answered, as the menu that asked says, or else
// back where it was asked from.
interface Answering {
  asking: boolean;
  from: () => HTMLElement | undefined;
  move?: (discarded: boolean) => void;
}

const idle: Answering = { asking: false, from: nowhere };

export function DiscardDraftProvider({ children }: { children: ReactNode }) {
  const question = useDialogState<Asking>();
  const asked = useRef<Answering>(idle);
  const asking: AskDiscard = (draft, subject, discard) => {
    if (discardsPrivately(draft)) {
      discard();
      return;
    }
    asked.current = { asking: true, from: focusOrigin() };
    question.open({ ...subject, discard });
  };
  const after: AfterDiscardAsked = (move) => {
    if (asked.current.asking) asked.current.move = move;
    else move(true);
  };
  const answered = (discarded: boolean) => {
    const { from, move } = asked.current;
    asked.current = idle;
    if (move === undefined) focusFoundSoon(from, tableCellOrHeading);
    else move(discarded);
  };
  // The same while the page is shown, so the tables that offer it needn't be drawn again.
  const askDiscard = useSteady(asking);
  const afterAsked = useSteady(after);
  const [value] = useState(() => ({ ask: askDiscard, after: afterAsked }));
  const shown = question.dialog;
  return (
    <DiscardDraftContext.Provider value={value}>
      {children}
      <DiscardChangesModal
        opened={question.opened}
        returnFocus={false}
        what={shown?.subject ?? ""}
        pending={false}
        onCancel={() => {
          question.close();
          answered(false);
        }}
        onDiscard={() => {
          question.finish();
          shown?.discard();
          answered(true);
        }}
      >
        {shown?.undoable === true
          ? "The draft is discarded."
          : "The draft is discarded. This cannot be undone."}
      </DiscardChangesModal>
    </DiscardDraftContext.Provider>
  );
}
