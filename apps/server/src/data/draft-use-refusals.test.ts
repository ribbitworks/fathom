// SPDX-License-Identifier: Apache-2.0

// Tests for the refusals of discarding or rejecting what other drafts use.

import { describe, expect, it } from "vitest";
import { usedByDrafts, usedTogether } from "./draft-use-refusals.ts";

describe("what other drafts use", () => {
  it("can't be discarded, naming what they use and what to do", () => {
    expect(usedByDrafts("this choice")).toBe(
      "Other drafts use this choice, so this choice can't be discarded until they no longer do.",
    );
  });

  it("is rejected only with them", () => {
    expect(usedTogether).toBe(
      "Other drafts use these, so all of them must be rejected together.",
    );
  });
});
