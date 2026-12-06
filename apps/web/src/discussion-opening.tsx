// SPDX-License-Identifier: Apache-2.0

// Opening a record's discussion from the Discussion row of its details, in a panel stacked under
// them. The page holds this, since it draws both panels.

import {
  type ClassAccess,
  discussionClass,
  readsDiscussionsOf,
} from "@fathom/shared";
import { Group, Text, VisuallyHidden } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useState } from "react";
import { messageQuestion } from "./discard-question.tsx";
import {
  DiscussionPanel,
  discussionPanelId,
  discussionTitleId,
} from "./discussion-panel.tsx";
import panelClasses from "./discussion-panel.module.css";
import { countsQuery, type Subject } from "./discussions.ts";
import { focusSoon } from "./focus.ts";
import type { LeftForm } from "./note-editing.tsx";
import { opensOnClick } from "./record-detail-row.tsx";
import classes from "./record-details.module.css";
import { OpenBesideButton } from "./row-controls.tsx";
import { type SidePanel, useNarrow } from "./side-panel.tsx";
import { DraftedItem, MarkRow } from "./status-mark.tsx";

const openButtonId = "discussion-open";

export interface DiscussionOpening {
  access: ClassAccess;
  open: (subject: Subject) => void;
}

// Given by a page that stacks a discussion under a record's details; without it, details show no
// Discussion row.
const DiscussionContext = createContext<DiscussionOpening | undefined>(
  undefined,
);

export const DiscussionProvider = DiscussionContext.Provider;

export function useDiscussionOpening(
  access: ClassAccess,
  detailsTitleId: string,
) {
  const [open, setOpen] = useState<Subject>();
  // Whether a message is being written, with words in it, so showing another record asks first.
  const [changing, setChanging] = useState(false);
  const [posting, setPosting] = useState(false);
  const narrow = useNarrow();

  const forget = () => {
    setOpen(undefined);
    setChanging(false);
  };

  // Opens a record's discussion, unless a message being written in another is open, which keeps
  // focus instead.
  const start = (subject: Subject) => {
    if (open !== undefined && changing && open.id !== subject.id) {
      focusSoon(discussionTitleId);
      return;
    }
    setOpen(subject);
    focusSoon(discussionTitleId);
  };

  // The panel of the discussion open, given Fathom's own ID for the record shown, if any. Showing
  // another record, or none, closes it, unless a message is being written, which the page asks about
  // first, so it stays only when the address moved on its own, as by Back.
  const panel = (shown: string | undefined): SidePanel | undefined => {
    if (open === undefined) return undefined;
    if (shown !== open.id && !changing) {
      forget();
      return undefined;
    }
    const stillShown = shown === open.id;
    return {
      key: "discussion",
      id: discussionPanelId,
      name: "Discussion",
      node: (
        <DiscussionPanel
          key={`${open.kind}-${open.id}`}
          subject={open}
          dataClass={discussionClass(access.dataClasses, open.kind)}
          narrow={narrow}
          onChanged={setChanging}
          onPosting={setPosting}
          onClose={() => {
            forget();
            focusSoon(stillShown ? openButtonId : detailsTitleId);
          }}
        />
      ),
    };
  };

  // The discussion as a form the page gives up before going on, asking first while a message is
  // being written.
  const leaving: LeftForm = {
    saving: posting,
    question: changing ? messageQuestion : undefined,
    close: forget,
  };

  const opening: DiscussionOpening = { access, open: start };
  return { opening, panel, leaving, changing };
}

// How many messages a discussion holds, and how many are new to the reader, as its row reads.
function countWords(messages: number, fresh: number) {
  const said = `${String(messages)} ${messages === 1 ? "message" : "messages"}`;
  return fresh === 0 ? (
    <Text inherit>{said}</Text>
  ) : (
    <Text inherit className={panelClasses.fresh}>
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
  const counts = useQuery(countsQuery(subject.kind));
  const counted = counts.data?.counts.find(({ id }) => id === subject.id);
  const start = () => {
    open(subject);
  };
  return (
    <div
      className={[classes.row, classes.editable].join(" ")}
      onClick={opensOnClick(start)}
    >
      <dt className={classes.label}>
        <MarkRow>
          <DraftedItem
            dataClass={discussionClass(access.dataClasses, subject.kind)}
          >
            Discussion
          </DraftedItem>
        </MarkRow>
      </dt>
      <dd className={classes.value}>
        <Group gap={6} wrap="nowrap" justify="space-between" align="flex-start">
          {counted === undefined ? (
            // A record with no messages isn't counted; nothing is said until the counts are read.
            <Text c="dimmed">{counts.isSuccess ? "None" : ""}</Text>
          ) : (
            countWords(counted.messages, counted.new)
          )}
          <OpenBesideButton
            id={openButtonId}
            className={classes.change}
            label="Open Discussion"
            onOpen={start}
          />
        </Group>
      </dd>
    </div>
  );
}

// The last row under a record's Details, opening its discussion beside them: how many messages it
// holds, marked while any are new. Nothing for a kind whose discussions the role doesn't read.
export function DiscussionRow({ subject }: { subject: Subject }) {
  const opening = useContext(DiscussionContext);
  return opening !== undefined &&
    readsDiscussionsOf(opening.access, subject.kind) ? (
    <CountedRow subject={subject} opening={opening} />
  ) : null;
}
