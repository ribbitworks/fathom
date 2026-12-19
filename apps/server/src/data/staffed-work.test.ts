// SPDX-License-Identifier: Apache-2.0

// Tests for which work allocations staff, live and as drafted, and the marks of the drafts that
// change it.

import { describe, expect, it } from "vitest";
import { staffedWork } from "./staffed-work.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import {
  draft,
  kindState,
  recordsState,
  rejected,
} from "./test-records-state.ts";

const allocation = (
  featureId: string,
  percentage: number | null,
): Recorded => ({
  featureId,
  months: { "2027-01": percentage },
});

const staffing = (live: [string, Recorded][], drafts: [string, Draft][]) =>
  staffedWork(recordsState({ allocation: kindState(live, drafts) }));

describe("the work allocations staff", () => {
  it("is staffed as drafted and live apart, marked by the draft that staffs it", () => {
    const staffed = staffing(
      [],
      [["a1", draft("created", allocation("f1", 50))]],
    );

    expect([...staffed.drafted]).toEqual(["f1"]);
    expect([...staffed.live]).toEqual([]);
    expect(staffed.drafts.get("f1")).toEqual([{ state: "waiting" }]);
  });

  it("is marked by no draft that leaves it staffed as it was", () => {
    const staffed = staffing(
      [["a1", allocation("f1", 50)]],
      [["a1", draft("changed", { months: { "2027-01": 25 } })]],
    );

    expect(staffed.drafts.has("f1")).toBe(false);
  });

  it("is marked only by the drafts that change it, beside others on the same work", () => {
    const own = {
      ...rejected(draft("changed", { months: { "2027-01": 25 } })),
      unpublished: true,
    };
    const staffed = staffing(
      [["a1", allocation("f2", 50)]],
      [
        ["a1", own],
        ["a2", draft("created", allocation("f2", 50))],
        ["a3", draft("created", allocation("f1", 50))],
      ],
    );

    // f2 is staffed live and as drafted, so nothing changes it.
    expect(staffed.drafts.get("f1")).toEqual([{ state: "waiting" }]);
    expect(staffed.drafts.has("f2")).toBe(false);
  });

  it("tells each mark once, however many drafts make it", () => {
    const staffed = staffing(
      [],
      [
        ["a1", draft("created", allocation("f1", 50))],
        ["a2", draft("created", allocation("f1", 25))],
        [
          "a3",
          { ...draft("created", allocation("f1", 10)), unpublished: true },
        ],
      ],
    );

    expect(staffed.drafts.get("f1")).toEqual([
      { state: "waiting" },
      { state: "waiting", unpublished: true },
    ]);
  });

  it("marks both pieces of work a draft moves an allocation between", () => {
    const staffed = staffing(
      [["a1", allocation("f1", 50)]],
      [["a1", draft("changed", { featureId: "f2" })]],
    );

    expect(staffed.drafts.get("f1")).toEqual([{ state: "waiting" }]);
    expect(staffed.drafts.get("f2")).toEqual([{ state: "waiting" }]);
  });

  it("is marked by no private change taking back another's draft, which leaves it live", () => {
    const staffed = staffing(
      [["a1", allocation("f1", 50)]],
      [
        [
          "a1",
          {
            ...draft("changed"),
            unpublished: true,
            shared: draft("changed", { featureId: "f2" }),
          },
        ],
      ],
    );

    expect([...staffed.drafted]).toEqual(["f1"]);
    expect(staffed.drafts.size).toBe(0);
  });

  it("marks work an allocation stops staffing", () => {
    const staffed = staffing(
      [["a1", allocation("f1", 50)]],
      [["a1", rejected(draft("changed", { months: { "2027-01": null } }))]],
    );

    expect(staffed.drafts.get("f1")).toEqual([{ state: "rejected" }]);
  });
});
