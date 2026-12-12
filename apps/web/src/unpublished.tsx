// SPDX-License-Identifier: Apache-2.0

// The user's private changes: the top bar's Private and its menu, and submitting or discarding the
// changes chosen on the Drafts page.

import {
  type DraftsAsked,
  privateConflictsSchema,
  type Resolution,
  unpublishedDoneSchema,
  unpublishedPublishedSchema,
  type UnpublishedPublished,
} from "@fathom/shared";
import { Button, Group, Menu, Modal, Stack, Text } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ReactNode, useEffect, useId, useState } from "react";
import {
  ApiError,
  describeProblem,
  isConflict,
  mayHaveBeenDone,
  sendJsonFor,
} from "./api.ts";
import { AppMenu } from "./app-menu.tsx";
import { useDialogState } from "./dialog-actions.tsx";
import { focusSoon } from "./focus.ts";
import {
  MenuNote,
  MenuTitle,
  ReasonedItem,
  UnpublishedNote,
} from "./draft-details.tsx";
import { notifyFailure, notifySuccess } from "./notices.tsx";
import { count } from "./numbers.ts";
import { PhraseText } from "./phrase.tsx";
import { usePublishQuestion } from "./publish-conflicts-dialog.tsx";
import { PrivateDot } from "./status-mark.tsx";
import { readsTouched } from "./drafted-reads.ts";
import { askedAmong, publishedAlong } from "./unpublished-links.ts";
import { unpublishedQuery } from "./unpublished-read.ts";
import {
  changeCount,
  changeWords,
  couldNotPublish,
  heldSubmit,
  publishedWords,
} from "./unpublished-words.ts";

// The most changes the menu names; the rest are counted.
const named = 10;

// What publishing asks for: the changes chosen, or every one, and the side kept of each value
// someone else changed since.
interface Publishing {
  drafts: DraftsAsked | undefined;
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

// Publishing and discarding the user's changes: every one, or those chosen, with those that go with
// them, which the server adds. Each says how many it took in a notification, and publishing how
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
  const asked = (drafts?: DraftsAsked) =>
    drafts === undefined ? {} : { drafts };
  const goingOf = (drafts?: DraftsAsked): string[] => {
    const changes =
      queryClient.getQueryData(unpublishedQuery.queryKey)?.changes ?? [];
    return (
      drafts === undefined
        ? changes
        : [...askedAmong(changes, drafts), ...publishedAlong(changes, drafts)]
    ).map(({ key }) => key);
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
          {
            ...asked(drafts),
            ...(resolutions.length === 0 ? {} : { resolutions }),
          },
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
          publishedWords(result),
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
    mutate: (drafts?: DraftsAsked, focusBack?: () => void) => {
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
    mutationFn: (drafts?: DraftsAsked) =>
      sendJsonFor(
        "POST",
        "/api/unpublished/discard",
        asked(drafts),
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

// Asks before discarding changes, which cannot be undone.
export function DiscardChangesModal({
  opened,
  returnFocus = true,
  total,
  pending,
  onCancel,
  onDiscard,
  children,
}: {
  opened: boolean;
  // False where the caller puts focus back itself, as useDialogState's focusBack does.
  returnFocus?: boolean;
  // Such as "3 changes".
  total: string;
  pending: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  // What is discarded, ending with "This cannot be undone."
  children: ReactNode;
}) {
  return (
    <Modal
      opened={opened}
      onClose={onCancel}
      returnFocus={returnFocus}
      title={`Discard ${total}?`}
      closeOnEscape={!pending}
      closeOnClickOutside={!pending}
      withCloseButton={!pending}
    >
      <Stack gap="md">
        <Text fz="sm">{children}</Text>
        <Group justify="flex-end">
          <Button variant="default" disabled={pending} onClick={onCancel}>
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

export function UnpublishedControl() {
  const unpublished = useQuery(unpublishedQuery);
  const discarding = useDialogState<true>();
  const menuId = useId();
  const navigate = useNavigate();
  const { publish, discard, busy, question } = useUnpublishedActions(
    discarding.finish,
  );
  const { going, long } = useGoing();
  // Those being submitted go at once, and come back if submitting fails.
  const changes = (unpublished.data?.changes ?? []).filter(
    ({ key }) => long || !going.has(key),
  );
  const total = changeCount(changes.length);
  const held = heldSubmit(
    changes,
    changes.map(({ key }) => key),
  );
  const noteId = useId();
  const backToMenu = () => {
    focusSoon(menuId);
  };
  // The question stays as it is while the rest goes, since it submits too.
  return (
    <>
      {changes.length > 0 && (
        <>
          {/* Mantine names a menu's button from the menu's identifier, overriding the button's own. */}
          <AppMenu
            id={menuId}
            position="bottom-end"
            width={300}
            hideDetached={false}
          >
            <AppMenu.Target>
              <Button variant="default" size="compact-sm" loading={long}>
                <PrivateDot />
                Private ({count(changes.length)})
              </Button>
            </AppMenu.Target>
            <AppMenu.Dropdown>
              <MenuTitle>Private changes</MenuTitle>
              <UnpublishedNote />
              {changes.slice(0, named).map((change, index) => (
                // Two records can share a name, so their place names them.
                <Text
                  key={`${String(index)} ${change.subject}`}
                  fz="xs"
                  px="sm"
                  pb={4}
                >
                  <PhraseText phrase={changeWords(change)} />
                </Text>
              ))}
              {changes.length > named && (
                <Text fz="xs" px="sm" pb={4} c="dimmed">
                  and {count(changes.length - named)} more
                </Text>
              )}
              <Menu.Divider />
              {held.reason === undefined ? (
                <>
                  <Menu.Item
                    disabled={busy}
                    aria-describedby={
                      held.note === undefined ? undefined : noteId
                    }
                    onClick={() => {
                      publish.mutate(undefined, backToMenu);
                    }}
                  >
                    Submit {changeCount(held.goes)} for approval…
                  </Menu.Item>
                  {held.note !== undefined && (
                    <MenuNote id={noteId}>{held.note}</MenuNote>
                  )}
                </>
              ) : (
                <ReasonedItem reason={held.reason}>
                  Submit {total} for approval…
                </ReasonedItem>
              )}
              <Menu.Item
                onClick={() => {
                  void navigate({
                    to: "/drafts",
                    search: { tab: "unpublished" },
                  });
                }}
              >
                Show on Drafts
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item
                color="red"
                disabled={busy}
                onClick={() => {
                  discarding.open(true, backToMenu);
                }}
              >
                Discard {total}…
              </Menu.Item>
            </AppMenu.Dropdown>
          </AppMenu>
          <DiscardChangesModal
            opened={discarding.opened}
            returnFocus={discarding.returnFocus}
            total={total}
            // It discards every change, those being submitted too, should that be refused.
            pending={discard.isPending || going.size > 0}
            onCancel={discarding.close}
            onDiscard={() => {
              discard.mutate(undefined);
            }}
          >
            The private changes are discarded. This cannot be undone.
          </DiscardChangesModal>
        </>
      )}
      {question}
    </>
  );
}
