// SPDX-License-Identifier: Apache-2.0

// Tests for a Duration column's cells: a length's size, its amount in the column's unit, how it is
// shown, read, pasted and exported, empty or not.

import { describe, expect, it } from "vitest";
import { cellKinds } from "./cell-kinds.tsx";
import {
  chooseLengthUnit,
  lengthDays,
  lengthIn,
  lengthText,
  lengthUnit,
  shownBound,
  shownLength,
  splitLength,
  typeLength,
  unitName,
} from "./duration-cells.ts";
import { exportValue } from "./exports.ts";

const inWeeks = { lengths: { own: "d", shown: "wk" } } as const;
const asTyped = { lengths: { own: "mo", shown: undefined } } as const;

describe("a length's size and amount", () => {
  it("is nothing for an empty cell", () => {
    expect(lengthDays("")).toBe(0);
    expect(lengthIn(inWeeks, "")).toBe(0);
  });

  it("is in the unit shown, or the column's own while shown as typed, or days for neither", () => {
    expect(lengthUnit(inWeeks)).toBe("wk");
    expect(lengthUnit(asTyped)).toBe("mo");
    expect(lengthUnit({})).toBe("d");
    expect(lengthIn(inWeeks, "14 d")).toBe(2);
  });

  it("is shown as typed while the column shows lengths as typed, or for an empty cell", () => {
    expect(shownLength(asTyped, "2 wk", 1)).toBe("2 wk");
    expect(shownLength(inWeeks, "", 1)).toBe("");
    expect(shownLength(inWeeks, "10 d", 1)).toBe("1.4 wk");
  });
});

describe("a length in a form or panel", () => {
  it.each(["3 mo", "−10 d", "", "1.5"])(
    "is split into its amount and unit, and put back whole: %j",
    (value) => {
      expect(lengthText(splitLength(value, "wk"))).toBe(value);
    },
  );

  it("shows a unit typed in the menu, and drops it once another is chosen", () => {
    expect(typeLength("", "mo")).toEqual({ text: "", unit: "mo" });
    const typed = typeLength("10 wd", "d");
    expect(typed).toEqual({ text: "10 wd", unit: "wd" });
    expect(chooseLengthUnit(typed, "wk")).toEqual({ text: "10", unit: "wk" });
  });
});

describe("a filter's bound", () => {
  it("is named in the unit it was typed in, as a whole amount of it, counting back with a minus sign", () => {
    expect(shownBound(inWeeks, 7, "wd")).toBe("5 wd");
    expect(shownBound(inWeeks, 14, "d")).toBe("14 d");
    expect(shownBound(inWeeks, 91.3125, "mo")).toBe("3 mo");
    expect(shownBound(asTyped, -30.4375, "mo")).toBe("−1 mo");
  });

  it("is named in the unit shown to the column's places when typed in none", () => {
    expect(shownBound({ ...inWeeks, places: 2 }, 91.3125, undefined)).toBe(
      "13.04 wk",
    );
    expect(shownBound(inWeeks, 91.3125, undefined)).toBe("13 wk");
  });
});

describe("a unit's name", () => {
  it.each([
    ["d", "calendar days"],
    ["wd", "working days"],
    ["wk", "weeks"],
    ["mo", "months"],
  ] as const)("names %s as %s", (unit, name) => {
    expect(unitName(unit)).toBe(name);
  });
});

describe("a Duration cell", () => {
  const { duration } = cellKinds;
  const column = {
    key: "f1",
    label: "Notice given",
    choices: [],
    multiple: false,
    required: false,
  };

  it("shows a length as typed in a draft's details", () => {
    expect(duration.inDetail(column, "−1 mo")).toBe("−1 mo");
  });

  it("takes pasted text as typed, trimmed", () => {
    expect(duration.pasted(column, " 2 wk ")).toEqual({ value: "2 wk" });
  });

  it("saves a bare number in days for a column naming no unit", () => {
    expect(duration.change("f1", "3")).toEqual({
      durations: { f1: { amount: 3, unit: "d" } },
    });
  });

  it("is exported as an amount of the unit shown, whole for a column naming no places", () => {
    expect(
      exportValue(
        {
          ...column,
          kind: "duration",
          value: () => "10 d",
          lengths: inWeeks.lengths,
        },
        {},
      ),
    ).toBe("1");
  });
});
