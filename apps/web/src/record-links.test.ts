// SPDX-License-Identifier: Apache-2.0

// Tests for following a Record column's linked records to the pages that show them, and links to
// a record's discussion.

import { describe, expect, it, vi } from "vitest";
import { discussionLink, linkedRecords } from "./record-links.ts";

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

describe("discussionLink", () => {
  const subject = { kind: "feature", id: "r1" } as const;

  it("links to the record by its key, with its discussion open", () => {
    expect(discussionLink({ kind: "feature", keyNumber: 7 }, subject)).toEqual({
      to: "/go/$kind/$keyNumber",
      params: { kind: "feature", keyNumber: "7" },
      search: { discussion: "feature.r1" },
    });
  });

  it("opens it at a message, if given", () => {
    expect(
      discussionLink({ kind: "feature", keyNumber: 7 }, subject, "m1").search,
    ).toEqual({ discussion: "feature.r1", at: "m1" });
  });
});
