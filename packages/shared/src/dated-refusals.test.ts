// SPDX-License-Identifier: Apache-2.0

// Tests for the refusals of a change dated outside the days it may take effect.

import { describe, expect, it } from "vitest";
import {
  changesNotBefore,
  notAfterEnd,
  notBeforeStart,
  notOnOtherDay,
} from "./dated-refusals.ts";

describe("a change dated outside its days", () => {
  it("names what can't change and the first day it can", () => {
    expect(changesNotBefore("manager", "May 6, 2025")).toBe(
      "Changes to manager cannot be made before May 6, 2025.",
    );
  });

  it("names a person's start date", () => {
    expect(notBeforeStart("Jan 15, 2026")).toBe(
      "Changes to this person cannot be made before Jan 15, 2026, their start date.",
    );
  });

  it("names a person's end date", () => {
    expect(notAfterEnd("Aug 31, 2026")).toBe(
      "Changes to this person cannot be made after Aug 31, 2026, their end date.",
    );
  });

  it("names what this role can't change on a later or an earlier day", () => {
    expect(notOnOtherDay("manager", true)).toBe(
      "This role can't change manager on a later day.",
    );
    expect(notOnOtherDay("Position", false)).toBe(
      "This role can't change Position on an earlier day.",
    );
  });
});
