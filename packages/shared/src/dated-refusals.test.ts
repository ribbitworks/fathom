// SPDX-License-Identifier: Apache-2.0

// Tests for the refusals of a change dated outside the days it may take effect.

import { describe, expect, it } from "vitest";
import {
  changesNotBefore,
  notAfterEnd,
  notBeforeStart,
} from "./dated-refusals.ts";

describe("a change dated outside its days", () => {
  it("names what can't change and the first day it can", () => {
    expect(changesNotBefore("manager", "2025-05-06")).toBe(
      "Changes to manager cannot be made before May 6, 2025.",
    );
  });

  it("names a person's start date", () => {
    expect(notBeforeStart("2026-01-15")).toBe(
      "Changes to this person cannot be made before Jan 15, 2026, their start date.",
    );
  });

  it("names a person's end date", () => {
    expect(notAfterEnd("2026-08-31")).toBe(
      "Changes to this person cannot be made after Aug 31, 2026, their end date.",
    );
  });
});
