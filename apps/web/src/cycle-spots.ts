// SPDX-License-Identifier: Apache-2.0

// Where the cycles and releases a record names fall on a table's timeline: a cycle over its days, and
// a release on the day it ships, from the schedules the page has read.

import { cycleOf, type ReleaseStream, withSchedule } from "@fathom/shared";
import { formatDayRange } from "./day-formats.ts";
import { type ReleaseGroup, targetOf } from "./projects.ts";
import type { ColumnSpot } from "./timeline-spots.ts";

// Each cycle chosen, as a cell holds it, over its days; none for one no schedule holds any more.
export const cycleSpots = (
  chosen: readonly string[],
  streams: readonly ReleaseStream[],
): ColumnSpot[] =>
  chosen.flatMap((choice) => {
    const { targetStreamId, targetCycle } = targetOf(choice);
    const stream = streams.find(({ id }) => id === targetStreamId);
    const cycle = cycleOf(targetStreamId, targetCycle, streams);
    if (stream === undefined || cycle === undefined) return [];
    const { startsOn, endsOn, name } = cycle;
    return [
      {
        first: startsOn,
        last: endsOn,
        words: `${withSchedule(stream, name)}, ${formatDayRange(startsOn, endsOn)}`,
        band: choice,
        named: true,
      },
    ];
  });

// The day a release ships, in the words that head its features; none for cycles in no release.
export const releaseSpots = (group: ReleaseGroup | undefined): ColumnSpot[] =>
  group?.shipsOn === undefined
    ? []
    : [
        {
          first: group.shipsOn,
          last: group.shipsOn,
          words: group.label,
          named: true,
        },
      ];
