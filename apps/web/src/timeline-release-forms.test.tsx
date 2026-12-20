// SPDX-License-Identifier: Apache-2.0

// Tests for the shared timeline's release layer in each of its forms: releases over their cycles,
// schedules' cycles with their ends, and cycles named with their releases' diamonds.

import { within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  fictionalCycle,
  fictionalRelease,
  fictionalStream,
} from "./test-releases.ts";
import { atMonth, showTimeline } from "./test-timeline-view.tsx";

atMonth();

describe("the release layer's forms", () => {
  // Fictional Majors ends with 2027, and ships Fictional One with its second quarter.
  const ending = () =>
    fictionalStream({
      endsOn: "2027-12-31",
      releases: [fictionalRelease({ lastCycle: "2027-04-01" })],
    });

  // Each list in the first stream's row, by its name, with each item's classes, unhashed.
  const rowLists = (timeline: HTMLElement) =>
    [
      ...(
        within(timeline).getByRole("list", { name: "Schedules" })
          .firstElementChild as HTMLElement
      ).querySelectorAll("ul"),
    ].map((list) => ({
      name: list.getAttribute("aria-label"),
      items: [...list.children].map((item) =>
        item.className
          .replace(/_([A-Za-z]+)_\w+/g, "$1")
          .replace(/\s+/g, " ")
          .trim(),
      ),
    }));

  it("draws each stream's releases over its cycles, drawn faint in the same row, for releases", () => {
    const timeline = showTimeline({
      streams: [ending()],
      layerForm: "releases",
    });
    expect(rowLists(timeline)).toEqual([
      {
        name: "Releases of Fictional Majors",
        items: [
          "timelineCycleFaint timelineCycleBlock timelineCyclePast",
          "timelineCycleFaint timelineCycleAlternate",
          "timelineCycleFaint timelineCycleBlock",
          "timelineCycleFaint timelineCycleAlternate",
          "timelineStreamEnd timelineStreamEndBefore",
          "timelineReleaseSlot",
        ],
      },
    ]);
    // The faint cycles are only drawn, so the row's items are its releases.
    expect(
      within(
        within(timeline).getByRole("list", {
          name: "Releases of Fictional Majors",
        }),
      )
        .getAllByRole("listitem")
        .map((item) => item.getAttribute("data-tip")),
    ).toEqual(["Fictional One: 27.1 to 27.2, ships Jun 30, 2027."]);
  });

  it.each([
    ["releases", "Releases of Fictional Majors"],
    ["schedules", "Cycles of Fictional Majors"],
  ] as const)(
    "fades the cycles that ended before today, and not the current or later ones, for %s",
    (layerForm, lane) => {
      // Given today in the third cycle, on the second's last day plus one
      const timeline = showTimeline({
        streams: [ending()],
        layerForm,
        today: "2027-07-01",
      });

      // Then only the first two cycles are drawn as past
      const cycles = [
        ...within(timeline).getByRole("list", { name: lane }).children,
      ].filter((item) => /timelineCycle(Block|Alternate)/.test(item.className));
      expect(
        cycles.map((cycle) => cycle.matches("[class*='timelineCyclePast']")),
      ).toEqual([true, true, false, false]);
    },
  );

  it("draws each schedule's cycles unnamed, with a line at its end, and no releases, for schedules", () => {
    const timeline = showTimeline({
      streams: [
        ending(),
        fictionalStream({ id: "s2", name: "Fictional Minors" }),
      ],
      layerForm: "schedules",
    });
    const lanes = rowLists(timeline);
    expect(lanes).toEqual([
      {
        name: "Cycles of Fictional Majors",
        items: [
          "timelineCycle timelineCycleBlock timelineCyclePast",
          "timelineCycle timelineCycleAlternate",
          "timelineCycle timelineCycleBlock",
          "timelineCycle timelineCycleAlternate",
          // Its end is the timeline's last day, so its line is kept inside it.
          "timelineStreamEnd timelineStreamEndBefore",
        ],
      },
    ]);
    const majors = within(timeline).getByRole("list", {
      name: "Cycles of Fictional Majors",
    });
    // Its end is a line alone, as its table and details say the day.
    expect(majors.lastElementChild?.textContent).toBe("");
    expect(majors.lastElementChild?.getAttribute("aria-hidden")).toBe("true");
    const [first] = within(majors).getAllByRole("listitem");
    expect([first?.getAttribute("data-tip"), first?.textContent]).toEqual([
      "27.1: Jan 1 to Mar 31, 2027",
      "27.1, Jan 1 to Mar 31, 2027",
    ]);
    expect(
      within(timeline)
        .getByRole("list", { name: "Cycles of Fictional Minors" })
        .querySelector("[class*='timelineStreamEnd']"),
    ).toBeNull();
    expect(
      within(timeline).queryByRole("list", { name: /^Releases of/ }),
    ).toBeNull();
  });

  it("draws a schedule's end line at its day where the timeline goes on after it", () => {
    // Given a schedule ending a year before another's last cycle
    const timeline = showTimeline({
      streams: [
        ending(),
        fictionalStream({
          id: "s2",
          name: "Fictional Later",
          cycles: [fictionalCycle("28.4", "2028-10-01", "2028-12-31")],
        }),
      ],
      layerForm: "schedules",
    });

    // Then its end line stands at its day, not kept back inside the timeline
    const end = within(timeline)
      .getByRole("list", { name: "Cycles of Fictional Majors" })
      .querySelector("[class*='timelineStreamEnd']");
    expect(end?.className).not.toMatch(/timelineStreamEndBefore/);
  });

  it.each(["releases", "schedules", "cycles"] as const)(
    "draws no end line past the timeline's last day, so the view scrolls no further than its days, for %s",
    (layerForm) => {
      // Given a schedule ending two years after its last cycle
      const timeline = showTimeline({
        streams: [
          fictionalStream({
            endsOn: "2029-09-30",
            releases: [fictionalRelease({ lastCycle: "2027-04-01" })],
          }),
        ],
        layerForm,
      });

      // Then its row draws no end line
      expect(
        within(timeline)
          .getByRole("list", { name: "Schedules" })
          .querySelector("[class*='timelineStreamEnd']"),
      ).toBeNull();
    },
  );

  it("names each cycle where its name fits, marks the one holding today, and draws each release's diamond alone, for cycles", () => {
    // Given weeks too short for their names, beside quarters, today in the second quarter
    const weekly = fictionalStream({
      id: "s2",
      name: "Fictional Weeks",
      cycles: [
        fictionalCycle("W23", "2027-06-07", "2027-06-13"),
        fictionalCycle("W24", "2027-06-14", "2027-06-20"),
      ],
    });
    const timeline = showTimeline({
      streams: [ending(), weekly],
      layerForm: "cycles",
    });
    const lanes = rowLists(timeline);
    expect(lanes).toEqual([
      {
        name: "Cycles of Fictional Majors",
        items: [
          "timelineCycle timelineCycleBlock timelineCyclePast",
          "timelineCycle timelineCycleAlternate",
          "timelineCycle timelineCycleBlock",
          "timelineCycle timelineCycleAlternate",
          "timelineStreamEnd timelineStreamEndBefore",
          "timelineDiamond timelineShips",
        ],
      },
    ]);
    // The cycle holding today is marked as today's.
    expect(
      [
        ...within(timeline)
          .getByRole("list", { name: "Cycles of Fictional Majors" })
          .querySelectorAll("li"),
      ].map((item) => item.getAttribute("aria-current")),
    ).toEqual([null, "date", null, null, null, null]);
    const named = (name: string) =>
      within(timeline)
        .getByRole("list", { name })
        .querySelectorAll("[class*='timelineCycleName']").length;
    expect([
      named("Cycles of Fictional Majors"),
      named("Cycles of Fictional Weeks"),
    ]).toEqual([4, 0]);
    const ships = within(timeline).getByRole("list", {
      name: "Cycles of Fictional Majors",
    }).lastElementChild as HTMLElement;
    expect(ships.getAttribute("data-tip")).toBe(
      "Fictional One ships Jun 30, 2027",
    );
  });
});
