// SPDX-License-Identifier: Apache-2.0

// A record's discussion, in a panel stacked under its details: its messages, oldest first, and a
// message written in the shared editor and posted to it.

import { type Message, messageProblem, type Tier } from "@fathom/shared";
import { Alert, Button, Group, Loader, Stack, Text } from "@mantine/core";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { describeProblem } from "./api.ts";
import { formatMoment } from "./day-formats.ts";
import { messageQuestion, useDiscardQuestion } from "./discard-question.tsx";
import classes from "./discussion-panel.module.css";
import {
  countsQuery,
  discussionQuery,
  markRead,
  messagesOf,
  postMessage,
  type Subject,
} from "./discussions.ts";
import { focusSoon } from "./focus.ts";
import { NoteView } from "./note-view.tsx";
import { messageWriting, useNoteWriter } from "./note-writer.tsx";
import { SidePanelFrame, sidePanelScroll } from "./side-panel.tsx";
import { DraftedItem, MarkRow } from "./status-mark.tsx";

const noMessages: readonly Message[] = [];

export const discussionPanelId = "discussion-panel";
export const discussionTitleId = "discussion-title";
const addMessageId = "discussion-add";
const writerId = "discussion-message";

function MessageItem({ message }: { message: Message }) {
  return (
    <li className={classes.message}>
      <div className={classes.head}>
        <Text span fz="sm" className={classes.author}>
          {message.authorName}
        </Text>
        <Text span fz="xs" c="dimmed">
          <time dateTime={message.postedAt}>
            {formatMoment(message.postedAt)}
          </time>
          {message.editedAt !== null && message.body !== null && ", edited"}
        </Text>
      </div>
      {message.body === null ? (
        <Text fz="sm" c="dimmed" fs="italic">
          Message deleted
        </Text>
      ) : (
        <NoteView note={message.body} />
      )}
    </li>
  );
}

// The message being written, posted with Post or Cmd or Ctrl+Enter, the editor closing once it is.
function MessageWriter({
  subject,
  onChanged,
  onPosting,
  onPosted,
  onCancel,
}: {
  subject: Subject;
  onChanged: (changed: boolean) => void;
  onPosting: (posting: boolean) => void;
  onPosted: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string>();
  const post = useMutation({
    mutationFn: (body: string) => postMessage(subject, body),
    // The answer is the newest page, which the list starts again from, so no message is left out
    // between it and the older pages read before.
    onSuccess: (answer) => {
      queryClient.setQueryData(discussionQuery(subject).queryKey, {
        pages: [answer],
        pageParams: [null],
      });
      void queryClient.invalidateQueries(countsQuery(subject.kind));
    },
  });
  const send = () => {
    if (post.isPending) return;
    const body = current();
    const found = messageProblem(body);
    setProblem(found);
    if (found !== undefined) return;
    onPosting(true);
    post.mutate(body, {
      onSuccess: onPosted,
      onError: (error) => {
        setProblem(
          describeProblem(
            error,
            "Fathom could not post the message. Try again.",
          ),
        );
      },
      onSettled: () => {
        onPosting(false);
      },
    });
  };
  const { writer, current, changed } = useNoteWriter({
    id: writerId,
    note: "",
    setup: messageWriting,
    onSubmit: send,
    onEmptyEscape: onCancel,
  });
  useEffect(() => {
    onChanged(changed);
  }, [changed, onChanged]);
  // A writer closed by its panel, rather than by its buttons, leaves nothing being written.
  useEffect(
    () => () => {
      onChanged(false);
    },
    [onChanged],
  );
  return (
    <Stack gap="xs">
      {writer}
      {problem !== undefined && (
        <Text fz="sm" c="red" role="alert">
          {problem}
        </Text>
      )}
      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={onCancel}>
          Cancel
        </Button>
        <Button loading={post.isPending} onClick={send}>
          Post
        </Button>
      </Group>
    </Stack>
  );
}

// Marks the discussion read once its newest page shows messages new to the reader, up to the newest
// message shown.
function useMarkingRead(subject: Subject, newest: readonly Message[]) {
  const queryClient = useQueryClient();
  const marked = useRef<string>(undefined);
  const unread = newest.some(({ isNew }) => isNew)
    ? newest.at(-1)?.id
    : undefined;
  useEffect(() => {
    if (unread === undefined || marked.current === unread) return;
    marked.current = unread;
    markRead(subject, unread).then(
      () => queryClient.invalidateQueries(countsQuery(subject.kind)),
      // New counts are a guide, read again later, so a failure to mark them is left unsaid.
      () => undefined,
    );
  }, [unread, subject, queryClient]);
}

export function DiscussionPanel({
  subject,
  dataClass,
  narrow,
  onChanged,
  onPosting,
  onClose,
}: {
  subject: Subject;
  // The class its messages are kept in, marked before the title.
  dataClass: Tier;
  narrow: boolean;
  // Whether a message is being written, with words in it.
  onChanged: (changed: boolean) => void;
  onPosting: (posting: boolean) => void;
  onClose: () => void;
}) {
  const discussion = useInfiniteQuery(discussionQuery(subject));
  const messages = messagesOf(discussion.data);
  const newestId = messages.at(-1)?.id;
  useMarkingRead(subject, discussion.data?.pages[0]?.messages ?? noMessages);
  const [writing, setWriting] = useState(false);
  const [changed, setChanged] = useState(false);
  const question = useDiscardQuestion();
  const list = useRef<HTMLDivElement>(null);
  // Opens at the newest message, and moves to the newest posted, but stays put as earlier ones load.
  useEffect(() => {
    if (newestId === undefined || list.current === null) return;
    list.current.scrollTop = list.current.scrollHeight;
  }, [newestId]);
  const noteChanged = (now: boolean) => {
    setChanged(now);
    onChanged(now);
  };
  const stopWriting = () => {
    setWriting(false);
    focusSoon(addMessageId);
  };
  const asked = (go: () => void) => {
    question.ask(changed ? messageQuestion : undefined, go);
  };
  return (
    <SidePanelFrame
      id={discussionPanelId}
      titleId={discussionTitleId}
      title="Discussion"
      marked={(heading) => (
        <MarkRow>
          <DraftedItem dataClass={dataClass}>{heading}</DraftedItem>
        </MarkRow>
      )}
      narrow={narrow}
      // Esc, pressed easily by mistake, closes only an empty editor, which the editor answers.
      close={{
        label: "Close Discussion",
        onClose: () => {
          asked(onClose);
        },
        byEscape: !writing,
      }}
      foot={
        writing ? (
          <MessageWriter
            subject={subject}
            onChanged={noteChanged}
            onPosting={onPosting}
            onPosted={stopWriting}
            onCancel={() => {
              asked(stopWriting);
            }}
          />
        ) : (
          <Group>
            <Button
              id={addMessageId}
              variant="default"
              disabled={!discussion.isSuccess}
              onClick={() => {
                setWriting(true);
                focusSoon(writerId);
              }}
            >
              Add message
            </Button>
          </Group>
        )
      }
    >
      {question.dialog}
      <div ref={list} className={sidePanelScroll}>
        {discussion.isPending && <Loader role="status" aria-label="Loading" />}
        {discussion.isError && !discussion.isFetchNextPageError && (
          <Alert color="red" role="alert">
            <Group justify="space-between">
              Fathom could not load the discussion.
              <Button
                variant="light"
                color="red"
                size="xs"
                onClick={() => void discussion.refetch()}
              >
                Try again
              </Button>
            </Group>
          </Alert>
        )}
        {discussion.hasNextPage && (
          <Group justify="center" mb="xs">
            <Button
              variant="default"
              size="xs"
              loading={discussion.isFetchingNextPage}
              onClick={() => void discussion.fetchNextPage()}
            >
              Show earlier messages
            </Button>
          </Group>
        )}
        {discussion.isFetchNextPageError && (
          <Alert color="red" role="alert" mb="xs">
            Fathom could not load earlier messages. Try again in a moment.
          </Alert>
        )}
        {discussion.isSuccess && messages.length === 0 && (
          <Text fz="sm" c="dimmed">
            No messages yet.
          </Text>
        )}
        {messages.length > 0 && (
          <ul aria-label="Messages" className={classes.messages}>
            {messages.map((message) => (
              <MessageItem key={message.id} message={message} />
            ))}
          </ul>
        )}
      </div>
    </SidePanelFrame>
  );
}
