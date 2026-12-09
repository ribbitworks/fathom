// SPDX-License-Identifier: Apache-2.0

// Tests for who filled a planned hire, told with People, and when a People read counts as a view of
// the hiring plan.

import { describe, expect, it } from "vitest";
import { hiresFilledShown, hiringPlanShown } from "./hires-filled.ts";

const filledHire = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const filler = "3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f";
const otherHire = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const otherFiller = "6f1c2b9e-4d3a-4f8b-9c7e-2a1b3c4d5e6f";

describe("who filled a hire, told with People", () => {
  it("names the person who filled each hire, only for people the reader is shown", () => {
    const filled = new Map([
      [filledHire, filler],
      [otherHire, otherFiller],
    ]);

    expect(hiresFilledShown(filled, new Set([filler]))).toEqual({
      [filledHire]: filler,
    });
  });

  it("counts as showing the hiring plan by its hires or by who filled one, to a reader of the whole plan", () => {
    const none = {};
    const one = { [filledHire]: filler };
    expect(hiringPlanShown({ wholePlan: true, hires: 1, filled: none })).toBe(
      true,
    );
    expect(hiringPlanShown({ wholePlan: true, hires: 0, filled: one })).toBe(
      true,
    );
    expect(hiringPlanShown({ wholePlan: true, hires: 0, filled: none })).toBe(
      false,
    );
    expect(hiringPlanShown({ wholePlan: false, hires: 1, filled: one })).toBe(
      false,
    );
  });
});
