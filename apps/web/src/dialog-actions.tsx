// SPDX-License-Identifier: Apache-2.0

// The buttons at the foot of a dialog that changes something, and what a dialog is open for, kept
// while its modal closes.

import { Alert, Button, Group, Stack } from "@mantine/core";
import { type ReactNode, useState } from "react";
import { changeFailed } from "./api.ts";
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

// What a dialog is open for, such as the record it changes, and whether its modal is open. It stays
// set while the modal closes, so the dialog's content does not vanish mid-animation.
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
