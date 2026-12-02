// SPDX-License-Identifier: Apache-2.0

// Publishing the user's own draft of a record from the record's menu, and the question naming the
// changes that go with it.

import type { DraftsAsked, Unpublished } from "@fathom/shared";
import { Modal, Stack, Text } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, createContext, useContext, useRef } from "react";
import { useSteady } from "./steady.ts";
import { describeProblem } from "./api.ts";
import { CountedList } from "./counted-list.tsx";
import { DialogActions, useDialogState } from "./dialog-actions.tsx";
import { notifyFailure } from "./notices.tsx";
import { PhraseText } from "./phrase.tsx";
import { unpublishedQuery, useUnpublishedActions } from "./unpublished.tsx";
import { changeCount, changeWords } from "./unpublished-words.ts";
import { askedAmong, publishedAlong } from "./unpublished-links.ts";

// Publishes the draft asked for, with those that go with it. Where it asks first, focus goes back
// to where the caller says once the question closes, or else to where it was as the question opened.
export type PublishDraft = (asked: DraftsAsked, focusBack?: () => void) => void;

const PublishDraftContext = createContext<PublishDraft | undefined>(undefined);

// How the user's own draft is published from a record's menu, or none where it can't be.
export const usePublishDraft = () => useContext(PublishDraftContext);

const couldNotPublish = "Fathom could not publish the changes.";

interface Asking {
  asked: DraftsAsked;
  chosen: Unpublished["changes"];
  along: Unpublished["changes"];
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
  // Where focus goes once a question about values someone else changed since is cancelled, as for
  // the question naming the changes that go along.
  const focusAfter = useRef<(() => void) | undefined>(undefined);
  const { publish, question: clashQuestion } = useUnpublishedActions(
    question.close,
    { onAsk: question.finish, focusBack: () => focusAfter.current?.() },
  );
  const publishing: PublishDraft = (asked, focusBack) => {
    focusAfter.current = focusBack;
    queryClient.query(unpublishedQuery).then(
      ({ changes }) => {
        const along = publishedAlong(changes, asked);
        if (along.length === 0) publish.mutate(asked);
        else
          question.open(
            { asked, chosen: askedAmong(changes, asked), along },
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
  const asking = question.dialog;
  const along = asking?.along ?? [];
  return (
    <PublishDraftContext.Provider value={publishes ? publishDraft : undefined}>
      {children}
      <Modal
        opened={question.opened}
        onClose={question.close}
        // It opens once the changes load, when focus may have moved on, such as to the row's ⋯.
        returnFocus={question.returnFocus}
        closeOnEscape={!publish.isPending}
        closeOnClickOutside={!publish.isPending}
        withCloseButton={!publish.isPending}
        title={`Publish ${changeCount(along.length + 1)}?`}
      >
        {asking !== undefined && (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              publish.mutate(asking.asked);
            }}
          >
            <Stack gap="md">
              <CountedList items={named(asking.chosen)} />
              <div>
                <Text fz="sm">Also publishes the changes it goes with:</Text>
                <CountedList items={named(along)} mt={4} />
              </div>
              <DialogActions
                error={null}
                pending={publish.isPending}
                label="Publish"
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
