// SPDX-License-Identifier: Apache-2.0

// Tests for the whole months a timeline covers, where release streams' cycles and releases fall on
// it, how its axis is cut and named, and its quarters.

import { describe, expect, it } from "vitest";
import {
  fictionalCycle,
  fictionalRelease,
  fictionalStream,
} from "./test-releases.ts";
import { recordDraft } from "./test-support.tsx";
import type { ReleaseStream } from "@fathom/shared";
import {
  axisScale,
  dayRange,
  markMove,
  releaseLayer,
  releaseLayerRange,
  spannedRanges,
  timelineAxis,
  timelineFrame,
  timelineQuarters,
} from "./timeline.ts";

const stream = fictionalStream();

// A timeline showing only the release layer, with its rows, as the Releases page shows it.
function releasesOnlyTimeline(
  streams: readonly ReleaseStream[],
  today: string,
) {
  const range = releaseLayerRange(streams);
  const frame = timelineFrame(range === undefined ? [] : [range], today);
  return frame && { ...frame, rows: releaseLayer(streams, frame.from) };
}

describe("a timeline's frame", () => {
  it("covers the whole months holding every range given", () => {
    expect(
      timelineFrame(
        [
          { first: "2027-02-10", last: "2027-03-05" },
          { first: "2027-01-20", last: "2027-01-25" },
        ],
        "2027-02-01",
      ),
    ).toEqual({ from: "2027-01-01", days: 90, today: 31 });
  });

  it.each([
    ["after", "2027-01-15", { from: "2026-12-01", days: 62, today: 3 }],
    ["before", "2025-03-01", { from: "2025-03-01", days: 671, today: 643 }],
  ])(
    "takes in today's month when every range is %s it, so the today line shows",
    (_, day, frame) => {
      expect(timelineFrame([{ first: day, last: day }], "2026-12-04")).toEqual(
        frame,
      );
    },
  );

  it("makes a range only of a first and a last day", () => {
    expect(dayRange("2027-01-01", "2027-02-01")).toEqual({
      first: "2027-01-01",
      last: "2027-02-01",
    });
    expect(dayRange(undefined, "2027-02-01")).toBeUndefined();
    expect(dayRange("2027-01-01", undefined)).toBeUndefined();
  });

  it("has nothing to cover when no range is given", () => {
    expect(timelineFrame([], "2027-02-01")).toBeUndefined();
  });

  it("spans the days of what it draws, leaving out what has none", () => {
    const drawn = { first: "2027-02-10", last: "2027-03-05" };
    expect(
      spannedRanges([drawn, undefined], {
        first: "2026-01-01",
        last: "2028-01-01",
      }),
    ).toEqual([drawn]);
  });

  it("spans the days given for an empty view while it draws nothing", () => {
    const whileEmpty = { first: "2026-01-01", last: "2028-01-01" };
    expect(spannedRanges([undefined], whileEmpty)).toEqual([whileEmpty]);
    expect(spannedRanges([undefined], undefined)).toEqual([]);
  });

  it("is cut into quarters, the first and last cut short by its ends", () => {
    const frame = timelineFrame(
      [{ first: "2026-12-14", last: "2027-04-10" }],
      "2027-02-01",
    );
    expect(
      timelineQuarters(frame as NonNullable<typeof frame>).map(
        ({ label, short, at, days }) =>
          `${label} ${String(at)}+${String(days)} ${short}`,
      ),
    ).toEqual(["Q4 2026 0+31 Q4", "Q1 2027 31+90 Q1", "Q2 2027 121+30 Q2"]);
  });
});

describe("the timeline of release streams", () => {
  const minors = fictionalStream({
    id: "s2",
    name: "Fictional Minors",
    cycles: [fictionalCycle("M1", "2026-12-14", "2027-01-10")],
  });

  it("lays every stream's cycles on one axis of whole months", () => {
    const layout = releasesOnlyTimeline(
      [
        stream,
        minors,
        fictionalStream({ id: "s4", name: "Fictional Empty", cycles: [] }),
      ],
      "2027-02-15",
    );
    expect(layout?.days).toBe(31 + 365);
    expect(layout?.from).toBe("2026-12-01");
    expect(layout?.rows.map((row) => row.stream.name)).toEqual([
      "Fictional Majors",
      "Fictional Minors",
    ]);
    expect(
      layout?.rows.map((row) =>
        row.cycles.map(({ name, at, days }) => ({ name, at, days })),
      ),
    ).toEqual([
      [
        { name: "27.1", at: 31, days: 90 },
        { name: "27.2", at: 121, days: 91 },
        { name: "27.3", at: 212, days: 92 },
        { name: "27.4", at: 304, days: 92 },
      ],
      [{ name: "M1", at: 13, days: 28 }],
    ]);
  });

  it("marks where a stream that ends has its last day, and nothing for one that keeps going", () => {
    const ending = fictionalStream({ endsOn: "2027-05-15" });
    const layout = releasesOnlyTimeline([ending, minors], "2027-02-15");
    expect(layout?.rows.map(({ end }) => end)).toEqual([
      { day: "2027-05-15", at: 31 + 31 + 28 + 31 + 30 + 15 },
      undefined,
    ]);
  });

  it("spans each release across its cycles, to the end of the day it ships", () => {
    const layout = releasesOnlyTimeline(
      [
        fictionalStream({
          releases: [
            fictionalRelease({ lastCycle: "2027-04-01" }),
            fictionalRelease({
              id: "r2",
              name: "Fictional Two",
              firstCycle: "2027-07-01",
              lastCycle: "2027-07-01",
              shipsOn: "2027-08-14",
            }),
            fictionalRelease({
              id: "r3",
              name: "Fictional Four",
              firstCycle: "2027-10-01",
              lastCycle: "2027-10-01",
            }),
            fictionalRelease({
              id: "r4",
              name: "Fictional Far",
              firstCycle: "2031-01-01",
              lastCycle: "2031-01-01",
            }),
          ],
        }),
      ],
      "2027-02-15",
    );
    expect(
      layout?.rows[0]?.releases.map(
        ({ release, cycleWords, shipsOn, at, days, shipsAt }) => ({
          name: release.name,
          cycleWords,
          shipsOn,
          at,
          days,
          shipsAt,
        }),
      ),
    ).toEqual([
      {
        name: "Fictional One",
        cycleWords: "27.1 to 27.2",
        shipsOn: "2027-06-30",
        at: 0,
        days: 181,
        shipsAt: 181,
      },
      {
        name: "Fictional Two",
        cycleWords: "27.3",
        shipsOn: "2027-08-14",
        at: 181,
        days: 92,
        shipsAt: 226,
      },
      {
        name: "Fictional Four",
        cycleWords: "27.4",
        shipsOn: "2027-12-31",
        at: 273,
        days: 92,
        shipsAt: 365,
      },
    ]);
  });

  it("lays out, beside live, each release a draft moves as it is live", () => {
    const moved = fictionalStream({
      releases: [
        fictionalRelease({
          firstCycle: "2027-04-01",
          lastCycle: "2027-04-01",
          draft: recordDraft({ changed: ["firstCycle", "lastCycle"] }),
        }),
        fictionalRelease({
          id: "r2",
          name: "Fictional Renamed",
          firstCycle: "2027-07-01",
          lastCycle: "2027-07-01",
          draft: recordDraft({ changed: ["name"] }),
        }),
        fictionalRelease({
          id: "r3",
          name: "Fictional Later",
          firstCycle: "2027-10-01",
          lastCycle: "2027-10-01",
          shipsOn: "2028-01-15",
          draft: recordDraft({ changed: ["shipsOn"] }),
        }),
      ],
    });
    const live = fictionalStream({
      releases: [
        fictionalRelease(),
        fictionalRelease({ id: "r2" }),
        fictionalRelease({
          id: "r3",
          name: "Fictional Later",
          firstCycle: "2027-10-01",
          lastCycle: "2027-10-01",
        }),
      ],
    });
    const [row] = releaseLayer([moved], "2027-01-01", [live]);
    expect(
      row?.live.map(({ release, at, days }) => [release.name, at, days]),
    ).toEqual([
      ["Fictional One", 0, 90],
      ["Fictional Later", 273, 92],
    ]);
    expect(releaseLayer([moved], "2027-01-01")[0]?.live).toEqual([]);
  });

  it("marks today on the timeline", () => {
    expect(releasesOnlyTimeline([stream], "2027-02-15")?.today).toBe(45);
  });

  it("lays out the streams given in their order, retired ones included", () => {
    expect(
      releasesOnlyTimeline(
        [{ ...minors, name: "Fictional Retired", retired: true }, stream],
        "2027-02-15",
      )?.rows.map((row) => row.stream.name),
    ).toEqual(["Fictional Retired", "Fictional Majors"]);
  });

  it("has nothing to show while no stream has cycles", () => {
    expect(releasesOnlyTimeline([], "2027-02-15")).toBeUndefined();
    expect(
      releasesOnlyTimeline([fictionalStream({ cycles: [] })], "2027-02-15"),
    ).toBeUndefined();
  });

  describe("its axis", () => {
    const layout = releasesOnlyTimeline([stream, minors], "2027-02-15");
    const axis = (
      scale: Parameters<typeof timelineAxis>[1],
      dayWidth = Infinity,
    ) => {
      const { above, ticks } = timelineAxis(
        layout as NonNullable<typeof layout>,
        scale,
        dayWidth,
      );
      const words = (cut: typeof ticks) =>
        cut.map(({ label, short, at, days }) =>
          [label, `${String(at)}+${String(days)}`, short]
            .filter((part) => part !== undefined)
            .join(" "),
        );
      return { above: words(above), ticks: words(ticks) };
    };

    const monthTicks = ["Dec 0+31", "Jan 31+31", "Feb 62+28"];

    it("cuts the axis as finely as its names fit the pixels a day takes", () => {
      // With a tick's padding and border, "Wed 30" needs 51 pixels in a day, "30" 23 in a week,
      // "Sep" 30 in 28 days, and "Q1 27" 44 in 90 days.
      expect(
        [51, 50.9, 23 / 7, 3.28, 30 / 28, 1.07, 44 / 90, 0.48].map(axisScale),
      ).toEqual([
        "days",
        "weeks",
        "weeks",
        "months",
        "months",
        "quarters",
        "quarters",
        "halves",
      ]);
    });

    it("names only the years, every year or every few, once half years' names don't fit", () => {
      // "Jul" needs 30 pixels in 181 days, and "2000" 37 in a year, two or five.
      expect(
        [
          0.48,
          30 / 181,
          0.165,
          37 / 365,
          0.1,
          37 / 730,
          0.05,
          37 / 1825,
          0.02,
        ].map(axisScale),
      ).toEqual([
        "halves",
        "halves",
        "years",
        "years",
        "two years",
        "two years",
        "five years",
        "five years",
        "decades",
      ]);
    });

    describe("over many years", () => {
      const years = timelineFrame(
        [{ first: "2015-03-10", last: "2027-12-05" }],
        "2026-12-19",
      );
      const named = (scale: Parameters<typeof timelineAxis>[1]) => {
        const { above, ticks } = timelineAxis(
          years as NonNullable<typeof years>,
          scale,
          Infinity,
        );
        return {
          above: above.map(({ label, day }) => `${label} ${day}`),
          ticks: ticks.map(({ label, day }) => `${label} ${day}`),
        };
      };

      it("names each year over its unnamed half years", () => {
        const { above, ticks } = named("years");
        expect(above.slice(0, 2)).toEqual([
          "2015 2015-03-01",
          "2016 2016-01-01",
        ]);
        expect(above).toHaveLength(13);
        expect(ticks.slice(0, 3)).toEqual([
          " 2015-03-01",
          " 2015-07-01",
          " 2016-01-01",
        ]);
      });

      it("names every few years from the first, over unnamed years", () => {
        expect(named("two years").above).toEqual([
          "2015 2015-03-01",
          "2016 2016-01-01",
          "2018 2018-01-01",
          "2020 2020-01-01",
          "2022 2022-01-01",
          "2024 2024-01-01",
          "2026 2026-01-01",
        ]);
        expect(named("five years").above).toEqual([
          "2015 2015-03-01",
          "2020 2020-01-01",
          "2025 2025-01-01",
        ]);
        expect(named("decades").above).toEqual([
          "2015 2015-03-01",
          "2020 2020-01-01",
        ]);
        expect(named("decades").ticks.slice(0, 2)).toEqual([
          " 2015-03-01",
          " 2016-01-01",
        ]);
      });
    });

    it("shows half years under their years, starting with the part of the first", () => {
      expect(axis("halves")).toEqual({
        above: ["2026 0+31", "2027 31+365"],
        ticks: [
          "Jul to Dec 26 0+31 Jul",
          "Jan to Jun 27 31+181 Jan",
          "Jul to Dec 27 212+184 Jul",
        ],
      });
    });

    it("shows quarters under their half years", () => {
      expect(axis("quarters")).toEqual({
        above: [
          "Jul to Dec 2026 0+31 Jul 2026",
          "Jan to Jun 2027 31+181 Jan 2027",
          "Jul to Dec 2027 212+184 Jul 2027",
        ],
        ticks: [
          "Q4 26 0+31 Q4",
          "Q1 27 31+90 Q1",
          "Q2 27 121+91 Q2",
          "Q3 27 212+92 Q3",
          "Q4 27 304+92 Q4",
        ],
      });
    });

    it("shows months under their quarters", () => {
      const { above, ticks } = axis("months");
      expect(above.slice(0, 2)).toEqual([
        "Q4 2026 0+31 Q4",
        "Q1 2027 31+90 Q1",
      ]);
      expect(ticks.slice(0, 3)).toEqual(monthTicks);
      expect(ticks).toHaveLength(13);
    });

    it("shows weeks by their Mondays under their months, naming the month on its first week", () => {
      const { above, ticks } = axis("weeks");
      expect(above.slice(0, 2)).toEqual(["Dec 2026 0+31", "Jan 2027 31+31"]);
      // 2026-12-01 is a Tuesday, so the first week is cut short and left unnamed.
      expect(ticks.slice(0, 6)).toEqual([
        " 0+6 1",
        "Dec 7 6+7 7",
        "14 13+7 14",
        "21 20+7 21",
        "28 27+7 28",
        "Jan 4 34+7 4",
      ]);
      expect(ticks.at(-1)).toBe("27 391+5 27");
    });

    it("names no week's month unless every month's first week has room for it", () => {
      // "Dec 7" needs 44 pixels, and "Jan 4" too: in 7 days, 6.3 pixels a day.
      expect(axis("weeks", 6.3).ticks.slice(1, 6)).toEqual([
        "Dec 7 6+7 7",
        "14 13+7 14",
        "21 20+7 21",
        "28 27+7 28",
        "Jan 4 34+7 4",
      ]);
      expect(axis("weeks", 6.2).ticks.slice(1, 6)).toEqual([
        "7 6+7 7",
        "14 13+7 14",
        "21 20+7 21",
        "28 27+7 28",
        "4 34+7 4",
      ]);
    });

    it("shows days with their weekdays under their months", () => {
      const { above, ticks } = axis("days");
      expect(above.slice(0, 2)).toEqual(["Dec 2026 0+31", "Jan 2027 31+31"]);
      expect(ticks.slice(0, 2)).toEqual(["Tue 1 0+1", "Wed 2 1+1"]);
      expect(ticks.at(-1)).toBe("Fri 31 395+1");
      expect(ticks).toHaveLength(396);
    });
  });
});

describe("moving among a timeline's marks by keys", () => {
  // Three lanes, each mark named by where it is across: two marks, none, then three.
  const lanes = [[10, 200], [], [0, 190, 400]];
  const move = (from: number, key: string) =>
    markMove(lanes, from, key, (mark) => mark);

  it("moves along a lane with Left and Right, and to its ends with Home and End, staying put at an end", () => {
    expect([
      move(10, "ArrowRight"),
      move(200, "ArrowLeft"),
      move(0, "End"),
      move(400, "Home"),
    ]).toEqual([200, 10, 400, 0]);
    expect([
      move(200, "ArrowRight"),
      move(10, "ArrowLeft"),
      move(10, "Home"),
    ]).toEqual([undefined, undefined, undefined]);
  });

  it("moves to the nearest mark across on the next lane with any, up or down", () => {
    expect([move(200, "ArrowDown"), move(0, "ArrowUp")]).toEqual([190, 10]);
    expect([move(10, "ArrowUp"), move(0, "ArrowDown")]).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("leaves other keys, and a mark on no lane, where they are", () => {
    expect([
      move(10, "Enter"),
      move(999, "ArrowRight"),
      move(999, "ArrowUp"),
    ]).toEqual([undefined, undefined, undefined]);
  });
});
