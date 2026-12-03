// SPDX-License-Identifier: Apache-2.0

// The question publishing asks when someone else changed some of the changes since: both sides of
// each, to keep one, the changes given up, and those published with them.

import {
  type BlindField,
  type DraftsAsked,
  type PrivateConflict,
  type Resolution,
  resolutionKey,
  type Unpublished,
} from "@fathom/shared";
import { Modal, SegmentedControl, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { CountedList } from "./counted-list.tsx";
import classes from "./publish-conflicts.module.css";
import { DialogActions, useDialogState } from "./dialog-actions.tsx";
import { PhraseText } from "./phrase.tsx";
import {
  alsoPublished,
  changedSince,
  clashName,
  clashWas,
  givenUpLines,
  type Kept,
  askedAgain,
  resolutionsOf,
  type Side,
  sideAction,
  sideValue,
  sideWhose,
  stillToChoose,
} from "./publish-conflicts.ts";
import { DraftedItem, MarkedItem } from "./status-mark.tsx";
import {
  changeCount,
  changeWords,
  couldNotPublish,
} from "./unpublished-words.ts";

// What publishing was refused for: the changes asked for, or every one, those going, those someone
// else changed since, and those it gives up.
export interface Clashing {
  drafts: DraftsAsked | undefined;
  going: Unpublished["changes"];
  clashes: PrivateConflict[];
  givenUp: BlindField[];
}

// One side of a clash: its value, after its mark, and whose it is under it.
function SideLabel({
  clash,
  side,
  chosen,
}: {
  clash: PrivateConflict;
  side: Side;
  chosen: boolean;
}) {
  const value = sideValue(clash, side);
  const action = sideAction(clash, side);
  const whose = sideWhose(clash, side);
  return (
    <Stack
      gap={0}
      align="stretch"
      className={chosen ? classes.chosen : undefined}
    >
      <Text fz="sm" span className={classes.sideLine} title={value}>
        {side === "mine" ? (
          <DraftedItem draft={{ action, state: "waiting", unpublished: true }}>
            {value}
          </DraftedItem>
        ) : clash.state === "live" ? (
          <MarkedItem tone="live">{value}</MarkedItem>
        ) : (
          <DraftedItem draft={{ action, state: clash.state }}>
            {value}
          </DraftedItem>
        )}
      </Text>
      <Text
        fz="xs"
        span
        className={[classes.sideLine, classes.whose].join(" ")}
        title={whose}
      >
        {whose}
      </Text>
    </Stack>
  );
}

function ClashChoice({
  clash,
  kept,
  onKeep,
}: {
  clash: PrivateConflict;
  kept: Side | undefined;
  onKeep: (side: Side) => void;
}) {
  const name = clashName(clash);
  const was = clashWas(clash);
  return (
    <div>
      <Text fz="sm" mb={4}>
        {clash.subject}
        {name !== undefined && (
          <>
            : <strong>{name}</strong>
          </>
        )}
        {was !== undefined && (
          <Text span c="dimmed" fz="sm">
            {" "}
            · was {was}
          </Text>
        )}
      </Text>
      <SegmentedControl
        fullWidth
        classNames={{ control: classes.side, label: classes.sideLabel }}
        aria-label={
          name === undefined ? clash.subject : `${name} of ${clash.subject}`
        }
        value={kept ?? ""}
        onChange={(value) => {
          onKeep(value === "mine" ? "mine" : "theirs");
        }}
        data={(["mine", "theirs"] as const).map((side) => ({
          value: side,
          label: <SideLabel clash={clash} side={side} chosen={kept === side} />,
        }))}
      />
    </div>
  );
}

function PublishConflictsModal({
  opened,
  clashing,
  kept,
  onKeep,
  pending,
  error,
  returnFocus,
  onCancel,
  onPublish,
}: {
  opened: boolean;
  // Whether focus goes back where it was once the question closes; not where the caller puts it.
  returnFocus: boolean;
  clashing: Clashing | undefined;
  kept: Kept;
  onKeep: (clash: PrivateConflict, side: Side) => void;
  pending: boolean;
  error: Error | null;
  onCancel: () => void;
  onPublish: (clashing: Clashing) => void;
}) {
  const total = changeCount(clashing?.going.length ?? 0);
  const also =
    clashing === undefined
      ? []
      : alsoPublished(clashing.going, clashing.clashes);
  return (
    <Modal
      opened={opened}
      onClose={onCancel}
      returnFocus={returnFocus}
      title={`Publish ${total}?`}
      closeOnEscape={!pending}
      closeOnClickOutside={!pending}
      withCloseButton={!pending}
    >
      {clashing !== undefined && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onPublish(clashing);
          }}
        >
          <Stack gap="md">
            <Text fz="sm">{changedSince(clashing.clashes)}</Text>
            {clashing.clashes.map((clash) => (
              <ClashChoice
                key={resolutionKey(clash)}
                clash={clash}
                kept={kept.get(resolutionKey(clash))}
                onKeep={(side) => {
                  onKeep(clash, side);
                }}
              />
            ))}
            {givenUpLines(clashing.givenUp).map((line) => (
              <Text key={line} fz="sm">
                {line}
              </Text>
            ))}
            {also.length > 0 && (
              <div>
                <Text fz="sm" c="dimmed">
                  Also published
                </Text>
                <CountedList
                  mt={4}
                  items={also.map((change) => ({
                    key: change.key,
                    name: <PhraseText phrase={changeWords(change)} />,
                  }))}
                />
              </div>
            )}
            <DialogActions
              error={error}
              pending={pending}
              label={`Publish ${total}`}
              onCancel={onCancel}
              failure={couldNotPublish}
              turnedOff={stillToChoose(clashing.clashes, kept)}
            />
          </Stack>
        </form>
      )}
    </Modal>
  );
}

// The question's own state: what it asks about and the sides kept so far. Asking again keeps the
// sides still standing. Where the question opens from another, such as a record's Publish draft…,
// onAsk closes that one. Focus goes back where the caller says once it is cancelled, since it opens after
// the request, by when the button that sent it was busy and lost focus.
export function usePublishQuestion(onAsk?: () => void) {
  const asking = useDialogState<Clashing>();
  const [kept, setKept] = useState<Kept>(new Map());
  const forgetKept = () => {
    setKept(new Map());
  };
  return {
    opened: asking.opened,
    ask: (clashing: Clashing, focusBack?: () => void) => {
      const again = askedAgain(
        kept,
        asking.dialog?.clashes ?? [],
        clashing.clashes,
      );
      const next = { ...clashing, clashes: again.clashes };
      setKept(again.kept);
      // Asked again, it stays open, keeping where focus goes back to.
      if (asking.opened) asking.next(next);
      else asking.open(next, focusBack);
      onAsk?.();
    },
    // Closes the question once its changes are published, leaving focus to what they changed.
    finish: () => {
      asking.finish();
      forgetKept();
    },
    question: ({
      pending,
      error,
      onPublish,
      onCancel,
    }: {
      pending: boolean;
      error: Error | null;
      onPublish: (
        drafts: DraftsAsked | undefined,
        resolutions: Resolution[],
      ) => void;
      onCancel: () => void;
    }) => (
      <PublishConflictsModal
        opened={asking.opened}
        clashing={asking.dialog}
        kept={kept}
        onKeep={(clash, side) => {
          setKept(new Map(kept).set(resolutionKey(clash), side));
        }}
        pending={pending}
        error={error}
        returnFocus={asking.returnFocus}
        onCancel={() => {
          asking.close();
          forgetKept();
          onCancel();
        }}
        onPublish={({ drafts, clashes }) => {
          onPublish(drafts, resolutionsOf(clashes, kept));
        }}
      />
    ),
  };
}
