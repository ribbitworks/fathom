// SPDX-License-Identifier: Apache-2.0

// Every dialog: its modal, where focus starts and goes back to, the buttons at the foot of one that
// changes something, and what it is open for, kept while its modal closes.

import { modalOverPage } from "./saving.ts";
import {
  Alert,
  Button,
  Group,
  Modal,
  type ModalProps,
  Stack,
} from "@mantine/core";
import { type ReactNode, useState } from "react";
import { changeFailed } from "./api.ts";
import { focusFoundSoon, focusOrigin, trapsFirst } from "./focus.ts";
import { focusTableOrHeading, tableCellOrHeading } from "./grid-row.tsx";
import { Problem } from "./named-words.tsx";
import { reasonGap, RightReasonLine, useTurnedOff } from "./turned-off.tsx";

// What a question says of a change it asks about that has no Undo.
export const noUndo = "This can't be undone.";

export function DialogActions({
  error,
  pending,
  label,
  onCancel,
  others,
  beforeCancel,
  removes = false,
  cancelFocused = false,
  cancel = "Cancel",
  failure = changeFailed,
  turnedOff,
}: {
  error: Error | null;
  pending: boolean;
  label: string;
  onCancel: () => void;
  others?: ReactNode;
  // Other actions beside Cancel, for those that undo what the dialog has changed so far.
  beforeCancel?: ReactNode;
  // Whether the change deletes or deactivates something, which is shown in red.
  removes?: boolean;
  // Whether Cancel takes focus as the dialog opens, for a question whose action can't be taken
  // back at once, so Enter alone never takes it.
  cancelFocused?: boolean;
  // The cancel button's words, where they say what is kept, such as Keep adding.
  cancel?: string;
  // What a failure says when the server gives no reason, for a dialog that changes nothing.
  failure?: string;
  // Why the change can't be made yet, under its button, which is turned off until it can.
  turnedOff?: string | undefined;
}) {
  const { control, line } = useTurnedOff(turnedOff, RightReasonLine);
  return (
    <>
      {error && (
        <Alert color="red" role="alert">
          <Problem error={error} fallback={failure} />
        </Alert>
      )}
      <Stack gap={reasonGap}>
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Group gap="xs">{others}</Group>
          {/* Whole, so a long reason beside them, such as one under a turned-off Remove, wraps instead. */}
          <Group gap="xs" wrap="nowrap" flex="none">
            {beforeCancel}
            <Button
              variant="default"
              disabled={pending}
              {...(cancelFocused ? { "data-autofocus": true } : {})}
              onClick={() => {
                onCancel();
              }}
            >
              {cancel}
            </Button>
            <Button
              type="submit"
              loading={pending}
              {...(removes ? { color: "red" } : {})}
              {...control}
            >
              {label}
            </Button>
          </Group>
        </Group>
        {/* Under all the buttons, so however long it is, they keep their places. */}
        {line}
      </Stack>
    </>
  );
}

const fieldSelector =
  'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), select:not(:disabled)';
const controlSelector = 'button:not(:disabled), a[href], [tabindex="0"]';

// Has the dialog's focus start on its first field, or else its first control, unless one of its own
// asks for it, never on its ×, which comes first. Marked as the dialog draws, before its focus trap
// looks for where to start.
function startsFocus(marker: HTMLElement | null) {
  const body = marker?.parentElement;
  if (body == null || body.querySelector(`[${trapsFirst}]`) !== null) return;
  const first = () =>
    body.querySelector<HTMLElement>(fieldSelector) ??
    body.querySelector<HTMLElement>(controlSelector);
  const found = first();
  if (found !== null) {
    found.setAttribute(trapsFirst, "");
    return;
  }
  // Content still loading leaves the trap only the ×, which holds nothing to keep: focus moves to
  // the first field once drawn, unless the dialog has closed meanwhile.
  const observer = new MutationObserver(() => {
    const drawn = first();
    if (drawn === null) return;
    observer.disconnect();
    // Drawn before the trap looks, the trap focuses it too.
    drawn.setAttribute(trapsFirst, "");
    const focusInDialog = [...document.querySelectorAll(modalOverPage)].some(
      (modal) => modal.contains(body) && modal.contains(document.activeElement),
    );
    if (focusInDialog) drawn.focus();
  });
  observer.observe(body, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
  };
}

// A dialog: Mantine's modal, which can't be closed while busy, and whose focus starts on its first
// field. Where focus goes back as it closes is useDialogState's.
export function AppDialog({
  busy = false,
  children,
  ...modal
}: ModalProps & { busy?: boolean }) {
  return (
    <Modal
      closeOnEscape={!busy}
      closeOnClickOutside={!busy}
      withCloseButton={!busy}
      {...modal}
    >
      <span ref={startsFocus} hidden />
      {children}
    </Modal>
  );
}

// Where focus goes back to once a dialog closes: where it was opened from, found again. A menu
// opened by a right-click has no control to go back to, so focus goes to the table's active cell,
// which that click made, unless the dialog was opened over another, which keeps it as before.
function focusBackFrom(
  origin: () => HTMLElement | undefined,
): (() => void) | undefined {
  const opener = origin();
  if (opener !== undefined && opener.closest('[aria-hidden="true"]') === null) {
    return () => {
      focusFoundSoon(origin, tableCellOrHeading);
    };
  }
  return document.querySelector(modalOverPage) === null
    ? focusTableOrHeading
    : undefined;
}

// What a dialog is open for and whether its modal is open, kept while the modal closes so its content
// does not vanish mid-animation, and where focus goes back once it has closed.
export function useDialogState<Subject>() {
  const [dialog, setDialog] = useState<Subject>();
  const [opened, setOpened] = useState(false);
  const [focusBack, setFocusBack] = useState<() => void>();
  const [returnsItself, setReturnsItself] = useState(false);
  return {
    dialog,
    opened,
    open: (next: Subject, whereBack?: () => void) => {
      const back = whereBack ?? focusBackFrom(focusOrigin());
      setDialog(next);
      setFocusBack(() => back);
      setReturnsItself(back === undefined);
      setOpened(true);
    },
    // Moves the open dialog on to what follows, such as a new password after resetting it, keeping
    // where focus goes back to once it closes.
    next: (following: Subject) => {
      setDialog(following);
    },
    // Closes the dialog, putting focus back where focusBack says, from a dialog still open.
    close: () => {
      setOpened(false);
      if (opened) focusBack?.();
    },
    // Closes the dialog once its change is made, putting focus on what the change made, where the
    // caller says, or else back on what had it, if still there, for the change to move on from.
    finish: (made?: () => void) => {
      setOpened(false);
      setReturnsItself(made === undefined);
      if (opened) made?.();
    },
    // For the dialog's modal: whether it puts focus back where it was itself.
    returnFocus: returnsItself,
    // Lets go of what the dialog was open for, once closed, such as a password never to be kept.
    forget: () => {
      setDialog(undefined);
    },
  };
}
