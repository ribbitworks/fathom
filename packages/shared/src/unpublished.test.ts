// SPDX-License-Identifier: Apache-2.0

// Tests for which of a user's unpublished changes submitting asks for, and the key of a value kept
// on publishing.

import { describe, expect, it } from "vitest";
import { resolutionKey, submittingAllButRejected } from "./unpublished.ts";

describe("submitting someone's changes but the rejected ones", () => {
  const change = (key: string, reason?: string) => ({
    subject: key,
    key,
    linked: [],
    ...(reason === undefined ? {} : { reason }),
  });

  it("asks for every change when none is rejected", () => {
    expect(submittingAllButRejected([change("person p")])).toEqual({});
  });

  it("asks for only those not rejected, and for none when all are", () => {
    expect(
      submittingAllButRejected([
        change("person p"),
        change("person q", "Fictional reason"),
      ]),
    ).toEqual({ drafts: { people: ["p"] } });
    expect(
      submittingAllButRejected([change("person q", "Fictional reason")]),
    ).toEqual({ drafts: {} });
  });
});

describe("a value kept on publishing", () => {
  it("has a key of its own for each field, and for its whole record", () => {
    const record = { recordType: "person", recordId: "p1" };
    const keys = [
      resolutionKey(record),
      resolutionKey({ ...record, field: "name" }),
      resolutionKey({ ...record, field: "teamName" }),
      resolutionKey({ ...record, recordId: "p2" }),
    ];

    expect(new Set(keys).size).toBe(keys.length);
    expect(resolutionKey({ ...record, field: undefined })).toBe(keys[0]);
  });
});
