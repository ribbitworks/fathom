// SPDX-License-Identifier: Apache-2.0

// Tests for spans of days and months as people read them.

import { describe, expect, it } from "vitest";
import {
  formatDayRange,
  formatMonthRange,
  joinsFromWords,
} from "./day-formats.ts";

describe("formatDayRange", () => {
  it("names the year once when both days share it", () => {
    expect(formatDayRange("2027-01-01", "2027-03-31")).toBe(
      "Jan 1 to Mar 31, 2027",
    );
  });

  it("names each year when they differ", () => {
    expect(formatDayRange("2026-12-01", "2027-01-31")).toBe(
      "Dec 1, 2026 to Jan 31, 2027",
    );
  });
});

describe("formatMonthRange", () => {
  it("joins two months with to", () => {
    expect(formatMonthRange("2027-01", "2027-03")).toBe("Jan 2027 to Mar 2027");
  });

  it("names one month alone", () => {
    expect(formatMonthRange("2027-03", "2027-03")).toBe("Mar 2027");
  });
});

describe("joinsFromWords", () => {
  it("says a planned hire can't join before its expected month", () => {
    expect(joinsFromWords("2027-03")).toBe("Can't join before Mar 2027");
  });
});
