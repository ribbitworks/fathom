// SPDX-License-Identifier: Apache-2.0

// Tests for what is accepted when adding and changing a feature team: its name, its lead and the
// day the lead changes, and its draft.

import { describe, expect, it } from "vitest";
import {
  disbandedMonth,
  featureTeamChangeSchema,
  featureTeamDraftSchema,
  featureTeamLengths,
  featureTeamRequestSchema,
} from "./feature-teams.ts";

describe("the month a team disbands", () => {
  const joined = {
    member: true,
    fromDate: "2025-01-15",
    endDate: null,
  } as const;
  const left = (fromDate: string, endDate: string | null = null) => ({
    member: false,
    fromDate,
    endDate,
  });

  it("is none for a team that has had no members", () => {
    expect(disbandedMonth([])).toBeUndefined();
    expect(disbandedMonth([[]])).toBeUndefined();
  });

  it("is none while someone stays", () => {
    expect(
      disbandedMonth([[joined, left("2025-03-15")], [joined]]),
    ).toBeUndefined();
  });

  it("is the next month when the last member leaves during a month", () => {
    expect(disbandedMonth([[joined, left("2025-03-15")]])).toBe("2025-04");
  });

  it("is that month when the last member leaves on its first day", () => {
    expect(disbandedMonth([[joined, left("2025-04-01")]])).toBe("2025-04");
  });

  it("goes by whoever leaves last, whatever order they come in", () => {
    const earlier = [joined, left("2025-03-15")];
    const later = [joined, left("2025-07-15")];

    expect(disbandedMonth([later, earlier])).toBe("2025-08");
    expect(disbandedMonth([earlier, later])).toBe("2025-08");
  });

  it("counts the day after a member's end date", () => {
    expect(disbandedMonth([[{ ...joined, endDate: "2025-03-31" }]])).toBe(
      "2025-04",
    );
  });

  it("takes the earlier of a planned leaving day and the end date", () => {
    expect(disbandedMonth([[joined, left("2025-09-15", "2025-03-31")]])).toBe(
      "2025-04",
    );
    expect(disbandedMonth([[joined, left("2025-03-15", "2025-09-30")]])).toBe(
      "2025-04",
    );
  });
});

const person = "018f4f6e-7b1a-4c3d-8e2f-000000000001";

describe("adding a feature team", () => {
  it("needs only a name, trimmed, with no lead", () => {
    expect(featureTeamRequestSchema.parse({ name: "  Search " })).toEqual({
      name: "Search",
      leadId: null,
    });
  });

  it("refuses a name that is empty or too long", () => {
    expect(featureTeamRequestSchema.safeParse({ name: "  " }).success).toBe(
      false,
    );
    expect(
      featureTeamRequestSchema.safeParse({
        name: "x".repeat(featureTeamLengths.name + 1),
      }).success,
    ).toBe(false);
  });

  it("refuses a lead who is not named by an identifier, and a day that is not one", () => {
    for (const asked of [
      { leadId: "someone" },
      { from: "soon" },
    ]) {
      expect(
        featureTeamRequestSchema.safeParse({ name: "Search", ...asked })
          .success,
      ).toBe(false);
    }
  });
});

describe("changing a feature team", () => {
  it("takes any of its details, or none", () => {
    expect(featureTeamChangeSchema.parse({})).toEqual({});
    expect(
      featureTeamChangeSchema.parse({
        name: "Search",
        leadId: person,
        from: "2026-01-05",
      }),
    ).toEqual({ name: "Search", leadId: person, from: "2026-01-05" });
  });

  it("drops members, which allocations decide", () => {
    expect(featureTeamChangeSchema.parse({ add: [person] })).toEqual({});
  });

});

describe("a feature team's draft", () => {
  const draft = {
    action: "changed",
    changed: ["leadId"],
    live: {},
    state: "waiting",
    madeBy: null,
    madeAs: null,
    madeAt: null,
    editors: [],
    changedBy: {},
  };

  it("may give the day its lead changes", () => {
    expect(
      featureTeamDraftSchema.parse({ ...draft, leadDay: "2026-01-05" }).leadDay,
    ).toBe("2026-01-05");
    expect(featureTeamDraftSchema.parse(draft).leadDay).toBeUndefined();
  });

  it("refuses a day that is not one", () => {
    expect(
      featureTeamDraftSchema.safeParse({ ...draft, leadDay: "soon" }).success,
    ).toBe(false);
  });
});
