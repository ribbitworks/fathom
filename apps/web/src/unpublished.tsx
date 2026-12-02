// SPDX-License-Identifier: Apache-2.0

// The user's unpublished changes: the top bar's Publish and its menu, and publishing or discarding
// the changes chosen on the Drafts page.

import {
  type DraftsAsked,
  privateConflictsSchema,
  type Resolution,
  type Unpublished,
  unpublishedDoneSchema,
  unpublishedPublishedSchema,
  unpublishedSchema,
} from "@fathom/shared";
import { Button, Group, Menu, Modal, Stack, Text } from "@mantine/core";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ReactNode, useId } from "react";
import {
  ApiError,
  describeProblem,
  getJson,
  isConflict,
  sendJsonFor,
} from "./api.ts";
import { AppMenu } from "./app-menu.tsx";
import { useDialogState } from "./dialog-actions.tsx";
import { MenuTitle, UnpublishedNote } from "./draft-details.tsx";
import { notifyFailure, notifySuccess } from "./notices.tsx";
import { count } from "./numbers.ts";
import { PhraseText } from "./phrase.tsx";
import { usePublishQuestion } from "./publish-conflicts-dialog.tsx";
import { MoreButton } from "./row-controls.tsx";
import { askedAmong, publishedAlong } from "./unpublished-links.ts";
import {
  changeCount,
  changeWords,
  publishedWords,
} from "./unpublished-words.ts";

export const unpublishedQuery = queryOptions({
  queryKey: ["unpublished"],
  queryFn: () => getJson("/api/unpublished", unpublishedSchema),
});

// The most changes the menu names; the rest are counted.
const named = 10;

// What publishing asks for: the changes chosen, or every one, and the side kept of each value
// someone else changed since.
interface Publishing {
  drafts: DraftsAsked | undefined;
  resolutions: Resolution[];
}

// The values someone else changed since that a refusal to publish names, or nothing for any other
// failure.
function clashesIn(error: Error) {
  if (!(error instanceof ApiError) || !isConflict(error)) return undefined;
  const refusal = privateConflictsSchema.safeParse(error.body);
  return refusal.success ? refusal.data : undefined;
}

// The changes a publish takes: those asked for, with those that go with them, or every one.
const goingWith = (
  changes: Unpublished["changes"],
  drafts: DraftsAsked | undefined,
) =>
  drafts === undefined
    ? changes
    : [...askedAmong(changes, drafts), ...publishedAlong(changes, drafts)];

// Publishing and discarding the user's changes: every one, or those chosen, with those that go with
// them, which the server adds. Each says how many it took in a notification, and publishing how
// many it left for another role. Where someone else changed some of them since, publishing asks
// which value to keep of each, in a question the caller shows.
export function useUnpublishedActions(
  onDone: () => void,
  asking: Parameters<typeof usePublishQuestion>[0] = {},
) {
  const queryClient = useQueryClient();
  const clashQuestion = usePublishQuestion(asking);
  const finished = async (notify: () => void) => {
    clashQuestion.finish();
    onDone();
    notify();
    await queryClient.invalidateQueries();
  };
  const couldNotPublish = (error: unknown) => {
    notifyFailure(
      describeProblem(error, "Fathom could not publish the changes."),
    );
  };
  const asked = (drafts?: DraftsAsked) =>
    drafts === undefined ? {} : { drafts };
  const publishing = useMutation({
    mutationFn: ({ drafts, resolutions }: Publishing) =>
      sendJsonFor(
        "POST",
        "/api/unpublished/publish",
        {
          ...asked(drafts),
          ...(resolutions.length === 0 ? {} : { resolutions }),
        },
        unpublishedPublishedSchema,
      ),
    onSuccess: (result) =>
      finished(() => {
        // Nothing published is a refusal, kept in view until closed.
        (result.total === 0 && result.left > 0 ? notifyFailure : notifySuccess)(
          publishedWords(result),
        );
      }),
    onError: async (error, { drafts }) => {
      const clashing = clashesIn(error);
      if (clashing === undefined) {
        // A failure while asking shows in the question, which stays open.
        if (!clashQuestion.opened) couldNotPublish(error);
        return;
      }
      try {
        const { changes } = await queryClient.query(unpublishedQuery);
        clashQuestion.ask({
          drafts,
          going: goingWith(changes, drafts),
          clashes: clashing.conflicts,
          givenUp: clashing.givenUp ?? [],
        });
      } catch (failure: unknown) {
        couldNotPublish(failure);
      }
    },
  });
  const publish = {
    mutate: (drafts?: DraftsAsked) => {
      publishing.mutate({ drafts, resolutions: [] });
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
    onSuccess: (result) =>
      finished(() => {
        notifySuccess(`Discarded ${changeCount(result.total)}.`);
      }),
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
        publishing.mutate({ drafts, resolutions });
      },
      onCancel: () => {
        publishing.reset();
      },
    }),
  };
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

// Puts focus on the control with the identifier given, such as the button that opened a question,
// once the question closes, since by then its menu is gone or the button was busy.
const focusOn = (id: string) => () => {
  document.getElementById(id)?.focus();
};

export function UnpublishedControl() {
  const unpublished = useQuery(unpublishedQuery);
  const discarding = useDialogState<true>();
  const publishId = useId();
  const menuId = useId();
  const { publish, discard, busy, question } = useUnpublishedActions(
    discarding.finish,
    { focusBack: focusOn(publishId) },
  );
  const changes = unpublished.data?.changes ?? [];
  if (changes.length === 0) return null;
  const total = changeCount(changes.length);
  return (
    <Group gap={4} wrap="nowrap">
      <Button
        id={publishId}
        size="compact-sm"
        loading={publish.isPending}
        disabled={discard.isPending}
        onClick={() => {
          publish.mutate(undefined);
        }}
      >
        Publish {total}
      </Button>
      {/* Mantine names a menu's button from the menu's identifier, overriding the button's own. */}
      <AppMenu
        id={menuId}
        position="bottom-end"
        width={280}
        hideDetached={false}
      >
        <AppMenu.Target>
          <MoreButton disabled={busy} label="Unpublished changes" />
        </AppMenu.Target>
        <AppMenu.Dropdown>
          <MenuTitle>Unpublished changes</MenuTitle>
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
          <Menu.Item
            color="red"
            onClick={() => {
              discarding.open(true, focusOn(menuId));
            }}
          >
            Discard all…
          </Menu.Item>
        </AppMenu.Dropdown>
      </AppMenu>
      <DiscardChangesModal
        opened={discarding.opened}
        returnFocus={discarding.returnFocus}
        total={total}
        pending={discard.isPending}
        onCancel={discarding.close}
        onDiscard={() => {
          discard.mutate(undefined);
        }}
      >
        The unpublished changes are discarded. This cannot be undone.
      </DiscardChangesModal>
      {question}
    </Group>
  );
}
