// SPDX-License-Identifier: Apache-2.0

// Tests for each table's built-in column headings, which an added column can't take.

import { describe, expect, it } from "vitest";
import { builtInHeadingTaken, builtInHeadings } from "./column-headings.ts";

describe("a built-in column's heading", () => {
  it.each([
    ["projects", "Name"],
    ["projects", "project id"],
    ["projects", "  NEXT DELIVERY "],
    ["people", "Reports to"],
    ["features", "Staffed"],
    ["features", "Release"],
    ["activities", "Project"],
    ["proposals", "Proposal ID"],
    ["customers", "Features"],
    ["milestones", "Due"],
    ["releases", "Ships on"],
    ["schedules", "Features this cycle"],
    ["schedules", "key"],
    ["private", " Key"],
    ["projects", "actions"],
    ["people", "Actions"],
    ["private", "ACTIONS "],
  ] as const)(
    "is taken on %s by %j, case and spaces ignored",
    (table, name) => {
      expect(builtInHeadingTaken(table, name)).toBe(true);
    },
  );

  it.each([
    ["projects", "Proposal ID"],
    ["milestones", "Status"],
    ["releases", "Release date"],
    ["people", "Names"],
    ["features", ""],
    ["private", "Name"],
  ] as const)("is free on %s for %j", (table, name) => {
    expect(builtInHeadingTaken(table, name)).toBe(false);
  });

  it("names every table's columns once each, Key and Actions among them", () => {
    for (const headings of Object.values(builtInHeadings).map((names) =>
      names.map((heading) => heading.toLowerCase()),
    )) {
      expect(new Set(headings).size).toBe(headings.length);
      expect(headings).toContain("key");
      expect(headings).toContain("actions");
    }
  });
});
