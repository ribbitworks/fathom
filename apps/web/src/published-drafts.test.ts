// SPDX-License-Identifier: Apache-2.0

// Unit tests for a private change's draft as the published draft it stands over.

import { describe, expect, it } from "vitest";
import { asPublishedDraft } from "./published-drafts.ts";

describe("a private change's draft as the published draft it stands over", () => {
  const mine = {
    id: "row-1",
    action: "changed",
    state: "waiting",
    madeBy: "Fictional Maker",
    unpublished: true,
    takesBack: true,
  };

  it("takes the published draft's maker where the read names them", () => {
    expect(
      asPublishedDraft(mine, {
        action: "created",
        state: "rejected",
        reason: "Too soon",
        madeBy: "Fictional Other",
        madeAs: "Engineering Manager",
        madeAt: "2027-01-04T10:00:00.000Z",
      }),
    ).toEqual({
      id: "row-1",
      action: "created",
      state: "rejected",
      reason: "Too soon",
      changedBy: undefined,
      madeBy: "Fictional Other",
      madeAs: "Engineering Manager",
      madeAt: "2027-01-04T10:00:00.000Z",
      unpublished: undefined,
      takesBack: undefined,
      shared: undefined,
    });
  });

  it("keeps the private change's maker where the read names none", () => {
    expect(
      asPublishedDraft(mine, { action: "changed", state: "waiting" }),
    ).toMatchObject({ madeBy: "Fictional Maker", unpublished: undefined });
  });
});
