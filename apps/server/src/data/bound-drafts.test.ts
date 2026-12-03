// SPDX-License-Identifier: Apache-2.0

// Unit tests for the drafts approved together, and those discarded together.

import type { RecordRef } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { discardedWith, withUsedRecords } from "./bound-drafts.ts";
import {
  draft,
  kindState,
  recordsState,
  release,
  twoStreams,
} from "./test-records-state.ts";

const on = (cycle: string) => ({ firstCycle: cycle, lastCycle: cycle });

describe("two releases drafted onto each other's cycles", () => {
  const [first, second] = ["2027-01-01", "2027-04-01"];
  const state = recordsState({
    ...twoStreams(),
    release: kindState(
      [
        ["alpha", release("Fictional Alpha", first, first)],
        ["beta", release("Fictional Beta", second, second)],
      ],
      [
        ["alpha", draft("changed", on(second))],
        ["beta", draft("changed", on(first))],
      ],
    ),
  });
  const alpha: RecordRef = { type: "release", id: "alpha" };
  const beta: RecordRef = { type: "release", id: "beta" };

  it("are approved together", () => {
    expect(withUsedRecords(state, [alpha])).toEqual([alpha, beta]);
  });

  it("are each discarded alone", () => {
    expect(discardedWith(state, alpha)).toEqual([alpha]);
  });
});
