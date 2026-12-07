// SPDX-License-Identifier: Apache-2.0

// Tests for the kinds of record the change history shows.

import { describe, expect, it } from "vitest";
import { changedRecordKinds, privateRecordKinds } from "./changed-kinds.ts";
import { recordTypeSchema } from "./drafts.ts";

describe("the kinds of record the change history shows", () => {
  it("holds each of the plan's kinds and a private page's, once each", () => {
    expect(changedRecordKinds).toEqual(
      expect.arrayContaining([
        ...recordTypeSchema.options,
        ...privateRecordKinds,
      ]),
    );
    expect(new Set(changedRecordKinds).size).toBe(changedRecordKinds.length);
  });
});
