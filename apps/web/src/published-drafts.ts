// SPDX-License-Identifier: Apache-2.0

// A private change's draft as the published draft it stands over, for each kind's row as everyone
// else sees it, where a table works that row out itself.

import type { GridDraft } from "./record-table.ts";

// The published draft a private change stands over, as a read sends it beside the change, and who
// made it where the read names them.
interface PublishedOver {
  action: NonNullable<GridDraft["shared"]>["action"];
  state: GridDraft["state"];
  reason?: string | undefined;
  changedBy?: Record<string, string | null> | undefined;
  madeBy?: string | null;
  madeAs?: string | null | undefined;
  madeAt?: string | null;
}

// A private change's draft as the published draft it stands over, no longer the user's: what that
// does, its state, reason and who changed each value. Who made it last is still the private
// change's maker, as on every table's row as everyone else sees it, unless the read names the
// published draft's own, for drafts naming no one for each value.
export function asPublishedDraft<Draft extends object>(
  draft: Draft,
  { action, state, reason, changedBy, madeBy, madeAs, madeAt }: PublishedOver,
) {
  return {
    ...draft,
    action,
    state,
    reason,
    changedBy,
    ...(madeBy === undefined ? {} : { madeBy, madeAs, madeAt }),
    unpublished: undefined,
    takesBack: undefined,
    shared: undefined,
  };
}
