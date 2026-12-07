// SPDX-License-Identifier: Apache-2.0

// Tests for a person's draft on their timeline: the changes it makes and takes away, and their
// timeline's parts as it makes them.

import type { TimelineDay } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { noDatedValues, type TimelineSources } from "./person-timeline.ts";
import {
  draftedLineDays,
  draftedSources,
  withDraftMarks,
} from "./timeline-drafts.ts";

const today = "2026-06-15";
const engineer = { id: "eng", name: "Fictional Engineer" };
const lead = { id: "lead", name: "Fictional Lead" };
const ana = { id: "ana", name: "Ana Fictional" };
const ben = { id: "ben", name: "Ben Fictional" };
const waiting = { state: "waiting" as const, unpublished: false };
const unpublished = { state: "waiting" as const, unpublished: true };

describe("a draft's marks on a timeline", () => {
  const live: TimelineDay[] = [
    { day: "2024-01-01", changes: [{ field: "start" }] },
    {
      day: "2026-09-01",
      changes: [{ field: "position", value: lead, was: engineer }],
    },
  ];

  it("marks a change only the draft makes, and leaves the others plain", () => {
    const drafted: TimelineDay[] = [
      ...live,
      {
        day: "2027-01-04",
        changes: [{ field: "hasReports", value: true, was: false }],
      },
    ];

    expect(withDraftMarks(live, drafted, waiting)).toEqual([
      ...live,
      {
        day: "2027-01-04",
        changes: [
          {
            field: "hasReports",
            value: true,
            was: false,
            draft: waiting,
          },
        ],
      },
    ]);
  });

  it("shows a later change both ways where the draft changes what it changed from", () => {
    // Given a draft changing the Position before a later change, so the later one's was differs
    const drafted: TimelineDay[] = [
      live[0] as TimelineDay,
      {
        day: "2026-09-01",
        changes: [{ field: "position", value: lead, was: ana }],
      },
    ];

    // Then the live change is taken away and the drafted one added, so a reader sees both
    expect(withDraftMarks(live, drafted, waiting).at(-1)?.changes).toEqual([
      { field: "position", value: lead, was: ana, draft: waiting },
      {
        field: "position",
        value: lead,
        was: engineer,
        draft: { ...waiting, removed: true },
      },
    ]);
  });

  it("keeps a change the draft takes away, marked as removed by it, in its field's place", () => {
    const drafted: TimelineDay[] = [
      {
        day: "2024-01-01",
        changes: [{ field: "start" }, { field: "manager", value: ana }],
      },
    ];

    expect(withDraftMarks(live, drafted, unpublished)).toEqual([
      {
        day: "2024-01-01",
        changes: [
          { field: "start" },
          { field: "manager", value: ana, draft: unpublished },
        ],
      },
      {
        day: "2026-09-01",
        changes: [
          {
            field: "position",
            value: lead,
            was: engineer,
            draft: { ...unpublished, removed: true },
          },
        ],
      },
    ]);
  });
});

describe("a timeline's parts as a draft makes them", () => {
  const sources: TimelineSources = {
    start: "2024-01-01",
    end: null,
    fills: [],
    lines: [{ fromDate: "2024-01-01", manager: ana, others: 0 }],
    memberships: [],
    leads: [],
    positions: {
      ...noDatedValues,
      today,
      values: [
        { fromDate: null, value: engineer },
        { fromDate: "2026-09-01", value: lead },
      ],
    },
    managerMarks: {
      ...noDatedValues,
      today,
      values: [{ fromDate: null, value: false }],
    },
  };
  const named = { today, manager: undefined, position: undefined };

  it("places a drafted Position from its day, or from today with none", () => {
    expect(
      draftedSources(
        sources,
        { positionId: "lead", positionFrom: "2027-01-04" },
        { ...named, position: lead },
      ).positions.values,
    ).toEqual([
      { fromDate: null, value: engineer },
      { fromDate: "2026-09-01", value: lead },
      { fromDate: "2027-01-04", value: lead },
    ]);
    expect(
      draftedSources(sources, { isManager: true }, named).managerMarks.values,
    ).toEqual([
      { fromDate: null, value: false },
      { fromDate: today, value: true },
    ]);
  });

  it("places a drafted Position before a later one", () => {
    expect(
      draftedSources(
        sources,
        { positionId: "lead", positionFrom: "2026-07-01" },
        { ...named, position: lead },
      ).positions.values,
    ).toEqual([
      { fromDate: null, value: engineer },
      { fromDate: "2026-07-01", value: lead },
      { fromDate: "2026-09-01", value: lead },
    ]);
  });

  it("gives a draft with a day alone today's value from it, taking back a plan on its day", () => {
    expect(
      draftedSources(sources, { positionFrom: "2026-09-01" }, named).positions
        .values,
    ).toEqual([
      { fromDate: null, value: engineer },
      { fromDate: "2026-09-01", value: engineer },
    ]);
  });

  it("places a drafted line by its manager, and drafted start and end dates", () => {
    const drafted = draftedSources(
      sources,
      {
        managerId: "ben",
        managerFrom: "2026-09-01",
        startDate: "2024-02-01",
        endDate: "2027-06-30",
      },
      { ...named, manager: ben },
    );

    expect(drafted.lines).toEqual([
      { fromDate: "2024-01-01", manager: ana, others: 0 },
      { fromDate: "2026-09-01", manager: ben, others: 0 },
    ]);
    expect([drafted.start, drafted.end]).toEqual(["2024-02-01", "2027-06-30"]);
    expect(
      draftedSources(
        sources,
        { managerId: null, managerFrom: "2026-09-01" },
        named,
      ).lines.at(-1)?.manager,
    ).toBeNull();
  });

  it("names the manager a line already has, or the one the draft names", () => {
    const twoLines = {
      ...sources,
      lines: [
        ...sources.lines,
        { fromDate: "2025-01-01", manager: ben, others: 0 },
      ],
    };
    expect(
      draftedSources(
        twoLines,
        { managerId: "ana", managerFrom: "2026-09-01" },
        named,
      ).lines.at(-1),
    ).toEqual({ fromDate: "2026-09-01", manager: ana, others: 0 });
    const cy = { id: "cy", name: "Cy Fictional" };
    expect(
      draftedSources(
        sources,
        { managerId: "cy", managerFrom: "2026-09-01" },
        { ...named, manager: cy },
      ).lines.at(-1)?.manager,
    ).toEqual(cy);
  });

  it("names nobody for a manager neither the draft nor a line names", () => {
    expect(
      draftedSources(
        sources,
        { managerId: "cy", managerFrom: "2026-09-01" },
        named,
      ).lines.at(-1)?.manager,
    ).toBeNull();
  });

  it("keeps a line to no manager as it is, and moves it to a manager drafted from a day", () => {
    const noManager = {
      ...sources,
      lines: [
        ...sources.lines,
        { fromDate: "2025-01-01", manager: null, others: 0 },
      ],
    };

    expect(
      draftedSources(
        noManager,
        { managerId: "ben", managerFrom: "2026-09-01" },
        { ...named, manager: ben },
      ).lines,
    ).toEqual([
      ...noManager.lines,
      { fromDate: "2026-09-01", manager: ben, others: 0 },
    ]);
  });

  it("keeps every part a draft doesn't change", () => {
    expect(draftedSources(sources, {}, named)).toEqual(sources);
    // A day alone, with no value in force today to hold from it, changes nothing either.
    const noMarks = {
      ...sources,
      managerMarks: { ...sources.managerMarks, values: [] },
    };
    expect(
      draftedSources(noMarks, { isManagerFrom: "2027-01-04" }, named),
    ).toEqual(noMarks);
  });
});

describe("the days of drafted lines a reader sees", () => {
  const live = [{ fromDate: "2024-01-01" }];
  const drafted = [
    { fromDate: "2024-01-01" },
    { fromDate: "2025-03-01" },
    { fromDate: "2027-01-04" },
  ];
  const person = { today, start: "2024-01-01" };

  it("are the days only the draft holds, a past one with past managers, a planned one with future reorganizations", () => {
    expect(
      draftedLineDays(live, drafted, person, { past: true, later: true }),
    ).toEqual(["2025-03-01", "2027-01-04"]);
    expect(
      draftedLineDays(live, drafted, person, { past: true, later: false }),
    ).toEqual(["2025-03-01"]);
    expect(
      draftedLineDays(live, drafted, person, { past: false, later: true }),
    ).toEqual(["2027-01-04"]);
  });
});
