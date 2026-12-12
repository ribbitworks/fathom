// SPDX-License-Identifier: Apache-2.0

// Tests for a feature's hours on Allocations grouped by what each is allocated to: the hours its
// allocations give it over its span as the Draft menu shows them, its effort as the Draft menu shows
// it, and how its heading reads them against its team size.

import type {
  AllocatedFeature,
  Meaning,
  Show,
  WorkEffort,
} from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  allocatedHours,
  countedOver,
  effortShown,
  WorkFacts,
} from "./allocated-work.tsx";
import { allocation, draft } from "./test-allocation-months.ts";
import { testTheme } from "./test-support.tsx";

const eighty = 80;

// An effort with no span, as for work with no dates.
const noSpan = { firstMonth: null, lastMonth: null, ends: null, team: null };

const toMay = { from: null, to: "2027-05" };

describe("allocatedHours", () => {
  it("adds up a feature's allocations from each one's first month to the last month, at the percentage in force in each", () => {
    const allocations = [
      allocation({ months: { "2027-03": 50 }, hours: eighty }),
      allocation({
        id: "a-2",
        months: { "2027-02": 100, "2027-04": null },
        hours: eighty,
      }),
      allocation({ id: "a-3", featureId: "f-billing", hours: eighty }),
      allocation({ id: "a-4" }),
    ];

    expect(allocatedHours(allocations, "f-checkout", toMay, "both")).toBe(
      40 * 3 + 80 * 2,
    );
  });

  it("counts only the span's months where it has a first month", () => {
    const allocations = [
      allocation({ months: { "2027-01": 50 }, hours: eighty }),
    ];

    expect(
      allocatedHours(
        allocations,
        "f-checkout",
        { from: "2027-03", to: "2027-05" },
        "both",
      ),
    ).toBe(40 * 3);
  });

  it("counts nothing of an allocation that starts after the last month", () => {
    expect(
      allocatedHours(
        [allocation({ months: { "2027-06": 50 }, hours: eighty })],
        "f-checkout",
        toMay,
        "both",
      ),
    ).toBe(0);
  });

  it("reads a draft's months while drafts show, but a rejected one's approved months, and none for a draft removing it", () => {
    const at = (fields: Parameters<typeof draft>[0], show: Show) =>
      allocatedHours(
        [
          allocation({
            months: { "2027-03": 50 },
            hours: eighty,
            draft: draft(fields),
          }),
        ],
        "f-checkout",
        { from: null, to: "2027-04" },
        show,
      );

    expect([
      at({ months: { "2027-03": 100 } }, "drafts"),
      at({ months: { "2027-03": 100 } }, "live"),
      at({ months: { "2027-03": 100 }, state: "rejected" }, "drafts"),
      at({ action: "deleted" }, "drafts"),
    ]).toEqual([160, 80, 80, 0]);
  });
});

describe("effortShown", () => {
  const live = {
    ...noSpan,
    estimate: 100,
    needed: 120,
    firstMonth: "2027-02",
    lastMonth: "2027-06",
  };
  const drafted = {
    ...noSpan,
    estimate: 50,
    needed: 60,
    firstMonth: "2027-03",
  };

  it("reads the drafted effort while drafts show, and the approved one otherwise", () => {
    expect([
      effortShown({ live, drafted }, "drafts"),
      effortShown({ live, drafted }, "both"),
      effortShown({ live }, "drafts"),
    ]).toEqual([drafted, live, live]);
  });

  it("counts over the work's span as shown, or from each allocation's first month to the current month for work with no last month", () => {
    expect([
      countedOver({ live, drafted }, "both", "2027-01"),
      countedOver({ live, drafted }, "drafts", "2027-01"),
    ]).toEqual([
      { from: "2027-02", to: "2027-06" },
      { from: null, to: "2027-01" },
    ]);
  });
});

describe("a feature's heading facts", () => {
  const facts = (
    feature: Pick<AllocatedFeature, "effort" | "unseen" | "meaning">,
    allocated: number,
    bufferPercent?: number,
  ) =>
    render(
      <MantineProvider theme={testTheme}>
        <p data-testid="facts">
          <WorkFacts
            work={feature}
            allocated={allocated}
            show="both"
            bufferPercent={bufferPercent}
          />
        </p>
      </MantineProvider>,
    ).container.querySelector("[data-testid=facts]") as HTMLElement;
  const effort = (estimate: number | null, needed: number | null) => ({
    live: { ...noSpan, estimate, needed },
  });

  it("reads the estimate as Effort, and Remaining as the hours it needs, with the buffer, less those allocated", () => {
    expect(
      facts({ meaning: "in-progress", effort: effort(320, 384) }, 256)
        .textContent,
    ).toBe("Effort 320 h\u00a0· Allocated 256 h\u00a0· Remaining 128 h");
  });

  it("says what months Allocated counts", () => {
    expect(
      facts({ meaning: "in-progress", effort: effort(320, 384) }, 256)
        .querySelector("[data-tip]")
        ?.getAttribute("data-tip"),
    ).toBe(
      "From each allocation's first month to the work's end, or through this month without one",
    );
  });

  it("names the buffer Remaining includes in its tip, only while there is one", () => {
    const remainingTip = (bufferPercent: number) =>
      [
        ...facts(
          { meaning: "in-progress", effort: effort(320, 352) },
          256,
          bufferPercent,
        ).querySelectorAll("[data-tip]"),
      ]
        .map((tipped) => tipped.getAttribute("data-tip"))
        .filter((tip) => tip?.startsWith("Includes") === true);
    expect(remainingTip(10)).toEqual(["Includes a 10% buffer"]);
    expect(remainingTip(0)).toEqual([]);
  });

  it("names no buffer where Remaining reads None, for done work", () => {
    const done = facts({ meaning: "done", effort: effort(320, 352) }, 256, 10);
    expect(done.textContent).toContain("Remaining None");
    expect(done.textContent).not.toContain("buffer");
  });

  it("reads what is over the hours it needs with a minus sign, in red", () => {
    const over = facts(
      { meaning: "in-progress", effort: effort(120, 144) },
      150,
    );
    expect(over.textContent).toBe(
      "Effort 120 h\u00a0· Allocated 150 h\u00a0· Remaining −6 h",
    );
    expect(over.querySelector("[data-over]")?.textContent).toBe("\u22126 h");
  });

  it("reads Allocated alone without an estimate, and Remaining as None for a done feature", () => {
    expect([
      facts({ meaning: "in-progress", effort: effort(null, null) }, 40)
        .textContent,
      facts({ meaning: "done", effort: effort(100, 120) }, 40).textContent,
    ]).toEqual([
      "Allocated 40 h",
      "Effort 100 h\u00a0· Allocated 40 h\u00a0· Remaining None",
    ]);
  });

  it("reads nothing for a feature the reader can't read, or without the hours", () => {
    expect([
      facts({ meaning: null, unseen: true }, 0).textContent,
      facts({ meaning: "in-progress" }, 0).textContent,
    ]).toEqual(["", ""]);
  });
});

describe("a work's team size against the people allocated", () => {
  const month = 128;
  const teamOver = (
    people: number,
    first: string,
    last: string,
    months: number,
  ) => ({
    people,
    first: `${first}-01`,
    last: `${last}-28`,
    months,
    hoursEach: month,
    bufferPercent: 10,
  });
  const offlineSync = {
    estimate: 2000,
    needed: 2200,
    firstMonth: "2027-04",
    lastMonth: "2027-09",
    ends: {
      start: { field: "startCycle" as const, cycle: "27.2" },
      end: { field: "targetCycle" as const, cycle: "27.3" },
    },
    team: teamOver(2.9, "2027-04", "2027-09", 6),
  };
  const dataMigration = {
    estimate: 840,
    needed: 924,
    firstMonth: "2027-01",
    lastMonth: "2027-05",
    ends: {
      start: { field: "startMonth" as const },
      end: { field: "neededBy" as const },
    },
    team: teamOver(1.4, "2027-01", "2027-05", 5),
  };
  const facts = (
    live: WorkEffort,
    allocated: number,
    {
      meaning = "in-progress",
      hoursSent = true,
    }: { meaning?: Meaning; hoursSent?: boolean } = {},
  ) =>
    render(
      <MantineProvider theme={testTheme}>
        <p data-testid="facts">
          <WorkFacts
            work={{ meaning, effort: { live } }}
            allocated={allocated}
            show="both"
            monthHours={hoursSent ? month : undefined}
          />
        </p>
      </MantineProvider>,
    ).container.querySelector("[data-testid=facts]") as HTMLElement;
  const tips = (element: HTMLElement) =>
    [...element.querySelectorAll("[data-tip]")].map((tipped) =>
      tipped.getAttribute("data-tip"),
    );

  it("follows Remaining with Team size, the people allocated, and Short in red with the gap", () => {
    const short = facts(offlineSync, 1920);

    expect(short.textContent).toBe(
      "Effort 2,000 h\u00a0· Allocated 1,920 h\u00a0· Remaining 280 h\u00a0· Team size 2.9, Apr 1, 2027 to Sep 28, 2027: 6 months at 128 h a month each. Includes a 10% buffer\u00a0· Allocated 2.5 people, 1,920 h \u00f7 (6 months \u00d7 128 h) Short \u22120.4, team size 2.9, 2.5 allocated",
    );
    expect(short.querySelector("[data-gap=short]")).not.toBeNull();
    expect(tips(short)).toEqual([
      "Apr 2027 to Sep 2027: its Start cycle, 27.2, to its Target cycle, 27.3",
      "Apr 1, 2027 to Sep 28, 2027: 6 months at 128 h a month each. Includes a 10% buffer",
      "1,920 h \u00f7 (6 months \u00d7 128 h)",
      "Team size 2.9, 2.5 allocated",
    ]);
  });

  it("reads Over with the gap where more are allocated, naming an activity's end in its tips", () => {
    const over = facts(dataMigration, 960);

    expect(over.querySelector("[data-gap=over]")?.firstChild?.textContent).toBe(
      "Over +0.1",
    );
    expect(tips(over).slice(0, 2)).toEqual([
      "Jan 2027 to May 2027: its Start to its Needed by",
      "Jan 1, 2027 to May 28, 2027 (Needed by): 5 months at 128 h a month each. Includes a 10% buffer",
    ]);
  });

  it("reads no gap where they match, and one person in the singular", () => {
    const matched = facts(
      { ...dataMigration, team: teamOver(1, "2027-01", "2027-05", 5) },
      640,
    );

    expect(matched.textContent).toContain("Team size 1,");
    expect(matched.textContent).toContain("Allocated 1 person,");
    expect(matched.querySelector("[data-gap]")).toBeNull();
  });

  it("names its Target cycle once where it starts the span too", () => {
    const target = { field: "targetCycle" as const, cycle: "27.2" };

    expect(
      tips(
        facts(
          {
            ...offlineSync,
            lastMonth: "2027-06",
            ends: { start: target, end: target },
          },
          0,
        ),
      )[0],
    ).toBe("Apr 2027 to Jun 2027: its Target cycle, 27.2");
  });

  it("reads no gap for done work, but its team size and people", () => {
    const done = facts(offlineSync, 1920, { meaning: "done" });

    expect(done.textContent).toContain("Team size 2.9,");
    expect(done.textContent).toContain("Allocated 2.5 people,");
    expect(done.querySelector("[data-gap]")).toBeNull();
  });

  it("reads no team facts without a team size, the month's hours, or a month in its span", () => {
    expect(
      [
        facts({ ...offlineSync, team: null }, 1920).textContent,
        facts(offlineSync, 1920, { hoursSent: false }).textContent,
        facts({ ...offlineSync, firstMonth: "2027-10" }, 1920).textContent,
        facts({ ...offlineSync, lastMonth: null, ends: null }, 1920)
          .textContent,
        facts({ ...offlineSync, firstMonth: null, ends: null }, 1920)
          .textContent,
      ].filter((text) => text.includes("Team size")),
    ).toEqual([]);
  });
});
