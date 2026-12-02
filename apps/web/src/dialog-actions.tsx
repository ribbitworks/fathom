// SPDX-License-Identifier: Apache-2.0

// The buttons at the foot of a dialog that changes something, and what a dialog is open for, kept
// while its modal closes.

import { Alert, Button, Group } from "@mantine/core";
import { type ReactNode, useState } from "react";
import { describeProblem } from "./api.ts";
import { ReasonedButton, RightReasonLine } from "./turned-off.tsx";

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
  failure = "Fathom could not make this change. Try again in a moment.",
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
  return (
    <>
      {error && (
        <Alert color="red" role="alert">
          {describeProblem(error, failure)}
        </Alert>
      )}
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Group gap="xs">{others}</Group>
        {/* Buttons line up by their tops, so a reason line under one leaves the rest in place. */}
        <Group gap="xs" align="flex-start">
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
          <ReasonedButton
            type="submit"
            reason={turnedOff}
            align="end"
            Line={RightReasonLine}
            loading={pending}
            {...(removes ? { color: "red" } : {})}
          >
            {label}
          </ReasonedButton>
        </Group>
      </Group>
    </>
  );
}

// What a dialog is open for, such as the record it changes, and whether its modal is open. It stays
// set while the modal closes, so the dialog's content does not vanish mid-animation.
// A focusBack putting focus on the control with the identifier given, such as the button that
// opened a dialog, where by then its menu is gone or the button was busy.
export const focusOn = (id: string) => () => {
  document.getElementById(id)?.focus();
};

export function useDialogState<Subject>() {
  const [dialog, setDialog] = useState<Subject>();
  const [opened, setOpened] = useState(false);
  // Where focus goes once the dialog closes, when what opened it is gone, such as a menu's item.
  const [focusBack, setFocusBack] = useState<() => void>();
  return {
    dialog,
    opened,
    open: (next: Subject, whereBack?: () => void) => {
      setDialog(next);
      setFocusBack(() => whereBack);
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
    // Closes the dialog once its change is made, leaving focus to that change.
    finish: () => {
      setOpened(false);
    },
    // For the dialog's modal: whether it puts focus back where it was itself, as it does unless
    // focusBack does.
    returnFocus: focusBack === undefined,
    // Lets go of what the dialog was open for, once closed, such as a password never to be kept.
    forget: () => {
      setDialog(undefined);
    },
  };
}
