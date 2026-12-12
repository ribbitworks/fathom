// SPDX-License-Identifier: Apache-2.0

// Publishing the user's own draft of a record from the record's menu, and the question naming the
// changes that go with it.

import type { DraftsAsked, Unpublished } from "@fathom/shared";
import { Modal, Stack, Text } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, createContext, useContext, useMemo } from "react";
import { useSteady } from "./steady.ts";
import { describeProblem } from "./api.ts";
import { CountedList } from "./counted-list.tsx";
import { DialogActions, useDialogState } from "./dialog-actions.tsx";
import { notifyFailure } from "./notices.tsx";
import { PhraseText } from "./phrase.tsx";
import { useUnpublishedActions } from "./unpublished.tsx";
import { unpublishedQuery } from "./unpublished-read.ts";
import {
  changeCount,
  changeWords,
  couldNotPublish,
  heldReasons,
  heldSubmit,
} from "./unpublished-words.ts";
import { askedAmong, goingKeys, publishedAlong } from "./unpublished-links.ts";
import { type Held, HeldContext } from "./held-context.tsx";

// Publishes the draft asked for, with those that go with it. Where it asks first, focus goes back
// to where the caller says once the question closes, or else to where it was as the question opened.
export type PublishDraft = (asked: DraftsAsked, focusBack?: () => void) => void;

const PublishDraftContext = createContext<PublishDraft | undefined>(undefined);

// How the user's own draft is published from a record's menu, or none where it can't be.
export const usePublishDraft = () => useContext(PublishDraftContext);

// Why the user's private changes wait for another's draft, from the changes as last read.
function heldIn(changes: Unpublished["changes"]): Held {
  return {
    reasonOf: (asked) =>
      heldSubmit(
        changes,
        goingKeys(changes, asked),
        askedAmong(changes, asked).map(({ key }) => key),
      ).reason,
    reasons: heldReasons(changes),
  };
}

interface Asking {
  asked: DraftsAsked;
  chosen: Unpublished["changes"];
  along: Unpublished["changes"];
  focusBack: (() => void) | undefined;
}

const named = (changes: Unpublished["changes"]) =>
  changes.map((change) => ({
    key: change.key,
    name: <PhraseText phrase={changeWords(change)} />,
  }));

export function PublishDraftProvider({
  publishes,
  children,
}: {
  // Whether the user makes drafts, so has any to publish.
  publishes: boolean;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const question = useDialogState<Asking>();
  const { publish, question: clashQuestion } = useUnpublishedActions(
    question.close,
    question.finish,
  );
  const publishing: PublishDraft = (asked, focusBack) => {
    queryClient.query(unpublishedQuery).then(
      ({ changes }) => {
        const along = publishedAlong(changes, asked);
        if (along.length === 0) publish.mutate(asked, focusBack);
        else
          question.open(
            { asked, chosen: askedAmong(changes, asked), along, focusBack },
            focusBack,
          );
      },
      (error: unknown) => {
        notifyFailure(describeProblem(error, couldNotPublish));
      },
    );
  };
  // The same while the page is shown, so the tables that offer it needn't be drawn again whenever
  // the address changes.
  const publishDraft = useSteady(publishing);
  const { data } = useQuery({ ...unpublishedQuery, enabled: publishes });
  const held = useMemo(() => heldIn(data?.changes ?? []), [data]);
  const asking = question.dialog;
  const along = asking?.along ?? [];
  return (
    <PublishDraftContext.Provider value={publishes ? publishDraft : undefined}>
      <HeldContext.Provider value={publishes ? held : undefined}>
        {children}
      </HeldContext.Provider>
      <Modal
        opened={question.opened}
        onClose={question.close}
        // It opens once the changes load, when focus may have moved on, such as to the row's ⋯.
        returnFocus={question.returnFocus}
        closeOnEscape={!publish.isPending}
        closeOnClickOutside={!publish.isPending}
        withCloseButton={!publish.isPending}
        title={`Submit ${changeCount(along.length + 1)}?`}
      >
        {asking !== undefined && (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              publish.mutate(asking.asked, asking.focusBack);
            }}
          >
            <Stack gap="md">
              <CountedList items={named(asking.chosen)} />
              <div>
                <Text fz="sm">Also submits the changes it goes with:</Text>
                <CountedList items={named(along)} mt={4} />
              </div>
              <DialogActions
                error={null}
                pending={publish.isPending}
                label="Submit"
                onCancel={question.close}
              />
            </Stack>
          </form>
        )}
      </Modal>
      {clashQuestion}
    </PublishDraftContext.Provider>
  );
}
