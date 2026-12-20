// SPDX-License-Identifier: Apache-2.0

// A discussion's message as it reads, and as its author edits it, and the form a message is written
// in, whether posted or edited.

import { type Message, messageNeeded, messageProblem } from "@fathom/shared";
import { Button, Group, Menu, Stack, Text } from "@mantine/core";
import { type ReactNode, useEffect, useRef } from "react";
import { formatMoment } from "./day-formats.ts";
import type { Subject } from "./discussions.ts";
import classes from "./discussion-panel.module.css";
import { focusWithInViewSoon, wholeInItsFrame } from "./focus.ts";
import { NoteView } from "./note-view.tsx";
import {
  type WritingSetup,
  useNoteWriter,
  writerBoxes,
} from "./note-writer.tsx";
import { PanelMoreMenu } from "./panel-menu.tsx";
import { actionsFor } from "./row-controls.tsx";
import { removingColour } from "./theme.ts";

const buttonsId = (formId: string) => `${formId}-buttons`;

// Puts focus in a form opened or refused, with its buttons in view.
export const focusForm = (formId: string) => {
  focusWithInViewSoon(writerBoxes(formId), buttonsId(formId));
};

// A message being written: the editor, its refusal under it, and Cancel and the button that sends
// it. An empty message is refused here; the server's refusal stays until it is sent again.
export function MessageForm({
  id,
  note,
  setup,
  action,
  sending,
  problem,
  onProblem,
  onSend,
  onCancel,
  onChanged,
}: {
  // Where focus goes in the editor.
  id: string;
  note: string;
  setup: WritingSetup;
  // The sending button's words, such as Post.
  action: string;
  sending: boolean;
  problem: string | undefined;
  onProblem: (problem: string | undefined) => void;
  onSend: (body: string) => void;
  onCancel: () => void;
  // Whether what is written differs from what the form opened with.
  onChanged: (changed: boolean) => void;
}) {
  const send = () => {
    if (sending) return;
    const body = current();
    const found = droppedLink() ?? messageProblem(body);
    onProblem(found);
    if (found === undefined) onSend(body);
    else focusForm(id);
  };
  const { writer, current, droppedLink, changed, empty, view } = useNoteWriter({
    id,
    note,
    setup,
    onSubmit: send,
    onEmptyEscape: onCancel,
    onRefused: onProblem,
    refused: problem !== undefined,
  });
  // Message needed goes once words are typed, whether the form opened empty or was emptied. The
  // refusal is the form's owner's, so it is taken away after drawing, never while drawing.
  const wasEmpty = useRef(empty);
  useEffect(() => {
    if (wasEmpty.current && !empty && problem === messageNeeded)
      onProblem(undefined);
    wasEmpty.current = empty;
  }, [empty, problem, onProblem]);
  useEffect(() => {
    onChanged(changed);
  }, [changed, onChanged]);
  // A refusal shown over the buttons pushes them down, so they're brought back into view, as one
  // that moves no focus, such as a message that couldn't be posted, needs too.
  useEffect(() => {
    if (problem !== undefined)
      wholeInItsFrame(document.getElementById(buttonsId(id)));
  }, [problem, id]);
  // Switching between the editor and the Markdown draws the other box, the panel losing its place,
  // so the buttons are brought back into view, as after a refusal.
  const shownView = useRef(view);
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    wholeInItsFrame(document.getElementById(buttonsId(id)));
  }, [view, id]);
  // A form closed by its panel, rather than by its buttons, leaves nothing being written.
  useEffect(
    () => () => {
      onChanged(false);
    },
    [onChanged],
  );
  return (
    <Stack gap="xs" className={classes.writing}>
      {writer}
      {problem !== undefined && (
        <Text fz="sm" c="red" role="alert">
          {problem}
        </Text>
      )}
      <Group id={buttonsId(id)} justify="flex-end" gap="xs">
        <Button variant="default" disabled={sending} onClick={onCancel}>
          Cancel
        </Button>
        <Button loading={sending} onClick={send}>
          {action}
        </Button>
      </Group>
    </Stack>
  );
}

export const messageElementId = (messageId: string) => `message-${messageId}`;

// The ⋯ of the reader's own message, which focus goes back to once it is edited.
export const messageMenuId = (id: string) => `message-menu-${id}`;

// What a message's ⋯ is read aloud as, telling the reader's messages apart by when each was posted.
const messageActions = (message: Message) =>
  actionsFor(`message at ${formatMoment(message.postedAt)}`);

// A message under its author and time, with Message deleted in its place once deleted. The reader's
// own message has a ⋯ with Edit message and Delete message…; while edited, it is the editor given.
export function MessageItem({
  message,
  subject,
  editor,
  onEdit,
  onDelete,
}: {
  message: Message;
  subject: Subject;
  editor: ReactNode;
  // Given the words to edit.
  onEdit: (body: string) => void;
  onDelete: () => void;
}) {
  const { body } = message;
  const deleted = body === null;
  return (
    <li id={messageElementId(message.id)} className={classes.message}>
      <div className={classes.head}>
        <Text span fz="sm" className={classes.author}>
          {message.authorName}
        </Text>
        <Text span fz="xs" c="dimmed">
          <time dateTime={message.postedAt}>
            {formatMoment(message.postedAt)}
          </time>
          {message.editedAt !== null && !deleted && ", edited"}
        </Text>
        {message.own && body !== null && editor === undefined && (
          <span className={classes.more}>
            <PanelMoreMenu
              label={messageActions(message)}
              id={messageMenuId(message.id)}
            >
              <Menu.Item
                onClick={() => {
                  onEdit(body);
                }}
              >
                Edit message
              </Menu.Item>
              <Menu.Item color={removingColour} onClick={onDelete}>
                Delete message…
              </Menu.Item>
            </PanelMoreMenu>
          </span>
        )}
      </div>
      {editor ??
        (message.body === null ? (
          <Text fz="sm" c="dimmed" fs="italic">
            Message deleted
          </Text>
        ) : (
          <NoteView note={message.body} mentionsOf={subject} />
        ))}
    </li>
  );
}
