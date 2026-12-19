// SPDX-License-Identifier: Apache-2.0

// Asking whether to discard what is being written before leaving it.

import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
} from "react";
import { composingWord } from "./composing.ts";
import { useRemovalQuestion } from "./removal-question.tsx";

export const newRecordQuestion = (thing: string) => ({
  title: `Discard the new ${thing}?`,
  keep: "Keep adding",
});

export const changesQuestion = (thing: string) => ({
  title: `Discard changes to the ${thing}?`,
  keep: "Keep editing",
});

export const noteQuestion = {
  title: "Discard changes to the note?",
  keep: "Keep writing",
};

export const messageQuestion = {
  title: "Discard the message?",
  keep: "Keep writing",
};

export const passwordQuestion = {
  title: "Discard the generated password?",
  keep: "Keep open",
};

// Asking whether to discard what is being written before leaving it: a note changed, a record being
// added that holds something, or a dialog's changes. Discard goes on; the keep button, such as Keep
// writing, or closing the question, stays.

export function useDiscardQuestion() {
  const question = useRemovalQuestion();
  const ask = (
    asked: { title: string; keep: string } | undefined,
    go: () => void,
    kept?: () => void,
  ) => {
    if (asked === undefined) go();
    else question.ask({ ...asked, action: "Discard" }, go, kept);
  };
  // Whether the question is showing, so a dialog under it leaves Esc to it.
  return { ask, dialog: question.dialog, asking: question.asking };
}

// Whether the form in a dialog differs from how it opened, as the form tells it, so leaving asks first.
export function useFormChanged() {
  const changed = useRef(false);
  const onChanged = useCallback((holds: boolean) => {
    changed.current = holds;
  }, []);
  return { changed, onChanged };
}

// Tells the dialog whether its form differs from how it opened, and that it holds nothing once gone,
// such as when the dialog moves on to what follows.
export function useTellsChanged(
  changed: boolean,
  onChanged: (changed: boolean) => void,
) {
  useEffect(() => {
    onChanged(changed);
    return () => {
      onChanged(false);
    };
  }, [onChanged, changed]);
}

// Esc in a dialog that asks before it's left, wherever focus is. The dialog's own Esc is turned off, so
// the question it may open doesn't take the same Esc as its own.
export function useEscapeLeaves({
  leave,
  busy,
  opened,
}: {
  leave: () => void;
  busy: boolean;
  // Whether the dialog is open, with no question over it.
  opened: boolean;
}) {
  const onPageKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key !== "Escape" || event.target !== document.body || busy) {
      return;
    }
    // The question this may open listens on the window too.
    event.stopImmediatePropagation();
    leave();
  });
  // A button turned off as it saves, or a click outside, leaves focus on the page, which the dialog
  // hears no key from. Listened for only while open, so the Esc that closes a question isn't heard too.
  useEffect(() => {
    if (!opened) return undefined;
    window.addEventListener("keydown", onPageKey, { capture: true });
    return () => {
      window.removeEventListener("keydown", onPageKey, { capture: true });
    };
  }, [opened]);
  return escapeLeaves(leave, busy);
}

// Esc pressed in the dialog leaves it, asking, unless something in it that is open, a drop-down list or
// a menu, takes it to close that alone, a field has used it already, a word is being composed, or the
// dialog is busy saving.
export const escapeLeaves =
  (leave: () => void, busy: boolean) => (event: KeyboardEvent) => {
    const inOpenList =
      event.target instanceof HTMLElement &&
      event.target.getAttribute("aria-expanded") === "true";
    if (
      event.key !== "Escape" ||
      busy ||
      inOpenList ||
      event.defaultPrevented ||
      composingWord(event)
    ) {
      return;
    }
    event.stopPropagation();
    leave();
  };
