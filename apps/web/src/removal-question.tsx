// SPDX-License-Identifier: Apache-2.0

// Asking before a change that takes much away at once, such as removing a page with its rows or
// discarding what was typed: the button keeping it, such as Cancel, and the change's own in red.

import { Stack, Text } from "@mantine/core";
import { DialogActions, useDialogState, AppDialog } from "./dialog-actions.tsx";
import classes from "./removal-question.module.css";

export interface RemovalQuestion {
  title: string;
  // What else to know before choosing, such as that the removal can't be undone.
  detail?: string;
  action: string;
  // What keeping it says, where not Cancel, such as Keep adding.
  keep?: string;
}

// Asks the question, then goes on, or calls kept once it's left.
export type AskRemoval = (
  question: RemovalQuestion,
  go: () => void,
  kept?: () => void,
) => void;

interface Removed {
  kind: string;
  name: string;
}

export const removalQuestion = ({ kind, name }: Removed): RemovalQuestion => ({
  title: `Remove the ${name} ${kind}?`,
  action: "Remove",
});

export const removedWords = ({ kind, name }: Removed) =>
  `Removed the ${name} ${kind}.`;

export function useRemovalQuestion() {
  const {
    dialog: asking,
    opened,
    open,
    close,
    finish,
    forget,
    returnFocus,
  } = useDialogState<RemovalQuestion & { go: () => void }>();
  // Removing goes on; otherwise, kept puts focus back where the question came from, where that
  // has gone, such as a menu's item.
  const ask: AskRemoval = (question, go, kept) => {
    open({ ...question, go }, kept);
  };
  const dialog = (
    <AppDialog
      opened={opened}
      onClose={close}
      returnFocus={returnFocus}
      onExitTransitionEnd={forget}
      title={asking?.title}
      size="sm"
      classNames={{ body: classes.body }}
      // Esc closes the question alone: the panel or dialog it was asked over hears it otherwise.
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
    >
      {asking && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            // Going on first, then closing, closes the question even where going on asks it again,
            // as leaving a dialog does.
            asking.go();
            finish();
          }}
        >
          <Stack gap="md">
            {asking.detail !== undefined && (
              <Text fz="sm">{asking.detail}</Text>
            )}
            <DialogActions
              error={null}
              pending={false}
              label={asking.action}
              removes
              cancelFocused
              {...(asking.keep === undefined ? {} : { cancel: asking.keep })}
              onCancel={close}
            />
          </Stack>
        </form>
      )}
    </AppDialog>
  );
  // Whether the question is showing, so Cmd+Z leaves the page alone meanwhile.
  return { ask, dialog, asking: opened };
}
