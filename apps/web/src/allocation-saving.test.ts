// SPDX-License-Identifier: Apache-2.0

// Tests for allocating from Capacity's Allocations: the allocations as a change leaves them, shown
// at once, and the month New allocation starts from.

import type { Allocations } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { type AllocationRow, firstAllocatable } from "./allocation-rows.ts";
import { withAllocationChange } from "./allocation-saving.ts";

const person = "10000000-0000-4000-8000-000000000001";
const feature = "20000000-0000-4000-8000-000000000001";
const other = "20000000-0000-4000-8000-000000000002";

const activity = "30000000-0000-4000-8000-000000000001";

const work = (id: string) => ({
  id,
  name: "Fictional Work",
  meaning: null,
  colour: null,
});

const allocations = (
  ...given: Partial<Allocations["allocations"][number]>[]
): Allocations => ({
  allocations: given.map((allocation, index) => ({
    id: `a${String(index)}`,
    personId: person,
    plannedHireId: null,
    featureId: feature,
    activityId: null,
    months: {},
    ...allocation,
  })),
  features: [feature, other].map(work),
  activities: [work(activity)],
});

describe("withAllocationChange", () => {
  it("drafts a new allocation, private, with the change's months", () => {
    const changed = withAllocationChange(allocations(), {
      personId: person,
      featureId: feature,
      percentage: 50,
      from: "2027-03",
      to: "2027-05",
    });
    expect(changed.allocations).toMatchObject([
      {
        personId: person,
        plannedHireId: null,
        featureId: feature,
        activityId: null,
        months: {},
        draft: {
          action: "created",
          months: { "2027-03": 50, "2027-06": null },
          state: "waiting",
          unpublished: true,
        },
      },
    ]);
  });

  it("leaves out a new allocation to work not yet listed, which the next read names", () => {
    const before = allocations();

    const changed = withAllocationChange(before, {
      personId: person,
      featureId: "20000000-0000-4000-8000-000000000009",
      percentage: 50,
      from: "2027-03",
    });

    expect(changed).toEqual(before);
  });

  it("drafts a new allocation of a planned hire to an activity", () => {
    const hire = "10000000-0000-4000-8000-000000000002";
    const changed = withAllocationChange(allocations({}), {
      plannedHireId: hire,
      activityId: activity,
      percentage: 100,
      from: "2027-04",
    });
    expect(changed.allocations[1]).toMatchObject({
      personId: null,
      plannedHireId: hire,
      featureId: null,
      activityId: activity,
    });
  });

  it("drafts a change to the person's allocation to the work, from its draft's months", () => {
    const changed = withAllocationChange(
      allocations(
        { months: { "2027-01": 100 } },
        { featureId: other, months: { "2027-01": 25 } },
      ),
      { personId: person, featureId: feature, percentage: 50, from: "2027-03" },
    );
    expect(changed.allocations[0]?.draft).toMatchObject({
      action: "changed",
      months: { "2027-01": 100, "2027-03": 50 },
      unpublished: true,
    });
    expect(changed.allocations[1]?.draft).toBeUndefined();
  });

  it("drafts an allocation to an activity apart from the person's to a feature", () => {
    const changed = withAllocationChange(
      allocations({ months: { "2027-01": 100 } }),
      {
        personId: person,
        activityId: activity,
        percentage: 25,
        from: "2027-02",
      },
    );
    expect(changed.allocations[0]?.draft).toBeUndefined();
    expect(changed.allocations[1]).toMatchObject({
      activityId: activity,
      draft: { action: "created" },
    });
  });

  it("changes a draft already made, keeping its action and maker", () => {
    const changed = withAllocationChange(
      allocations({
        draft: {
          action: "created",
          months: { "2027-01": 100 },
          state: "waiting",
          madeBy: "Fictional Manager",
          madeAt: "2026-11-30T09:00:00.000Z",
        },
      }),
      { personId: person, featureId: feature, percentage: 25, from: "2027-02" },
    );
    expect(changed.allocations[0]?.draft).toMatchObject({
      action: "created",
      months: { "2027-01": 100, "2027-02": 25 },
      madeBy: "Fictional Manager",
    });
  });

  it.each([
    [
      "published and rejected",
      { unpublished: undefined },
      { state: "waiting" },
    ],
    [
      "given back by a rejection",
      { unpublished: true },
      { state: "rejected", reason: "Fictional reason" },
    ],
  ] as const)(
    "makes a draft %s the editor's private change, waiting unless given back",
    (_, held, expected) => {
      const changed = withAllocationChange(
        allocations({
          draft: {
            action: "changed",
            months: { "2027-01": 100 },
            state: "rejected",
            reason: "Fictional reason",
            madeBy: "Fictional Manager",
            madeAt: "2026-11-30T09:00:00.000Z",
            ...held,
          },
        }),
        {
          personId: person,
          featureId: feature,
          percentage: 25,
          from: "2027-02",
        },
      );

      expect(changed.allocations[0]?.draft).toEqual({
        action: "changed",
        months: { "2027-01": 100, "2027-02": 25 },
        madeBy: "Fictional Manager",
        madeAt: "2026-11-30T09:00:00.000Z",
        unpublished: true,
        ...expected,
      });
    },
  );
});

describe("firstAllocatable", () => {
  const months = ["2026-11", "2026-12", "2027-01", "2027-02"];
  const row = (outside: string[]) =>
    ({ outside: new Set(outside) }) as unknown as AllocationRow;

  it("is the current month where it can be allocated", () => {
    expect(firstAllocatable(row([]), months, "2026-12")).toBe("2026-12");
  });

  it("is the row's first month from then that can be, such as a planned hire's expected month", () => {
    expect(
      firstAllocatable(
        row(["2026-11", "2026-12", "2027-01"]),
        months,
        "2026-12",
      ),
    ).toBe("2027-02");
  });

  it("is the current month when none of the months given can be", () => {
    expect(firstAllocatable(row(months), months, "2026-12")).toBe("2026-12");
  });
});
