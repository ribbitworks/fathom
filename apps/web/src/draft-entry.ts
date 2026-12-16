// SPDX-License-Identifier: Apache-2.0

// One entry of the Drafts page: a draft of any kind, with its record, maker, state and changes.

import {
  allOf,
  type ColumnTable,
  type Decided,
  type DraftKind,
  type DraftState,
  type PersonDraft,
} from "@fathom/shared";
import { setsBack } from "./draft-marks.ts";
import type { DraftPlace } from "./draft-places.ts";
import { type DraftTarget, targetSelection } from "./draft-targets.ts";
import type { DraftSelection } from "./drafts.ts";
import { makerNames } from "./names.ts";
import type { Phrase } from "./phrase.tsx";

// A draft on the page, of any kind: its record, by kind and name, who made it, what it changes, and
// why it was rejected, with the draft it selects.
export interface Entry {
  key: string;
  madeAt: string | null;
  // What the draft does, as its dot's tip says; none for a new order.
  action: PersonDraft["action"] | undefined;
  state: DraftState;
  who: string;
  kind: DraftKind;
  // What deciding it needs: its kind, with the table of its column, or of the column it was made with.
  decided: Decided;
  // The record's name, with what it belongs to where its name alone may not say, such as a choice's
  // list.
  name: string;
  // The record's colour, for a team or release that has one.
  colour?: string | null;
  details: Phrase[];
  // The same as setting them back words them, where reversing the details can't say it.
  setBackDetails?: Phrase[];
  // Why a rejected draft was rejected, when it says.
  reason: string | undefined;
  // The user's own changes, which nobody may decide until they publish them.
  unpublished: boolean;
  // Set on the user's own change taking back the published draft under it.
  takesBack?: true;
  // Set where that only sets its values back to the live ones.
  setsBack?: true;
  // Holds a change this user submitted, whose role does not let them approve their own.
  needsOtherApprover: boolean;
  // Whether the user may discard it, as the server says.
  discardable: boolean;
  target: DraftTarget;
  selects: DraftSelection;
  place: DraftPlace;
}

// A draft as an entry, with what its record's kind says of it.
export function entry(
  key: string,
  draft: {
    action?: PersonDraft["action"];
    state: DraftState;
    reason?: string | undefined;
    madeBy: string | null;
    madeAs?: string | null | undefined;
    madeAt: string | null;
    editors?: (string | null)[] | undefined;
    unpublished?: boolean | undefined;
    needsOtherApprover?: boolean | undefined;
    discardable?: boolean | undefined;
    madeWith?: ColumnTable | undefined;
    saving?: boolean | undefined;
    takesBack?: true | undefined;
    shared?: { action?: string | undefined } | undefined;
  },
  kind: DraftKind,
  name: string,
  details: Phrase[],
  target: DraftTarget,
  place: DraftPlace,
): Entry {
  return {
    key,
    madeAt: draft.madeAt,
    action: draft.action,
    state: draft.state,
    // Everyone who changed the draft, since several people's changes to one record make one draft.
    // A private change setting them back is its maker's alone.
    who: allOf(
      makerNames(setsBack(draft) ? { ...draft, editors: undefined } : draft),
    ),
    kind,
    decided: {
      kind,
      table:
        typeof place === "object" && place.kind === "column"
          ? place.table
          : draft.madeWith,
    },
    name,
    details,
    reason: draft.state === "rejected" ? draft.reason : undefined,
    unpublished: draft.unpublished === true,
    ...(draft.takesBack === true ? { takesBack: true as const } : {}),
    ...(setsBack(draft) ? { setsBack: true as const } : {}),
    needsOtherApprover: draft.needsOtherApprover === true,
    discardable: draft.discardable === true,
    target,
    selects: targetSelection(target),
    place,
  };
}
