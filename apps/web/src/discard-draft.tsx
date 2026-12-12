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
import { focusFoundSoon } from "./focus.ts";
import { tableCellOrHeading } from "./grid-row.tsx";
import type { DraftLike } from "./draft-marks.ts";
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
  draft: Pick<DraftLike, "unpublished"> | undefined,
  asked: DiscardAsked,
  discard: () => void,
) => void;

// Moves focus once the question about the discard just asked for is answered, rather than while it
// is open, since it keeps focus until then: told whether the draft was discarded.
export type AfterDiscardAsked = (move: (discarded: boolean) => void) => void;

const DiscardDraftContext = createContext<{
  ask: AskDiscard;
  after: AfterDiscardAsked;
}>({
  ask: (_draft, _asked, discard) => {
    discard();
  },
  after: (move) => {
    move(true);
  },
});

export const useAskDiscard = () => useContext(DiscardDraftContext).ask;

export const useAfterDiscardAsked = () => useContext(DiscardDraftContext).after;

// The draft a discard is about, in the words its question and its notification share.
export const draftSubject = (name: string, adding: boolean): string =>
  adding ? `the draft adding ${name}` : `the draft of ${name}`;

export const discardedWords = (subject: string): string =>
  `Discarded ${subject}.`;

interface Asking extends DiscardAsked {
  discard: () => void;
}

// Where focus goes back to once the question closes, as it would from the menu had nothing been
// asked: the ⋯ or cell whose menu asked it, since the menu's item is gone by then. It is found again
// by its identifier or name, as the row may be drawn anew once its draft is discarded, and where it
// went with the draft, focus goes to the table or the page's heading.
function askedFrom(): (() => HTMLElement | undefined) | undefined {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return undefined;
  const menu = active.closest('[role="menu"]');
  const opener =
    menu === null || menu.id === ""
      ? active
      : (document.querySelector<HTMLElement>(`[aria-controls="${menu.id}"]`) ??
        active);
  const { id } = opener;
  const name = opener.getAttribute("aria-label");
  return () => {
    if (opener.isConnected) return opener;
    const again =
      id === ""
        ? name === null
          ? null
          : document.querySelector<HTMLElement>(
              `[aria-label="${CSS.escape(name)}"]`,
            )
        : document.getElementById(id);
    return again ?? undefined;
  };
}

export function DiscardDraftProvider({ children }: { children: ReactNode }) {
  const question = useDialogState<Asking>();
  // Where focus goes once the question just opened is answered, as the menu that asked says, or
  // else back where it was asked from.
  const asked = useRef<{
    from: (() => HTMLElement | undefined) | undefined;
    move?: (discarded: boolean) => void;
  }>(undefined);
  const asking: AskDiscard = (draft, subject, discard) => {
    if (draft?.unpublished === true) {
      discard();
      return;
    }
    asked.current = { from: askedFrom() };
    question.open({ ...subject, discard });
  };
  const after: AfterDiscardAsked = (move) => {
    if (asked.current === undefined) move(true);
    else asked.current.move = move;
  };
  const answered = (discarded: boolean) => {
    const { from, move } = asked.current ?? {};
    asked.current = undefined;
    if (move !== undefined) move(discarded);
    else if (from !== undefined) focusFoundSoon(from, tableCellOrHeading);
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
