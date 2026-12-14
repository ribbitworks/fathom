// SPDX-License-Identifier: Apache-2.0

// Tests for Capacity's Features rows: a row for each feature and activity with who is on it each
// month, as drafts make it, its months outside its span, and how far it falls short of its team
// size or goes over it.

import type { AllocatedFeature, Allocation, WorkEffort } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  activities,
  allocation,
  card,
  draft,
  features,
  search,
  teamMonths,
} from "./test-allocation-months.ts";
import {
  monthGap,
  monthPeople,
  teamPeopleIn,
  type WorkRow,
  workMonthRecords,
} from "./work-rows.ts";

const hireCard = card({
  id: "h-tester",
  preferredName: "Payments tester",
  managerId: "p-blair",
  planned: { expected: "2027-03" },
});

const chart = { people: [card({}), hireCard], drafted: [] };

// Effort over Mar 2027 to Apr 2027, needing a team of the people given.
const effort = (people: number): AllocatedFeature["effort"] => {
  const live: WorkEffort = {
    estimate: 100,
    needed: 120,
    firstMonth: "2027-03",
    lastMonth: "2027-04",
    ends: null,
    team: {
      people,
      first: "2027-03-01",
      last: "2027-04-30",
      hoursEach: 120,
      bufferPercent: 20,
      months: 2,
    },
  };
  return { live };
};

const rowsOf = (
  allocated: readonly Allocation[],
  {
    show = "both",
    work = features,
  }: { show?: "both" | "drafts" | "live"; work?: typeof features } = {},
) =>
  workMonthRecords({
    teamMonths,
    allocations: { allocations: [...allocated], features: work, activities },
    chart,
    show,
  });

const rowOf = (rows: readonly WorkRow[], id: string) =>
  rows.find((row) => row.id === id) as WorkRow;

const linesIn = (row: WorkRow, month: string) =>
  (row.allocated.get(month) ?? []).map(
    ({ name, percentage, drafted }) =>
      `${name} ${String(percentage)}%${drafted === undefined ? "" : ` ${drafted}`}`,
  );

describe("the rows", () => {
  it("lists every feature, then every activity by its tip, whether anyone is on it or not", () => {
    expect(rowsOf([]).map(({ id, name }) => [id, name])).toEqual([
      ["f-checkout", "Checkout"],
      ["f-billing", "Billing"],
      ["f-maybe", "Maybe later"],
      ["a-general", "General (Crane Control)"],
    ]);
  });

  it("leaves out work the reader can't read", () => {
    const unseen = {
      ...features[0],
      unseen: true as const,
    } as (typeof features)[number];
    expect(rowsOf([], { work: [unseen] }).map(({ id }) => id)).toEqual([
      "a-general",
    ]);
  });

  it("names whoever is on the work each month, people and planned hires by their names, by name", () => {
    const row = rowOf(
      rowsOf([
        allocation(),
        allocation({
          id: "a-2",
          personId: null,
          plannedHireId: "h-tester",
          months: { "2027-03": 100 },
        }),
      ]),
      "f-checkout",
    );

    expect(linesIn(row, "2027-03")).toEqual([
      "Casey Fictional 50%",
      "Payments tester 100%",
    ]);
    expect(row.values["2027-03"]).toEqual(["p-casey", "h-tester"]);
  });

  it("marks a draft's change, with the row as approved beside it", () => {
    const row = rowOf(rowsOf([allocation({ draft: draft() })]), "f-checkout");

    expect(linesIn(row, "2027-03")).toEqual(["Casey Fictional 75% changed"]);
    expect(row.draft?.state).toBe("waiting");
    expect(row.draftedWork?.map(({ key, name }) => [key, name])).toEqual([
      ["p-casey", "Casey Fictional"],
    ]);
    expect(row.live && linesIn(row.live, "2027-03")).toEqual([
      "Casey Fictional 50% changed",
    ]);
  });

  it("groups each under its feature team, and none under no team", () => {
    const withTeam = features.map((feature) =>
      feature.id === "f-checkout" ? { ...feature, teamId: search.id } : feature,
    );
    const rows = rowsOf([], { work: withTeam });

    expect(rowOf(rows, "f-checkout").group).toEqual(search);
    expect(rowOf(rows, "f-billing").group).toBeUndefined();
  });

  it("shades the months outside the work's span, and none for work with no span sent", () => {
    const spanned = features.map((feature) =>
      feature.id === "f-checkout" ? { ...feature, effort: effort(1) } : feature,
    );
    const rows = rowsOf([], { work: spanned });

    expect([...rowOf(rows, "f-checkout").outside]).toEqual(["2027-02"]);
    expect(rowOf(rows, "f-billing").outside.size).toBe(0);
  });

  it("shades no month for work sent with no span", () => {
    const noSpan = features.map((feature) =>
      feature.id === "f-checkout"
        ? {
            ...feature,
            effort: {
              live: {
                ...(effort(1)?.live as WorkEffort),
                firstMonth: null,
                lastMonth: null,
                team: null,
              },
            },
          }
        : feature,
    );

    expect(rowOf(rowsOf([], { work: noSpan }), "f-checkout").outside.size).toBe(
      0,
    );
  });
});

describe("a month's people and gap", () => {
  const spanned = (people: number, meaning = features[0]?.meaning ?? null) =>
    features.map((feature) =>
      feature.id === "f-checkout"
        ? { ...feature, meaning, effort: effort(people) }
        : feature,
    );
  const checkout = (people: number, allocated: readonly Allocation[]) =>
    rowOf(rowsOf(allocated, { work: spanned(people) }), "f-checkout");

  it("sums the shares into people", () => {
    const row = checkout(1, [
      allocation(),
      allocation({ id: "a-2", personId: "p-avery", months: { "2027-03": 25 } }),
    ]);

    expect(monthPeople(row.allocated.get("2027-03") ?? [], "drafted")).toBe(
      0.75,
    );
  });

  it("is short of the team size, or over it, with both figures", () => {
    expect(
      monthGap(checkout(2, [allocation()]), "2027-03", "drafted", "both"),
    ).toEqual({ gap: { short: 1.5 }, team: 2, people: 0.5 });
    expect(
      monthGap(checkout(0.2, [allocation()]), "2027-03", "drafted", "both"),
    ).toEqual({ gap: { over: 0.3 }, team: 0.2, people: 0.5 });
  });

  it("is short with nobody on the work", () => {
    expect(monthGap(checkout(1, []), "2027-04", "drafted", "both")).toEqual({
      gap: { short: 1 },
      team: 1,
      people: 0,
    });
  });

  it("says nothing when they match, outside the span, for work not forecast, or without a team size", () => {
    const matching = checkout(0.5, [allocation()]);
    const notForecast = rowOf(
      rowsOf([allocation()], { work: spanned(2, "done") }),
      "f-checkout",
    );
    const noTeam = rowOf(rowsOf([allocation()]), "f-checkout");
    const sized = effort(2);
    const noSize = rowOf(
      rowsOf([allocation()], {
        work: features.map((feature) =>
          feature.id === "f-checkout"
            ? {
                ...feature,
                effort: {
                  live: { ...(sized?.live as WorkEffort), team: null },
                },
              }
            : feature,
        ),
      }),
      "f-checkout",
    );

    expect([
      monthGap(matching, "2027-03", "drafted", "both"),
      monthGap(checkout(2, []), "2027-02", "drafted", "both"),
      monthGap(notForecast, "2027-03", "drafted", "both"),
      monthGap(noTeam, "2027-03", "drafted", "both"),
      monthGap(noSize, "2027-03", "drafted", "both"),
    ]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
});

describe("a team's people in a month", () => {
  it("names each person on any of its work once, leaving out those a draft takes off", () => {
    const rows = rowsOf([
      allocation(),
      allocation({ id: "a-2", featureId: "f-billing" }),
      allocation({
        id: "a-3",
        personId: "p-avery",
        featureId: "f-billing",
        draft: draft({ action: "deleted", months: {} }),
      }),
    ]);

    expect([...teamPeopleIn(rows, "2027-03")]).toEqual(["p-casey"]);
  });
});
