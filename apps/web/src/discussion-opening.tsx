// SPDX-License-Identifier: Apache-2.0

// Opening a record's discussion from the Discussion row of its details, or from the page's address,
// in a panel stacked under them. The page holds this, since it draws both panels.

import {
  type ClassAccess,
  discussionClass,
  readsDiscussionsOf,
} from "@fathom/shared";
import { useIsMutating } from "@tanstack/react-query";
import { useContext, useEffect, useState } from "react";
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
  type OpenNoteAddress,
  openDiscussionValue,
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
  const given = useContext(OpenDiscussionContext);
  const [ownAddress, setOwnAddress] = useState<string>();
  const address: OpenNoteAddress = given ?? {
    note: ownAddress,
    onNote: setOwnAddress,
  };
  // Whether a message is being written, with words in it, in the discussion last shown, which then
  // stays open whatever the address does, so Back loses no words, and showing another record asks
  // first.
  const [changing, setChanging] = useState(false);
  const [lastShown, setLastShown] = useState<Subject>();
  const writing = changing ? lastShown : undefined;
  const posting = useIsMutating({ mutationKey: postingKey }) > 0;
  const narrow = useNarrow();
  // An address naming a discussion not shown, taken out once the page is drawn.
  const [leftBehind, setLeftBehind] = useState<string>();
  if (leftBehind !== undefined && leftBehind !== address.note) {
    setLeftBehind(undefined);
  }
  const leave = () => {
    if (address.note !== undefined && address.note !== leftBehind) {
      setLeftBehind(address.note);
    }
  };
  const { onNote } = address;
  useEffect(() => {
    if (leftBehind !== undefined) onNote(undefined, true);
  }, [leftBehind, onNote]);

  const forget = () => {
    setChanging(false);
    leave();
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
  // keeps, once its record is shown, if the role reads it. Any other the address keeps is taken out.
  const showing = (shown: string | undefined): Subject | undefined => {
    if (writing !== undefined) return writing;
    const kept = keptDiscussion(address.note);
    if (kept !== undefined && shown === undefined) return undefined;
    if (
      kept === undefined ||
      kept.id !== shown ||
      !readsDiscussionsOf(access, kept.kind)
    ) {
      leave();
      return undefined;
    }
    return kept;
  };

  // The panel of the discussion open, given Fathom's own ID for the record shown, if any. Showing
  // another record closes it, unless a message is being written, which the page asks about first,
  // so it stays only when the address moved on its own, as by Back.
  const panel = (shown: string | undefined): SidePanel | undefined => {
    const shownNow = showing(shown);
    if (shownNow === undefined) return undefined;
    if (lastShown?.kind !== shownNow.kind || lastShown.id !== shownNow.id) {
      setLastShown(shownNow);
    }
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
            if (address.note !== undefined) address.onNote(undefined, false);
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
