// SPDX-License-Identifier: Apache-2.0

// Records named by an ID of their own beside their name, such as projects, and the choices of them a
// column offers.

import type { Choice, Show } from "@fathom/shared";
import type { DraftLike } from "./draft-marks.ts";
import { viewedDraft } from "./status-mark.tsx";

// A record that may have an ID of its own, such as a Project ID, beside its name.
export interface Identified {
  id: string;
  name: string;
  externalId?: string | null;
  draft?:
    | (Omit<DraftLike, "action"> & {
        action: NonNullable<DraftLike["action"]>;
        changed?: readonly string[];
        live?: object;
      })
    | undefined;
}

// The live name of a record whose draft renames it.
export const renamedFrom = ({ draft }: Identified): string | undefined =>
  draft?.action === "changed" &&
  draft.changed?.includes("name") === true &&
  draft.live !== undefined &&
  "name" in draft.live &&
  typeof draft.live.name === "string"
    ? draft.live.name
    : undefined;

// A record as a Draft view names it: by its live name under Live only, and once drafts are applied
// where its rename was rejected.
export function recordNamedIn<Rec extends Identified>(
  record: Rec,
  show: Show,
): Rec {
  const was = renamedFrom(record);
  return was !== undefined &&
    viewedDraft(record.draft, show).draft === undefined
    ? { ...record, name: was }
    : record;
}

// A choice of a record, which keeps the record so its ID can be shown apart from its name.
export interface IdentifiedChoice extends Choice {
  record: Identified;
}

export const isIdentifiedChoice = <Option extends object>(
  choice: Option,
): choice is Option & { record: Identified } =>
  "record" in choice &&
  typeof choice.record === "object" &&
  choice.record !== null &&
  "name" in choice.record;
