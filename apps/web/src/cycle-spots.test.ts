// SPDX-License-Identifier: Apache-2.0

// Unit tests for where cycles and releases fall on a table's timeline.

import { describe, expect, it } from "vitest";
import { cycleSpots, releaseSpots } from "./cycle-spots.ts";
import { releaseGroups, shipsWords } from "./projects.ts";
import { fictionalRelease, fictionalStream } from "./test-releases.ts";

const stream = fictionalStream({
  releases: [
    fictionalRelease({ id: "r1", shipsOn: "2027-03-15" }),
    // No cycle starts on this day, so the day it ships is not known.
    fictionalRelease({ id: "r2", lastCycle: "2027-02-01" }),
  ],
});

describe("where a cycle falls", () => {
  it("is over its days, named with its schedule", () => {
    const choice = `${stream.id} 2027-04-01`;
    expect(cycleSpots([choice], [stream])).toEqual([
      {
        first: "2027-04-01",
        last: "2027-06-30",
        words: "Fictional Majors: 27.2, Apr 1 to Jun 30, 2027",
        band: choice,
        named: true,
      },
    ]);
  });

  it("is nowhere for none, a cycle its schedule no longer has, or a schedule the reader isn't shown", () => {
    expect(cycleSpots([], [stream])).toEqual([]);
    expect(cycleSpots([`${stream.id} 2030-01-01`], [stream])).toEqual([]);
    expect(cycleSpots([`${stream.id} 2027-04-01`], [])).toEqual([]);
  });
});

describe("where a release falls", () => {
  const { ofRelease } = releaseGroups([stream]);

  it("is on the day it ships, named with its schedule and the day", () => {
    expect(releaseSpots(ofRelease.get("r1"))).toEqual([
      {
        first: "2027-03-15",
        last: "2027-03-15",
        words: `Fictional Majors: Fictional One, ${shipsWords("2027-03-15")}`,
        named: true,
      },
    ]);
  });

  it("is nowhere while the day isn't known, or for no release the reader is shown", () => {
    expect(releaseSpots(ofRelease.get("r2"))).toEqual([]);
    expect(releaseSpots(undefined)).toEqual([]);
  });
});
