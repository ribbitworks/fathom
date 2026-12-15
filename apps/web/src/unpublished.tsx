// SPDX-License-Identifier: Apache-2.0

// The user's private changes: the top bar's Private, and submitting or discarding the changes
// chosen on the Drafts page or from a record's menu.

import {
  type DraftsAsked,
  privateConflictsSchema,
  type Resolution,
  unpublishedDoneSchema,
  unpublishedPublishedSchema,
  type UnpublishedPublished,
} from "@fathom/shared";
import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import {
  ApiError,
  describeProblem,
  isConflict,
  mayHaveBeenDone,
  sendJsonFor,
} from "./api.ts";
import { notifyFailure, notifySuccess } from "./notices.tsx";
import { count } from "./numbers.ts";
import { usePublishQuestion } from "./publish-conflicts-dialog.tsx";
import { MarkRow, PrivateDot } from "./status-mark.tsx";
import { readsTouched } from "./drafted-reads.ts";
import { goingKeys, heldAmong } from "./unpublished-links.ts";
import { unpublishedQuery } from "./unpublished-read.ts";
import {
  changeCount,
  couldNotPublish,
  publishedWords,
} from "./unpublished-words.ts";

// What publishing asks for: the changes chosen, and the side kept of each value someone else changed
// since.
interface Publishing {
  drafts: DraftsAsked;
  resolutions: Resolution[];
  // The keys of the changes it publishes, as the page last read them.
  going: readonly string[];
  // Where focus goes once a question about those values is cancelled, or where it was.
  focusBack?: (() => void) | undefined;
}

const publishingKey = ["publish-changes"];

// How long publishing takes before its button comes back, busy.
const longAfter = 1000;

// How often, and how many times, the page reads its changes to find out what a publish did whose
// answer was lost, since the server may still be publishing.
const findOutEvery = 1000;
const findOutTimes = 10;

// The keys of the changes being published, from anywhere on the page, and whether that is taking
// long.
function useGoing() {
  const going = useMutationState({
    filters: { mutationKey: publishingKey, status: "pending" },
    select: ({ state }) => (state.variables as Publishing).going,
  }).flat();
  const publishes = going.length > 0;
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!publishes) return undefined;
    const timer = setTimeout(() => {
      setLong(true);
    }, longAfter);
    return () => {
      clearTimeout(timer);
      setLong(false);
    };
  }, [publishes]);
  return { going: new Set(going), long };
}

// The values someone else changed since that a refusal to publish names, or nothing for any other
// failure.
function clashesIn(error: Error) {
  if (!(error instanceof ApiError) || !isConflict(error)) return undefined;
  const refusal = privateConflictsSchema.safeParse(error.body);
  return refusal.success ? refusal.data : undefined;
}

// Publishing and discarding the user's changes chosen, with those that go with them, which the server
// adds. Each says how many it took in a notification, and publishing how
// many it left for another role. Where someone else changed some of them since, publishing asks
// which value to keep of each, in a question the caller shows.
export function useUnpublishedActions(onDone: () => void, onAsk?: () => void) {
  const queryClient = useQueryClient();
  const clashQuestion = usePublishQuestion(onAsk);
  // Reads again only what the changes may be in, so the page waits for no other read.
  const finished = async (notify: () => void, going: readonly string[]) => {
    clashQuestion.finish();
    onDone();
    notify();
    await Promise.all(
      [unpublishedQuery.queryKey, ...readsTouched(going)].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  };
  const notPublished = (error: unknown) => {
    notifyFailure(describeProblem(error, couldNotPublish));
  };
  const goingOf = (drafts?: DraftsAsked): string[] => {
    const changes =
      queryClient.getQueryData(unpublishedQuery.queryKey)?.changes ?? [];
    return goingKeys(changes, drafts);
  };
  // What publishing did when its answer was lost on the way, from which changes are still listed, so
  // what was published isn't offered again.
  const foundOut = async (
    going: readonly string[],
    error: unknown,
  ): Promise<UnpublishedPublished> => {
    for (let time = 0; time < findOutTimes; time += 1) {
      // The connection may still be down, so a failed read is tried again too.
      const read = await queryClient
        .query({ ...unpublishedQuery, retry: false })
        .catch(() => undefined);
      const listed = new Set(read?.changes.map(({ key }) => key) ?? going);
      const total = going.filter((key) => !listed.has(key)).length;
      // Those still listed may have been changed again, so none is said to need another role.
      if (total > 0) return { total, left: 0 };
      await new Promise((resolve) => setTimeout(resolve, findOutEvery));
    }
    throw error;
  };
  const publishing = useMutation({
    mutationKey: publishingKey,
    mutationFn: async ({ drafts, resolutions, going }: Publishing) => {
      try {
        return await sendJsonFor(
          "POST",
          "/api/unpublished/publish",
          { drafts, ...(resolutions.length === 0 ? {} : { resolutions }) },
          unpublishedPublishedSchema,
          { outlivesPage: true },
        );
      } catch (error: unknown) {
        if (!mayHaveBeenDone(error)) throw error;
        return foundOut(going, error);
      }
    },
    onSuccess: async (result, { going, focusBack }) => {
      const stayed = result.left + (result.waiting ?? 0);
      const { holders } = heldAmong(
        queryClient.getQueryData(unpublishedQuery.queryKey)?.changes ?? [],
        going,
      );
      if (stayed === 0) {
        // Gone from the list before it is read again, so the button doesn't come back meanwhile.
        queryClient.setQueryData(
          unpublishedQuery.queryKey,
          (shown) =>
            shown && {
              changes: shown.changes.filter(({ key }) => !going.includes(key)),
            },
        );
      }
      await finished(() => {
        // Nothing published is a refusal, kept in view until closed.
        (result.total === 0 && stayed > 0 ? notifyFailure : notifySuccess)(
          publishedWords(result, holders),
        );
      }, going);
      // Those left or held come back once read again, Private with them.
      if (stayed > 0) focusLeftBehind(focusBack);
    },
    onError: async (error, { drafts, focusBack }) => {
      const clashing = clashesIn(error);
      if (clashing === undefined) {
        // A failure while asking shows in the question, which stays open.
        if (!clashQuestion.opened) {
          notPublished(error);
          focusLeftBehind(focusBack);
        }
        return;
      }
      try {
        const { changes } = await queryClient.query(unpublishedQuery);
        const going = new Set(clashing.going);
        clashQuestion.ask(
          {
            drafts,
            going: changes.filter(({ key }) => going.has(key)),
            clashes: clashing.conflicts,
            givenUp: clashing.givenUp ?? [],
          },
          focusBack,
        );
      } catch (failure: unknown) {
        notPublished(failure);
      }
    },
  });
  const publish = {
    mutate: (drafts: DraftsAsked, focusBack?: () => void) => {
      publishing.mutate({
        drafts,
        resolutions: [],
        going: goingOf(drafts),
        focusBack,
      });
    },
    isPending: publishing.isPending,
  };
  const discard = useMutation({
    mutationFn: (drafts: DraftsAsked) =>
      sendJsonFor(
        "POST",
        "/api/unpublished/discard",
        { drafts },
        unpublishedDoneSchema,
      ),
    // The changes that use those chosen go too, so every listed change's reads are read again.
    onSuccess: (result) =>
      finished(() => {
        notifySuccess(`Discarded ${changeCount(result.total)}.`);
      }, goingOf(undefined)),
    onError: (error) => {
      notifyFailure(
        describeProblem(error, "Fathom could not discard the changes."),
      );
    },
  });
  return {
    publish,
    discard,
    busy: publishing.isPending || discard.isPending,
    question: clashQuestion.question({
      pending: publishing.isPending,
      // The refusal that asked is answered by the question itself.
      error:
        publishing.error === null || clashesIn(publishing.error) !== undefined
          ? null
          : publishing.error,
      onPublish: (drafts, resolutions) => {
        publishing.mutate({ drafts, resolutions, going: goingOf(drafts) });
      },
      onCancel: () => {
        publishing.reset();
      },
    }),
  };
}

// The button went as it was selected, so focus had nowhere to stay once it is back, unless a
// dialog is open.
function focusLeftBehind(focusBack: (() => void) | undefined): void {
  if (
    document.activeElement === document.body &&
    document.querySelector('[aria-modal="true"]') === null
  ) {
    focusBack?.();
  }
}

// Asks before discarding changes or a draft.
export function DiscardChangesModal({
  opened,
  returnFocus = true,
  what,
  pending,
  onCancel,
  onDiscard,
  children,
}: {
  opened: boolean;
  // False where the caller puts focus back itself, as useDialogState's focusBack does.
  returnFocus?: boolean;
  // What is discarded, such as "3 changes" or "the draft of Mobile Approvals".
  what: string;
  pending: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  // What happens, ending with noUndo unless Undo is offered, or nothing where the
  // title says it all.
  children?: ReactNode;
}) {
  return (
    <Modal
      opened={opened}
      onClose={onCancel}
      returnFocus={returnFocus}
      title={`Discard ${what}?`}
      closeOnEscape={!pending}
      closeOnClickOutside={!pending}
      withCloseButton={!pending}
    >
      <Stack gap="md">
        {children !== undefined && <Text fz="sm">{children}</Text>}
        <Group justify="flex-end">
          <Button
            variant="default"
            data-autofocus
            disabled={pending}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button color="red" loading={pending} onClick={onDiscard}>
            Discard
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// The top bar's Private: how many private changes there are, linking to the Drafts page's Private
// tab. It opens a page, so it is a link, drawn as a button, the one link that is, so its count
// stands out as something to act on.
export function UnpublishedControl() {
  const unpublished = useQuery(unpublishedQuery);
  const { going, long } = useGoing();
  // Those being submitted go at once, and come back if submitting fails.
  const shown = (unpublished.data?.changes ?? []).filter(
    ({ key }) => long || !going.has(key),
  ).length;
  if (shown === 0) return null;
  return (
    <Button
      variant="default"
      size="compact-sm"
      loading={long}
      renderRoot={(props) => (
        <Link {...props} to="/drafts" search={{ tab: "unpublished" }} />
      )}
    >
      <MarkRow>
        <PrivateDot />
        Private ({count(shown)})
      </MarkRow>
    </Button>
  );
}
