// SPDX-License-Identifier: Apache-2.0

// Tests for Features' Start cycle, which stands in with the Target cycle when empty and is refused
// after it, and Team size, worked out over the cycles from the feature's effort.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import type { Feature } from "@fathom/shared";
import { describe, expect, it, vi } from "vitest";
import {
  featureColumns,
  featureRecordProblem,
  featureTable,
} from "./feature-table.tsx";
import { teamSizeColumn, teamSizeColumnKey } from "./planning-columns.tsx";
import { applyView } from "./table-rows.ts";
import { emptyView, standInOf, type View } from "./table-view.ts";
import { TableTips, tipAttribute } from "./table-tips.tsx";
import { fictionalStream } from "./test-releases.ts";
import {
  choices,
  cycleChoice,
  feature,
  featureDraft,
  teamSizeSettings,
  testTheme,
} from "./test-support.tsx";

// Two schedules' quarters, Majors' from 27.1 to 27.3, and one of Minors'.
const cycles = [
  cycleChoice("s1 2027-01-01", "Majors: 27.1"),
  cycleChoice("s1 2027-04-01", "Majors: 27.2"),
  cycleChoice("s1 2027-07-01", "Majors: 27.3"),
  cycleChoice("s2 2027-01-01", "Minors: 27.1"),
];
// Majors' and Minors' schedules, each in quarters from 2027.
const streams = [
  fictionalStream({ id: "s1" }),
  fictionalStream({ id: "s2", name: "Minors" }),
];

const seeing = featureColumns(
  choices({ cycles, streams, teamSize: teamSizeSettings }),
);
const unseeing = featureColumns(choices({ cycles, streams }));
const columnOf = (columns: typeof seeing, key: string) => {
  const found = columns.find((column) => column.key === key);
  if (found === undefined) throw new Error(`No ${key} column`);
  return found;
};
const start = columnOf(seeing, "startCycle");
const team = columnOf(seeing, teamSizeColumnKey);

const planned = (more: Partial<Feature> = {}) =>
  feature({
    estimateHours: 2000,
    startStreamId: "s1",
    startCycle: "2027-01-01",
    targetStreamId: "s1",
    targetCycle: "2027-04-01",
    ...more,
  });

describe("a feature's Start cycle", () => {
  it("comes just before the Target cycle", () => {
    const keys = seeing.map(({ key }) => key);
    expect(keys.indexOf("startCycle")).toBe(keys.indexOf("targetCycle") - 1);
  });

  it("shows its stream and cycle together, and saves them", () => {
    expect(start.value(planned())).toEqual(["s1 2027-01-01"]);
    expect(start.change(["s1 2027-04-01"])).toEqual({
      startStreamId: "s1",
      startCycle: "2027-04-01",
    });
    expect(start.change([])).toEqual({ startStreamId: null, startCycle: null });
  });

  it("stands in with the Target cycle when empty", () => {
    const empty = planned({ startStreamId: null, startCycle: null });
    expect(start.value(empty)).toEqual([]);
    expect(standInOf(start, empty)).toBe("Majors: 27.2");
  });

  it("stands in with nothing for a Target cycle no longer offered", () => {
    expect(
      standInOf(
        start,
        planned({
          startStreamId: null,
          startCycle: null,
          targetCycle: "2031-01-01",
        }),
      ),
    ).toBeUndefined();
  });

  it("stands in with nothing when the Target cycle is empty too", () => {
    expect(standInOf(start, feature())).toBeUndefined();
  });

  it("reads a draft's live start", () => {
    expect(
      start.live(
        featureDraft({
          changed: ["startCycle"],
          live: { startStreamId: "s1", startCycle: "2027-04-01" },
        }),
      ),
    ).toEqual(["s1 2027-04-01"]);
  });

  it("offers only the Target cycle's schedule's cycles up to the Target cycle", () => {
    const offered = (record: Feature | undefined) =>
      cycles
        .filter((choice) => start.pickableOn?.(choice, record, "") ?? true)
        .map(({ id }) => id);
    expect(offered(planned())).toEqual(["s1 2027-01-01", "s1 2027-04-01"]);
    expect(offered(feature())).toEqual(cycles.map(({ id }) => id));
    expect(offered(undefined)).toEqual(cycles.map(({ id }) => id));
  });

  it("offers a new feature's start from the Target cycle chosen so far", () => {
    const offered = (targetCycle: string[]) =>
      cycles
        .filter(
          (choice) =>
            start.pickableOn?.(choice, undefined, "", { targetCycle }) ?? true,
        )
        .map(({ id }) => id);
    expect(offered(["s1 2027-04-01"])).toEqual([
      "s1 2027-01-01",
      "s1 2027-04-01",
    ]);
    expect(offered([])).toEqual(cycles.map(({ id }) => id));
  });
});

describe("sorting and filtering a feature's Start cycle", () => {
  // Starts set on 27.3 and 27.1, and one empty, showing its target's 27.2.
  const rows = [
    feature({
      id: "late",
      startStreamId: "s1",
      startCycle: "2027-07-01",
      targetStreamId: "s1",
      targetCycle: "2027-07-01",
    }),
    feature({
      id: "filled",
      targetStreamId: "s1",
      targetCycle: "2027-04-01",
    }),
    feature({
      id: "early",
      startStreamId: "s1",
      startCycle: "2027-01-01",
      targetStreamId: "s1",
      targetCycle: "2027-07-01",
    }),
  ];
  const ids = (view: Partial<View>) =>
    applyView(rows, seeing, { ...emptyView, ...view }).map(({ id }) => id);

  it("sorts by the cycle each row shows, a filled-in start included", () => {
    expect(ids({ sort: [{ key: "startCycle", descending: false }] })).toEqual([
      "early",
      "filled",
      "late",
    ]);
    expect(ids({ sort: [{ key: "startCycle", descending: true }] })).toEqual([
      "late",
      "filled",
      "early",
    ]);
  });

  it("finds a filled-in start by the cycle it shows", () => {
    expect(
      ids({ filters: { startCycle: { any: ["s1 2027-04-01"] } } }),
    ).toEqual(["filled"]);
  });
});

describe("a feature's cycles out of order", () => {
  const values = (
    startCycle: readonly string[],
    targetCycle: readonly string[],
  ) => ({
    startCycle: [...startCycle],
    targetCycle: [...targetCycle],
  });

  it("refuses a Start cycle after the Target cycle, under Start cycle", () => {
    expect(
      featureRecordProblem(
        values(["s1 2027-07-01"], ["s1 2027-04-01"]),
        () => [],
        "startCycle",
      ),
    ).toEqual({
      message: "Start cycle is after the Target cycle.",
      column: "startCycle",
    });
  });

  it("refuses a Target cycle before the Start cycle, under Target cycle", () => {
    expect(
      featureRecordProblem(
        values(["s1 2027-04-01"], ["s1 2027-01-01"]),
        () => [],
        "targetCycle",
      ),
    ).toEqual({
      message: "Target cycle is before the Start cycle.",
      column: "targetCycle",
    });
  });

  it("refuses a start and target on different schedules, under the column changed", () => {
    expect(
      featureRecordProblem(
        values(["s2 2027-07-01"], ["s1 2027-04-01"]),
        () => [],
        "targetCycle",
      ),
    ).toEqual({
      message: "Choose a cycle of the feature's schedule.",
      column: "targetCycle",
    });
  });

  it("takes a start and target in the same cycle, or either empty", () => {
    for (const [first, last] of [
      [["s1 2027-04-01"], ["s1 2027-04-01"]],
      [[], ["s1 2027-01-01"]],
      [["s1 2027-07-01"], []],
    ] as const) {
      expect(
        featureRecordProblem(values(first, last), () => [], "startCycle"),
      ).toBeUndefined();
    }
  });

  it("is checked by the Features table", () => {
    expect(featureTable(choices({ cycles })).recordProblem).toBe(
      featureRecordProblem,
    );
  });
});

describe("a feature's Team size", () => {
  it("is offered only with what it is worked out from, before Staffed", () => {
    const keys = seeing.map(({ key }) => key);
    expect(keys.indexOf(teamSizeColumnKey)).toBe(keys.indexOf("staffed") - 1);
    expect(unseeing.map(({ key }) => key)).not.toContain(teamSizeColumnKey);
  });

  it("is the effort with the buffer over the months from the start to the target's end", () => {
    // 2000 h and 10% over 6 months at 128 h each.
    expect(team.value(planned())).toBe("2.9");
  });

  it("counts from the target alone when the start is empty", () => {
    // 2000 h and 10% over 3 months at 128 h each.
    expect(team.value(planned({ startStreamId: null, startCycle: null }))).toBe(
      "5.7",
    );
  });

  it("is empty over a cycle no schedule lays out", () => {
    expect(
      team.value(
        planned({ startCycle: "2031-01-01", targetCycle: "2031-04-01" }),
      ),
    ).toBe("");
  });

  it("is empty without effort or a target", () => {
    expect(team.value(planned({ estimateHours: null }))).toBe("");
    expect(
      team.value(planned({ targetStreamId: null, targetCycle: null })),
    ).toBe("");
  });

  it("is never changed, and changes with the effort and both cycles, each with its stream", () => {
    expect(team.readOnly).toBe(true);
    expect(team.changesWith).toEqual([
      "estimateHours",
      "startStreamId",
      "startCycle",
      "targetStreamId",
      "targetCycle",
    ]);
  });

  it("reads a draft's live team size from its live effort", () => {
    expect(
      team.live(
        featureDraft({
          changed: ["estimateHours"],
          live: { estimateHours: 560 },
        }),
        planned(),
      ),
    ).toBe("0.8");
  });

  it("names its span, months, hours and buffer in its tip", () => {
    render(
      <MantineProvider theme={testTheme}>
        <TableTips>{team.content?.(planned())}</TableTips>
      </MantineProvider>,
    );
    expect(screen.getByText("2.9").getAttribute(tipAttribute)).toBe(
      "Jan 2027 to Jun 2027: 6 months at 128 h a month each. Includes a 10% buffer",
    );
  });

  it("is worked out once for a record, however often its row is drawn", () => {
    const spanOf = vi.fn(() => ({
      start: { month: "2027-01" },
      end: { month: "2027-06" },
    }));
    const column = teamSizeColumn<Feature>(teamSizeSettings, spanOf, []);
    const record = planned();
    expect(column.value(record)).toBe("2.9");
    expect(column.content?.(record)).not.toBeNull();
    expect(column.value(record)).toBe("2.9");
    expect(spanOf).toHaveBeenCalledTimes(1);
  });

  it("shows nothing and changes nothing where it is empty", () => {
    expect(team.content?.(planned({ estimateHours: null }))).toBeNull();
    expect(team.change([])).toEqual({});
  });
});

describe("a team size's tip", () => {
  const tipOf = (
    span: Parameters<typeof teamSizeColumn>[1],
    bufferPercent: number,
  ) => {
    const column = teamSizeColumn<Feature>(
      { ...teamSizeSettings, bufferPercent },
      span,
      [],
    );
    render(
      <MantineProvider theme={testTheme}>
        <TableTips>{column.content?.(planned())}</TableTips>
      </MantineProvider>,
    );
    return document
      .querySelector(`[${tipAttribute}]`)
      ?.getAttribute(tipAttribute);
  };

  it("counts working days at a day's hours after focus, for a span of days", () => {
    // Mon Apr 5 to Fri Apr 9, 2027: 5 working days at 6.4 h.
    expect(
      tipOf(
        () => ({ start: { day: "2027-04-05" }, end: { day: "2027-04-09" } }),
        10,
      ),
    ).toBe(
      "Apr 5 to Apr 9, 2027: 5 working days at 6.4 h a working day each. Includes a 10% buffer",
    );
  });

  it("leaves out the buffer at 0%", () => {
    expect(
      tipOf(
        () => ({ start: { month: "2027-01" }, end: { month: "2027-06" } }),
        0,
      ),
    ).toBe("Jan 2027 to Jun 2027: 6 months at 128 h a month each");
  });
});
