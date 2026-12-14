// SPDX-License-Identifier: Apache-2.0

// Tests of Capacity's Features grouped by project and by release.

import { describe, expect, it } from "vitest";
import { formatDay } from "./day-formats.ts";
import {
  fictionalRelease,
  fictionalStream,
  streamId,
} from "./test-releases.ts";
import { byProject, byRelease } from "./work-groupings.ts";
import type { WorkRow } from "./work-rows.ts";

const rowOf = (work: Partial<WorkRow["work"]>) => ({ work }) as WorkRow;

describe("grouping work by project", () => {
  const grouping = byProject([
    { id: "crane", name: "Crane Control", externalId: "P-2002" },
    { id: "anchor", name: "Anchor Tracking", externalId: "P-2001" },
    { id: "unnumbered", name: "Buoy Survey", externalId: null },
  ]);
  const labels = (work: Partial<WorkRow["work"]>) =>
    grouping.of(rowOf(work)).map(({ label }) => label);

  it("puts work under each project needing it", () => {
    expect(labels({ projectIds: ["crane", "anchor"] })).toEqual([
      "P-2002 Crane Control",
      "P-2001 Anchor Tracking",
    ]);
  });

  it("orders the projects by their names as shown", () => {
    const ranks = (id: string) =>
      grouping.of(rowOf({ projectIds: [id] }))[0].rank;
    expect(["unnumbered", "anchor", "crane"].map((id) => ranks(id))).toEqual([
      0, 1, 2,
    ]);
  });

  it("names a project without an ID by its name", () => {
    expect(labels({ projectIds: ["unnumbered"] })).toEqual(["Buoy Survey"]);
  });

  it("puts work no project needs under No project", () => {
    expect([
      labels({ projectIds: [] }),
      labels({}),
      labels({ projectIds: ["unlisted"] }),
    ]).toEqual([["No project"], ["No project"], ["No project"]]);
  });
});

describe("grouping work by release", () => {
  const stream = fictionalStream({
    releases: [
      fictionalRelease({ id: "first", lastCycle: "2027-04-01" }),
      // Its only cycle is the first release's, so it heads no group.
      fictionalRelease({ id: "overlapped", name: "Fictional Overlapped" }),
      fictionalRelease({
        id: "second",
        name: "Fictional Two",
        firstCycle: "2027-07-01",
        lastCycle: "2027-07-01",
        shipsOn: "2027-08-15",
      }),
    ],
  });
  const grouping = byRelease([stream], "both");
  const label = (work: Partial<WorkRow["work"]>) =>
    grouping.of(rowOf(work))[0].label;

  it("puts a feature under the release of the cycle it targets", () => {
    expect(label({ target: { streamId, startsOn: "2027-04-01" } })).toBe(
      `Fictional Majors: Fictional One, ships ${formatDay("2027-06-30")}`,
    );
  });

  it("puts an activity under its release", () => {
    expect(label({ releaseId: "second" })).toBe(
      `Fictional Majors: Fictional Two, ships ${formatDay("2027-08-15")}`,
    );
  });

  it("puts work in Later, or in no release, under No release", () => {
    expect([
      label({ target: null }),
      label({}),
      label({ releaseId: "overlapped" }),
      label({ target: { streamId: "unlisted", startsOn: "2027-01-01" } }),
    ]).toEqual(["No release", "No release", "No release", "No release"]);
  });
});
