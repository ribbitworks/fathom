// SPDX-License-Identifier: Apache-2.0

// Unit tests for naming the cycles the change history's values hold.

import { describe, expect, it } from "vitest";
import type { Actor } from "../access.ts";
import type { StoredChange } from "./changes.ts";
import type { HistoryReader } from "./history-names.ts";
import { nameCycles, unnamed } from "./history-cycles.ts";

const unread = {
  select: () => {
    throw new Error("read");
  },
  selectDistinctOn: () => {
    throw new Error("read");
  },
} as unknown as HistoryReader;

const change = (field: string): StoredChange => ({
  id: 1,
  changeSetId: "10000000-0000-4000-8000-000000000001",
  recordType: "feature",
  recordId: "feature-1",
  action: "changed",
  field,
  tier: "general",
  oldValue: "Fictional",
  newValue: "Fictional Feature",
  draft: false,
  keepsDraft: false,
  takesBackOwn: false,
  takesBack: null,
  peopleDays: null,
});

describe("nameCycles", () => {
  it("reads nothing where no change holds a cycle", async () => {
    expect(await nameCycles(unread, {} as Actor, [change("name")])).toBe(
      unnamed,
    );
  });
});
