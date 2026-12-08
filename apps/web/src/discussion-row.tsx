// SPDX-License-Identifier: Apache-2.0

// The last row under a record's Details, opening its discussion beside them: how many messages it
// holds, marked while any are new.

import { isPendingId } from "./grid-drafts.ts";
import {
  discussionClass,
  readsDiscussionsOf,
  recordsReads,
} from "@fathom/shared";
import { Text, VisuallyHidden } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { DiscussionOpening } from "./discussion-opening.tsx";
import classes from "./discussion-panel.module.css";
import {
  countsQuery,
  discussionQuery,
  mentionableQuery,
  type Subject,
} from "./discussions.ts";
import { Row, textRow } from "./record-detail-row.tsx";
import { changeId } from "./record-editing.tsx";

// Drawn as a note's row is, opening beside the details.
const discussionColumn = {
  ...textRow("discussion", "Discussion"),
  kind: "note" as const,
};

export const discussionOpenId = changeId(discussionColumn);

// Given by a page that stacks a discussion under a record's details; without it, details show no
// Discussion row.
const DiscussionContext = createContext<DiscussionOpening | undefined>(
  undefined,
);

export const DiscussionProvider = DiscussionContext.Provider;

// How many messages a discussion holds, and how many are new to the reader.
function CountWords({ messages, fresh }: { messages: number; fresh: number }) {
  const said = `${String(messages)} ${messages === 1 ? "message" : "messages"}`;
  return fresh === 0 ? (
    <Text inherit>{said}</Text>
  ) : (
    <Text inherit className={classes.fresh}>
      {said}
      <VisuallyHidden>, {String(fresh)} new</VisuallyHidden>
    </Text>
  );
}

function CountedRow({
  subject,
  opening: { access, open },
}: {
  subject: Subject;
  opening: DiscussionOpening;
}) {
  const queryClient = useQueryClient();
  const counts = useQuery(countsQuery(subject.kind));
  const counted = counts.data?.counts.find(({ id }) => id === subject.id);
  const dataClass = discussionClass(access.dataClasses, subject.kind);
  return (
    <Row
      column={discussionColumn}
      value=""
      dataClass={dataClass}
      editing={{
        scope: "record",
        open: false,
        editor: null,
        problem: undefined,
        onStart: () => {
          open(subject);
        },
        // Read before it opens, so its messages show and @ lists its readers at once: the messages
        // unless reading them is recorded, which only opening it may do, then the readers, after
        // them so as not to hold them up. A read ahead that fails says nothing; opening reads it
        // again.
        onNear: () => {
          const messages = recordsReads(dataClass)
            ? Promise.resolve()
            : queryClient.infiniteQuery(discussionQuery(subject));
          messages
            .then(async () =>
              queryClient.query({
                ...mentionableQuery(subject),
                staleTime: "static",
              }),
            )
            .catch(() => undefined);
        },
      }}
    >
      {counted === undefined ? (
        // A record with no messages isn't counted; nothing is said until the counts are read.
        <Text c="dimmed">{counts.isSuccess ? "None" : ""}</Text>
      ) : (
        <CountWords messages={counted.messages} fresh={counted.new} />
      )}
    </Row>
  );
}

// Nothing for a kind whose discussions the role doesn't read.
export function DiscussionRow({ subject }: { subject: Subject }) {
  const opening = useContext(DiscussionContext);
  return opening !== undefined &&
    !isPendingId(subject.id) &&
    readsDiscussionsOf(opening.access, subject.kind) ? (
    <CountedRow subject={subject} opening={opening} />
  ) : null;
}
