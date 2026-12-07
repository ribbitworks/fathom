// SPDX-License-Identifier: Apache-2.0

// Opening a record's discussion from the Discussion row of its details, or from the page's address,
// in a panel stacked under them. The page holds this, since it draws both panels.

import {
  type ClassAccess,
  discussionClass,
  readsDiscussionsOf,
} from "@fathom/shared";
import { useIsMutating } from "@tanstack/react-query";
import { useState } from "react";
import { messageQuestion } from "./discard-question.tsx";
import {
  DiscussionPanel,
  discussionPanelId,
  discussionTitleId,
} from "./discussion-panel.tsx";
import { discussionOpenId } from "./discussion-row.tsx";
import { postingKey, type Subject } from "./discussions.ts";
import { focusSoon } from "./focus.ts";
import {
  keptDiscussion,
  OpenDiscussionContext,
  openDiscussionValue,
  useKeptAddress,
} from "./note-address.ts";
import { focusAfterBeside, type LeftForm } from "./note-editing.tsx";
import { type SidePanel, useNarrow } from "./side-panel.tsx";

export interface DiscussionOpening {
  access: ClassAccess;
  open: (subject: Subject) => void;
}

export function useDiscussionOpening(
  access: ClassAccess,
  detailsTitleId: string,
) {
  const { address, leave } = useKeptAddress(OpenDiscussionContext);
  // Whether a message is being written, with words in it, in the discussion last shown, which then
  // stays open whatever the address does, so Back loses no words, and showing another record asks
  // first.
  const [changing, setChanging] = useState(false);
  const [lastShown, setLastShown] = useState<Subject>();
  const writing = changing ? lastShown : undefined;
  const posting = useIsMutating({ mutationKey: postingKey }) > 0;
  const narrow = useNarrow();
  const lastValue =
    lastShown === undefined ? undefined : openDiscussionValue(lastShown);

  const forget = () => {
    setChanging(false);
    leave(address.note);
  };

  // Opens a record's discussion, unless a message being written in another is open, which keeps
  // focus instead.
  const start = (subject: Subject) => {
    if (writing !== undefined && writing.id !== subject.id) {
      focusSoon(discussionTitleId);
      return;
    }
    const kept = openDiscussionValue(subject);
    if (kept !== address.note) address.onNote(kept, false);
    focusSoon(discussionTitleId);
  };

  // The discussion to show: the one a message is being written in, or else the one the address
  // keeps, once its record is shown, if the role reads it. One asked for waits while no record is
  // shown, as while the page reads its records, unless it was shown already; any other is taken
  // out.
  const showing = (shown: string | undefined): Subject | undefined => {
    if (writing !== undefined) return writing;
    const kept = keptDiscussion(address.note);
    if (
      kept !== undefined &&
      shown === undefined &&
      address.note !== lastValue
    ) {
      return undefined;
    }
    if (
      kept === undefined ||
      kept.id !== shown ||
      !readsDiscussionsOf(access, kept.kind)
    ) {
      leave(address.note);
      return undefined;
    }
    return kept;
  };

  // The panel of the discussion open, given Fathom's own ID for the record shown, if any. Showing
  // another record, or none, closes it, unless a message is being written, which the page asks
  // about first, so it stays only when the address moved on its own, as by Back.
  const panel = (shown: string | undefined): SidePanel | undefined => {
    const shownNow = showing(shown);
    if (shownNow === undefined) return undefined;
    const value = openDiscussionValue(shownNow);
    if (value !== lastValue) setLastShown(shownNow);
    const stillShown = shown === shownNow.id;
    return {
      key: "discussion",
      id: discussionPanelId,
      name: "Discussion",
      node: (
        <DiscussionPanel
          key={`${shownNow.kind}-${shownNow.id}`}
          subject={shownNow}
          dataClass={discussionClass(access.dataClasses, shownNow.kind)}
          narrow={narrow}
          onChanged={setChanging}
          onClose={() => {
            setChanging(false);
            if (address.note === value) address.onNote(undefined, false);
            focusAfterBeside(stillShown, discussionOpenId, detailsTitleId);
          }}
        />
      ),
    };
  };

  // The discussion as a form the page gives up before going on, asking first while a message is
  // being written.
  const leaving: LeftForm = {
    saving: posting,
    question: writing === undefined ? undefined : messageQuestion,
    close: forget,
  };

  const opening: DiscussionOpening = { access, open: start };
  return { opening, panel, leaving };
}
