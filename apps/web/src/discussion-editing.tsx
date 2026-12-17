// SPDX-License-Identifier: Apache-2.0

// The reader's own messages in a discussion, edited in place and deleted, each saved with Undo, by
// Cmd or Ctrl+Z and, for a deletion, in its notification.

import { type Discussion, type Message } from "@fathom/shared";
import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  changesQuestion,
  type useDiscardQuestion,
} from "./discard-question.tsx";
import {
  focusForm,
  MessageForm,
  messageElementId,
  messageMenuId,
} from "./discussion-message.tsx";
import {
  countsQuery,
  deleteMessage,
  discussionQuery,
  editMessage,
  type Subject,
  withMessage,
} from "./discussions.ts";
import { focusInViewSoon, focusSoon } from "./focus.ts";
import { messageInPlace } from "./note-writer.tsx";
import { useRemovalQuestion } from "./removal-question.tsx";
import { useSaving } from "./saving.ts";

const editorId = "discussion-edit";

// How a save of an edit ends, which the editor waits for, keeping what was typed until it is saved.
interface Ending {
  onSaved: () => void;
  onFailed: () => void;
  // Whether the refusal could show under the editor: false once it has closed.
  onRefused: (reason: string) => boolean;
}

// Saves the reader's edits and deletions, each shown at once. The clock gives an edit's time until
// the server's is read.
function useMessageChanges(subject: Subject, now: () => Date) {
  const saving = useSaving<InfiniteData<Discussion>>({
    queryKey: discussionQuery(subject).queryKey,
    removed: "The message is no longer there.",
    blocked: false,
    refreshes: [countsQuery(subject.kind).queryKey],
  });
  return {
    edit: (message: Message, body: string, ending: Ending) => {
      saving.save({
        next: (data) =>
          withMessage(data, message.id, (shown) => ({
            ...shown,
            body,
            editedAt: now().toISOString(),
          })),
        save: () => editMessage(message.id, body),
        failure: "Fathom could not save the message. Try again.",
        about: "body",
        onRefused: ({ reason }) => ending.onRefused(reason),
        onFailed: ending.onFailed,
        onSaved: (changeSetId, before) => {
          ending.onSaved();
          saving.undoable(changeSetId, before, messageMenuId(message.id));
        },
      });
    },
    remove: (message: Message) => {
      saving.save({
        next: (data) =>
          withMessage(data, message.id, (shown) => ({ ...shown, body: null })),
        save: () => deleteMessage(message.id),
        failure: "Fathom could not delete the message. Try again.",
        onSaved: (changeSetId, before) => {
          saving.done(
            "Deleted the message.",
            changeSetId,
            before,
            messageMenuId(message.id),
          );
        },
      });
    },
  };
}

// The reader's own message, edited in its place, saved with Save or Cmd or Ctrl+Enter. It stays
// open while it saves, and with the server's refusal under it.
function MessageEditor({
  subject,
  body,
  onChanged,
  onSave,
  onCancel,
}: {
  subject: Subject;
  // The words as they were before the edit.
  body: string;
  onChanged: (changed: boolean) => void;
  onSave: (body: string, ending: Ending) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string>();
  const [sending, setSending] = useState(false);
  return (
    <MessageForm
      id={editorId}
      note={body}
      setup={messageInPlace(subject, queryClient)}
      action="Save"
      sending={sending}
      problem={problem}
      onProblem={setProblem}
      onSend={(edited) => {
        setSending(true);
        onSave(edited, {
          onSaved: () => {
            setSending(false);
          },
          onFailed: () => {
            setSending(false);
          },
          onRefused: (reason) => {
            setProblem(reason);
            focusForm(editorId);
            return true;
          },
        });
      }}
      onCancel={onCancel}
      onChanged={onChanged}
    />
  );
}

// Which of the reader's messages is edited, and whether it holds changes, with its ⋯'s Edit message
// and Delete message…. Changes are asked about before another message is edited or the edit is
// cancelled. Once a message is deleted, focus goes where the panel says.
export function useMessageEditing({
  subject,
  question,
  onDeleted,
  now = () => new Date(),
}: {
  subject: Subject;
  question: ReturnType<typeof useDiscardQuestion>;
  onDeleted: () => void;
  now?: () => Date;
}) {
  // The message edited, and its words as they were.
  const [editing, setEditing] = useState<{ id: string; body: string }>();
  const [edited, setEdited] = useState(false);
  const removal = useRemovalQuestion();
  const changes = useMessageChanges(subject, now);
  const noteEdited = useCallback((changed: boolean) => {
    setEdited(changed);
  }, []);
  // The message whose editor is open, which an answer arriving after it closed, by Discard or by
  // editing another message, leaves alone: its refusal goes to a notification instead.
  const open = useRef<string>(undefined);
  useEffect(
    () => () => {
      open.current = undefined;
    },
    [],
  );
  const stopEditing = (id: string) => {
    if (open.current !== id) return;
    open.current = undefined;
    setEditing(undefined);
    focusSoon(messageMenuId(id));
  };
  const editAsked = edited ? changesQuestion("message") : undefined;
  return {
    editing: editing !== undefined,
    edited,
    dialog: removal.dialog,
    editorOf: (message: Message): ReactNode =>
      editing?.id === message.id ? (
        <MessageEditor
          subject={subject}
          body={editing.body}
          onChanged={noteEdited}
          onSave={(body, ending) => {
            if (body === editing.body) {
              stopEditing(message.id);
              return;
            }
            changes.edit(message, body, {
              ...ending,
              onSaved: () => {
                ending.onSaved();
                stopEditing(message.id);
              },
              onRefused: (reason) =>
                open.current === message.id && ending.onRefused(reason),
            });
          }}
          onCancel={() => {
            question.ask(editAsked, () => {
              stopEditing(message.id);
            });
          }}
        />
      ) : undefined,
    onEdit: (message: Message, body: string) => {
      question.ask(editAsked, () => {
        open.current = message.id;
        setEditing({ id: message.id, body });
        focusInViewSoon(editorId, messageElementId(message.id));
      });
    },
    onDelete: (message: Message) => {
      removal.ask(
        {
          title: "Delete the message?",
          detail: "The words stay in the change history.",
          action: "Delete",
        },
        () => {
          changes.remove(message);
          onDeleted();
        },
      );
    },
  };
}
