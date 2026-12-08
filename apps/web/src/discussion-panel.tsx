// SPDX-License-Identifier: Apache-2.0

// A record's discussion, in a panel stacked under its details: its messages, oldest first, and a
// message written in the shared editor and posted to it.

import { type Message, messageProblem, type Tier } from "@fathom/shared";
import { Alert, Button, Group, Loader, Stack, Text } from "@mantine/core";
import {
  useInfiniteQuery,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { describeProblem } from "./api.ts";
import { formatMoment } from "./day-formats.ts";
import { messageQuestion, useDiscardQuestion } from "./discard-question.tsx";
import classes from "./discussion-panel.module.css";
import {
  countsQuery,
  discussionQuery,
  markRead,
  mentionableQuery,
  messagesOf,
  postingKey,
  postMessage,
  type Subject,
} from "./discussions.ts";
import { focusSoon } from "./focus.ts";
import { mentionsKey } from "./mentions.ts";
import { NoteView } from "./note-view.tsx";
import { messageWriting, useNoteWriter } from "./note-writer.tsx";
import { useKeptShare } from "./height-share-edge.tsx";
import { SidePanelFrame, sidePanelScroll } from "./side-panel.tsx";
import { DraftedItem, MarkRow } from "./status-mark.tsx";

const noMessages: readonly Message[] = [];

export const discussionPanelId = "discussion-panel";
export const discussionTitleId = "discussion-title";
const addMessageId = "discussion-add";

// The messages' share of the panel's height while a message is written, in percent, the rest the
// editor's: enough to keep a few messages in view in a panel stacked under the details.
const messagesShare = { key: "fathom-discussion-messages-share", start: 40 };
const writerId = "discussion-message";

const messageElementId = (messageId: string) => `message-${messageId}`;

// The message a link names: earlier pages are read until it is among them, then the list moves to
// it, once. One no longer there leaves the list at the newest.
function useMovedToMessage(
  subject: Subject,
  at: string | undefined,
  list: RefObject<HTMLDivElement | null>,
) {
  const moved = useRef(at === undefined);
  const { isSuccess, hasNextPage, fetchNextPage, data } = useInfiniteQuery(
    discussionQuery(subject),
  );
  const shown =
    at !== undefined && messagesOf(data).some(({ id }) => id === at);
  useEffect(() => {
    if (
      moved.current ||
      !isSuccess ||
      at === undefined ||
      list.current === null
    )
      return;
    if (shown) {
      for (const element of list.current.querySelectorAll(
        `[id="${messageElementId(at)}"]`,
      )) {
        element.scrollIntoView({ block: "center" });
      }
      moved.current = true;
    } else if (!hasNextPage) {
      moved.current = true;
    } else {
      // A read already under way is waited for, not started again.
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [at, shown, isSuccess, hasNextPage, fetchNextPage, list]);
}

function MessageItem({
  message,
  subject,
}: {
  message: Message;
  subject: Subject;
}) {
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
          {message.editedAt !== null && message.body !== null && ", edited"}
        </Text>
      </div>
      {message.body === null ? (
        <Text fz="sm" c="dimmed" fs="italic">
          Message deleted
        </Text>
      ) : (
        <NoteView note={message.body} mentionsOf={subject} />
      )}
    </li>
  );
}

// The message being written, posted with Post or Cmd or Ctrl+Enter, the editor closing once it is.
function MessageWriter({
  subject,
  onChanged,
  onPosted,
  onCancel,
}: {
  subject: Subject;
  onChanged: (changed: boolean) => void;
  onPosted: () => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string>();
  const post = useMutation({
    mutationKey: postingKey,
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
    if (found !== undefined) {
      focusSoon(focusId);
      return;
    }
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
    });
  };
  const { writer, focusId, current, changed } = useNoteWriter({
    id: writerId,
    note: "",
    setup: messageWriting(subject, queryClient),
    onSubmit: send,
    onEmptyEscape: onCancel,
    refused: problem !== undefined,
  });
  // An empty message's refusal goes once words are typed; the server's stays until posted again.
  const [wasChanged, setWasChanged] = useState(changed);
  if (wasChanged !== changed) {
    setWasChanged(changed);
    if (changed && problem === messageProblem("")) setProblem(undefined);
  }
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
    <Stack gap="xs" className={classes.writing}>
      {writer}
      {problem !== undefined && (
        <Text fz="sm" c="red" role="alert">
          {problem}
        </Text>
      )}
      <Group justify="flex-end" gap="xs">
        <Button variant="default" disabled={post.isPending} onClick={onCancel}>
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
    // The row turns plain at once, rather than once the counts are read again.
    queryClient.setQueryData(countsQuery(subject.kind).queryKey, (held) =>
      held === undefined
        ? undefined
        : {
            counts: held.counts.map((counted) =>
              counted.id === subject.id ? { ...counted, new: 0 } : counted,
            ),
          },
    );
    markRead(subject, unread).then(
      async () =>
        Promise.all([
          queryClient.invalidateQueries(countsQuery(subject.kind)),
          queryClient.invalidateQueries({ queryKey: mentionsKey }),
        ]),
      // New counts are a guide, read again later, so a failure to mark them is left unsaid.
      () => undefined,
    );
  }, [unread, subject, queryClient]);
}

// Readers added while the discussion was closed show once it reopens.
function useReadersReadAgain({ kind, id }: Subject) {
  const queryClient = useQueryClient();
  useEffect(
    () => () =>
      void queryClient.invalidateQueries({
        queryKey: mentionableQuery({ kind, id }).queryKey,
        refetchType: "none",
      }),
    [queryClient, kind, id],
  );
}

export function DiscussionPanel({
  subject,
  at,
  dataClass,
  narrow,
  onChanged,
  onClose,
}: {
  subject: Subject;
  // The message a link names, which the list moves to as it opens.
  at?: string | undefined;
  // The class its messages are kept in, marked before the title.
  dataClass: Tier;
  narrow: boolean;
  // Whether a message is being written, with words in it.
  onChanged: (changed: boolean) => void;
  onClose: () => void;
}) {
  const discussion = useInfiniteQuery(discussionQuery(subject));
  // Once the messages have come, so as not to hold them up.
  useQuery({ ...mentionableQuery(subject), enabled: discussion.isSuccess });
  useReadersReadAgain(subject);
  const messages = messagesOf(discussion.data);
  const newestId = messages.at(-1)?.id;
  useMarkingRead(subject, discussion.data?.pages[0]?.messages ?? noMessages);
  const [writing, setWriting] = useState(false);
  const [changed, setChanged] = useState(false);
  const question = useDiscardQuestion();
  const list = useRef<HTMLDivElement>(null);
  // Opens at the newest message, and moves to the newest posted, or back to it as the editor opens
  // and the list shrinks, but stays put as earlier ones load.
  useEffect(() => {
    if (newestId === undefined || list.current === null) return;
    list.current.scrollTop = list.current.scrollHeight;
  }, [newestId, writing]);
  useMovedToMessage(subject, at, list);
  const posting = useIsMutating({ mutationKey: postingKey }) > 0;
  const { share, keep } = useKeptShare(messagesShare.key, messagesShare.start);
  const noteChanged = useCallback(
    (now: boolean) => {
      setChanged(now);
      onChanged(now);
    },
    [onChanged],
  );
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
        // Does nothing while a message posts, so the panel stays open until it is posted.
        onClose: () => {
          if (!posting) asked(onClose);
        },
        byEscape: !writing,
      }}
      // With no messages, the editor has nothing to share the height with.
      {...(writing && messages.length > 0
        ? {
            footEdge: {
              label: "Resize heights of messages and editor",
              share,
              onShare: keep,
            },
          }
        : {})}
      foot={
        writing ? (
          <MessageWriter
            subject={subject}
            onChanged={noteChanged}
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
              <MessageItem
                key={message.id}
                message={message}
                subject={subject}
              />
            ))}
          </ul>
        )}
      </div>
    </SidePanelFrame>
  );
}
