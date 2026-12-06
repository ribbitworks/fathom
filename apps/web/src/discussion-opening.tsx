// SPDX-License-Identifier: Apache-2.0

// Opening a record's discussion from the Discussion row of its details, in a panel stacked under
// them. The page holds this, since it draws both panels.

import { type ClassAccess, discussionClass } from "@fathom/shared";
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
  const [open, setOpen] = useState<Subject>();
  // Whether a message is being written, with words in it, so showing another record asks first.
  const [changing, setChanging] = useState(false);
  const posting = useIsMutating({ mutationKey: postingKey }) > 0;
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
          onClose={() => {
            forget();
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
    question: changing ? messageQuestion : undefined,
    close: forget,
  };

  const opening: DiscussionOpening = { access, open: start };
  return { opening, panel, leaving };
}
