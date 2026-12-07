// SPDX-License-Identifier: Apache-2.0

// Tests for following a Record column's linked records to the pages that show them.

import { describe, expect, it, vi } from "vitest";
import { linkedRecords } from "./record-links.ts";

describe("linkedRecords", () => {
  const follow = () => ({
    showRecord: vi.fn(),
    showPerson: vi.fn(),
    showHire: vi.fn(),
  });

  it("follows a planned hire by its own address", () => {
    const followed = follow();
    linkedRecords(followed)({ key: "f1", linksTo: "planned_hires" })?.("h1");
    expect(followed.showHire).toHaveBeenCalledWith("h1");
    expect(followed.showPerson).not.toHaveBeenCalled();
  });

  it("follows a project to its tab of the plan", () => {
    const followed = follow();
    linkedRecords(followed)({ key: "f1", linksTo: "projects" })?.("r1");
    expect(followed.showRecord).toHaveBeenCalledWith("projects", "r1");
  });

  it.each(["releases", "schedules", "feature_teams"] as const)(
    "follows no link to %s",
    (linksTo) => {
      expect(linkedRecords(follow())({ key: "f1", linksTo })).toBeUndefined();
    },
  );
});
