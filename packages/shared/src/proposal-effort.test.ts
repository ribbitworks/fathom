// SPDX-License-Identifier: Apache-2.0

// Tests of a total of effort, and of a proposal's features' total.

import { describe, expect, it } from "vitest";
import { totalEffortHours } from "./effort.ts";
import { featuresEffort } from "./proposal-effort.ts";

const features = new Map(
  (
    [
      ["approvals", "Fictional Approvals", 560],
      ["voice", "Fictional Voice", 1220],
      ["unsized", "Fictional Unsized", null],
    ] as const
  ).map(([id, name, estimateHours]) => [id, { name, estimateHours }]),
);

describe("a total of effort", () => {
  it("adds the efforts given, leaving out those with none", () => {
    expect(totalEffortHours([560, null, 1220, undefined])).toBe(1780);
  });

  it("adds exactly to the hundredth of an hour", () => {
    expect(totalEffortHours([0.1, 0.2])).toBe(0.3);
  });

  it("is none when no effort is given", () => {
    expect(totalEffortHours([null, undefined])).toBeUndefined();
    expect(totalEffortHours([])).toBeUndefined();
  });

  it("is nothing when the efforts given are nothing", () => {
    expect(totalEffortHours([0, null])).toBe(0);
  });
});

describe("a proposal's features' effort", () => {
  it("adds up the efforts of the features it proposes, naming each", () => {
    expect(featuresEffort(["approvals", "voice"], features)).toEqual({
      hours: 1780,
      parts: [
        { name: "Fictional Approvals", hours: 560 },
        { name: "Fictional Voice", hours: 1220 },
      ],
    });
  });

  it("leaves out features without an effort, and those it can't see", () => {
    expect(
      featuresEffort(["approvals", "unsized", "hidden"], features),
    ).toEqual({
      hours: 560,
      parts: [{ name: "Fictional Approvals", hours: 560 }],
    });
  });

  it("is none when no feature it proposes has an effort", () => {
    expect(featuresEffort(["unsized"], features)).toEqual({
      hours: undefined,
      parts: [],
    });
    expect(featuresEffort([], features).hours).toBeUndefined();
  });
});
