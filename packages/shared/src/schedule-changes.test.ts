// SPDX-License-Identifier: Apache-2.0

// Tests for the rules for ending a schedule, for what one cycle's new length makes of a schedule
// and the releases and features on its cycles, and for a change of cycles over a record drafted to
// be removed.

import { describe, expect, it } from "vitest";
import { cyclesOf, endsBeforeFirstCycle, patternsForLength } from "./cycles.ts";
import {
  cycleLengthMoves,
  removingProblem,
  scheduleEndProblem,
} from "./schedule-changes.ts";

const quarters = {
  startsOn: "2027-01-01",
  length: 3,
  unit: "months",
  naming: "{YY}.{N}",
} as const;

const seesFeatures = ["features:view"] as const;
const seesConfiguration = ["configuration:view", "configuration:edit"] as const;

describe("ending a schedule", () => {
  const release = {
    type: "release",
    name: "Fictional Late",
    lastCycle: "2027-07-01",
  } as const;
  const feature = {
    type: "feature",
    name: "Fictional Feature",
    lastCycle: "2027-10-01",
  } as const;
  const releaseNamed = (name: string) =>
    `The release ${name} includes cycles after that day. Change the release first.`;

  it("lets a schedule keep going, whatever is planned on it", () => {
    expect(
      scheduleEndProblem([quarters], null, [release, feature], seesFeatures),
    ).toBeUndefined();
  });

  it("refuses a day before the first cycle starts, before anything planned", () => {
    expect(
      scheduleEndProblem([quarters], "2026-12-31", [release], seesFeatures),
    ).toBe(endsBeforeFirstCycle);
  });

  it("lets a schedule with no cycles end on any day", () => {
    expect(
      scheduleEndProblem([], "2026-12-31", [], seesFeatures),
    ).toBeUndefined();
  });

  it("refuses a day before the last cycle a release includes", () => {
    expect(
      scheduleEndProblem([quarters], "2027-06-30", [release], seesFeatures),
    ).toBe(releaseNamed("Fictional Late"));
  });

  it("refuses a day before the cycle a feature targets", () => {
    expect(
      scheduleEndProblem([quarters], "2027-09-30", [feature], seesFeatures),
    ).toBe(
      "The feature Fictional Feature targets a cycle after that day. Change the feature first.",
    );
  });

  it("names a release before a feature, whatever the order listed", () => {
    expect(
      scheduleEndProblem(
        [quarters],
        "2027-06-30",
        [feature, release],
        seesFeatures,
      ),
    ).toBe(releaseNamed("Fictional Late"));
  });

  it("names the release with the latest last cycle, whatever the order listed", () => {
    const latest = {
      ...release,
      name: "Fictional Latest",
      lastCycle: "2027-10-01",
    };
    expect(
      [
        [release, latest],
        [latest, release],
      ].map((planned) =>
        scheduleEndProblem([quarters], "2027-06-30", planned, seesFeatures),
      ),
    ).toEqual([
      releaseNamed("Fictional Latest"),
      releaseNamed("Fictional Latest"),
    ]);
  });

  it("names the first by name of those on the same last cycle, whatever the order listed", () => {
    const other = { ...release, name: "Fictional Alpha" };
    expect(
      [
        [release, other],
        [other, release],
      ].map((planned) =>
        scheduleEndProblem([quarters], "2027-06-30", planned, seesFeatures),
      ),
    ).toEqual([
      releaseNamed("Fictional Alpha"),
      releaseNamed("Fictional Alpha"),
    ]);
  });

  it("lets a schedule end on the day its last planned cycle starts", () => {
    expect(
      scheduleEndProblem(
        [quarters],
        "2027-10-01",
        [release, feature],
        seesFeatures,
      ),
    ).toBeUndefined();
  });

  it("names no release or feature to a role that can't see features", () => {
    expect(
      scheduleEndProblem(
        [quarters],
        "2027-09-30",
        [feature],
        seesConfiguration,
      ),
    ).toBe("Work is planned on cycles after that day.");
  });
});

describe("one cycle's new length", () => {
  const until = "2027-12-31";
  const schedule = {
    name: "Fictional Majors",
    patterns: [quarters],
    cycles: cyclesOf([quarters], until),
    until,
    endsOn: null,
  };
  const later = {
    name: "Fictional Later",
    firstCycle: "2027-07-01",
    lastCycle: "2027-10-01",
    shipsOn: null,
  };
  const shorter = { startsOn: "2027-04-01", length: 2, later: "move" } as const;

  it("gives the patterns for the length, and moves what is on later cycles", () => {
    const change = cycleLengthMoves(schedule, shorter, [later], seesFeatures);
    expect(change).toEqual({
      patterns: (
        patternsForLength([quarters], shorter) as { patterns: unknown[] }
      ).patterns,
      cycles: expect.any(Array) as unknown,
      moved: expect.any(Map) as unknown,
      moves: [
        { release: later, firstCycle: "2027-06-01", lastCycle: "2027-09-01" },
      ],
    });
  });

  it("refuses a day no cycle starts on, with no cycles made", () => {
    expect(
      cycleLengthMoves(
        schedule,
        { ...shorter, startsOn: "2027-02-01" },
        [later],
        seesFeatures,
      ),
    ).toEqual({ problem: "No cycle starts on that day." });
  });

  it("refuses moving work past the schedule's last day, with the cycles made", () => {
    const ending = {
      ...schedule,
      cycles: cyclesOf([quarters], until, until),
      endsOn: until,
    };
    const change = cycleLengthMoves(
      ending,
      { ...shorter, length: 6 },
      [later],
      seesFeatures,
    );
    expect([
      "problem" in change ? change.problem : undefined,
      change.cycles?.map(({ startsOn }) => startsOn),
    ]).toEqual([
      "Fictional Later would move past 2027-12-31, the day Fictional Majors ends.",
      ["2027-01-01", "2027-04-01", "2027-10-01"],
    ]);
  });
});

describe("a change of cycles over a record drafted to be removed", () => {
  const kept = { ...quarters, removing: false };
  const removing = { ...quarters, removing: true };
  const later = { ...quarters, startsOn: "2028-01-01" };
  const release = (removed: boolean) => ({
    type: "release" as const,
    name: "Fictional Rejected",
    lastCycle: "2027-07-01",
    removing: removed,
  });

  it("refuses rewriting a pattern drafted to be removed", () => {
    expect(
      removingProblem(
        [removing],
        [{ ...quarters, length: 2 }],
        [],
        seesFeatures,
      ),
    ).toBe(
      "These cycles are drafted to be removed. Discard that draft to change them.",
    );
  });

  it("lets a change leave a pattern drafted to be removed as it is", () => {
    expect(
      removingProblem([removing], [quarters, later], [], seesFeatures),
    ).toBeUndefined();
  });

  it.each([
    [
      "names the work to one who sees features",
      seesFeatures,
      "The release Fictional Rejected is drafted to be removed. Discard that draft to move it.",
    ],
    [
      "names no work to one who sees configuration alone",
      seesConfiguration,
      "Work planned on these cycles is drafted to be removed. Discard that draft first.",
    ],
  ])(
    "refuses moving work drafted to be removed, and %s",
    (_case, permissions, problem) => {
      expect(
        removingProblem([kept], [kept], [release(true)], permissions),
      ).toBe(problem);
    },
  );

  it("names the same work whatever order it is listed in", () => {
    // Given a feature and a release on moving cycles, both drafted to be removed
    const feature = {
      type: "feature" as const,
      name: "Fictional Feature",
      lastCycle: "2027-10-01",
      removing: true,
    };
    const both = [feature, release(true)];

    // When the change is judged with them listed either way round
    const named = [both, [...both].reverse()].map((moved) =>
      removingProblem([kept], [kept], moved, seesFeatures),
    );

    // Then the release is named each time, as releases come before features
    expect(named).toEqual([
      "The release Fictional Rejected is drafted to be removed. Discard that draft to move it.",
      "The release Fictional Rejected is drafted to be removed. Discard that draft to move it.",
    ]);
  });

  it("names a feature drafted to be removed as a feature", () => {
    const feature = {
      type: "feature" as const,
      name: "Fictional Feature",
      lastCycle: "2027-10-01",
      removing: true,
    };
    expect(removingProblem([kept], [kept], [feature], seesFeatures)).toBe(
      "The feature Fictional Feature is drafted to be removed. Discard that draft to move it.",
    );
  });

  it("lets work move when none of it is drafted to be removed", () => {
    expect(
      removingProblem([kept], [kept], [release(false)], seesFeatures),
    ).toBeUndefined();
  });
});
