// SPDX-License-Identifier: Apache-2.0

// Tests for which of a user's unpublished changes submitting asks for.

import { describe, expect, it } from "vitest";
import { submittingAllButRejected } from "./unpublished.ts";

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
