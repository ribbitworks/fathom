// SPDX-License-Identifier: Apache-2.0

// Projects and proposals as a reader who doesn't see some owners is shown them, live and drafted.
// Part of the data access layer.

import {
  type Draft,
  eachShown,
  type Recorded,
  wantsNoDraft,
} from "./draft-records.ts";
import type { KindState } from "./record-state.ts";

// Projects or proposals with an owner the reader doesn't see named by none, live and drafted, as a
// feature team's lead is. A draft whose owner then reads the same before and after, such as one
// adding a record with such an owner, changes no owner to the reader, and a changed record's draft
// changing nothing else is no draft. A rejection's reason may name them too, so it is left out.
export function withOwnersShown<
  State extends Pick<KindState, "live" | "drafts">,
>(state: State, hidden: ReadonlySet<string>): State {
  if (hidden.size === 0) return state;
  const { live, drafts } = state;
  const isHidden = (owner: unknown) =>
    typeof owner === "string" && hidden.has(owner);
  const shownRecord = (record: Recorded): Recorded =>
    isHidden(record.ownerId) ? { ...record, ownerId: null } : record;
  const shownDraft = (id: string, draft: Draft): Draft | undefined => {
    const before = live.get(id)?.ownerId;
    const drafted = "ownerId" in draft.fields;
    if (!drafted && draft.action !== "deleted") return draft;
    if (!isHidden(before) && !isHidden(draft.fields.ownerId)) return draft;
    const told = { ...draft, reason: null };
    if (!drafted) return told;
    const was = isHidden(before) ? null : (before ?? null);
    const now = isHidden(draft.fields.ownerId) ? null : draft.fields.ownerId;
    if (was !== now)
      return { ...told, fields: { ...draft.fields, ownerId: now } };
    const fields = { ...draft.fields };
    delete fields.ownerId;
    return wantsNoDraft({ ...draft, fields }) ? undefined : { ...told, fields };
  };
  return {
    ...state,
    live: new Map([...live].map(([id, record]) => [id, shownRecord(record)])),
    drafts: eachShown(drafts, shownDraft),
  };
}
