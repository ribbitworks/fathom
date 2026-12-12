// SPDX-License-Identifier: Apache-2.0

// Tests for what the access history records of a People answer: each view only where a row it
// sends, or who filled a hire, carries it, whatever else the read holds.

import type { Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { Revealed } from "./data/next-change.ts";
import { type PeopleSight, peopleViewsOf } from "./data/people-views.ts";

const row = (id: string, more: object = {}) => ({ id, ...more }) as Person;
const ann = row("p1");
const hire = row("h1");

// A reader who sees Personal details in people's and hires' rows, and the whole hiring plan.
const sight = (more: Partial<PeopleSight> = {}): PeopleSight => ({
  personalInPeople: true,
  personalInHires: true,
  personalInTeamDays: false,
  wholePlan: true,
  hires: new Set([hire.id]),
  nexts: new Map(),
  ...more,
});
const none = {
  personal: false,
  hiringPlan: false,
  reorganizations: false,
  plannedValues: false,
};

describe("the views a People answer records", () => {
  it("are none for an answer sending no row", () => {
    // When an answer sends nothing, then it records nothing
    expect(peopleViewsOf(sight(), [])).toEqual(none);
  });

  it("record Personal details for a person's row, but no hiring plan", () => {
    // When an answer sends a person's row alone
    const views = peopleViewsOf(sight(), [ann]);

    // Then it records Personal details alone
    expect(views).toEqual({ ...none, personal: true });
  });

  it("record the hiring plan for a hire's row, or who filled a hire", () => {
    // When one answer sends a hire's row, and another a person's row and who filled a hire
    const views = [
      peopleViewsOf(sight({ personalInHires: false }), [hire]),
      peopleViewsOf(sight(), [ann], { [hire.id]: ann.id }),
    ];

    // Then each records the hiring plan
    expect(views.map(({ hiringPlan }) => hiringPlan)).toEqual([true, true]);
  });

  it("record Personal details for a hire's row carrying the days a team lead changes, where those are Personal", () => {
    // Given a hire whose row holds nothing Personal but the team days it carries
    const carrying = row(hire.id, { teamsCarried: [{ teamId: "t1" }] });
    const reader = sight({ personalInHires: false, personalInTeamDays: true });

    // When an answer sends it, and when the days aren't Personal
    const views = [
      peopleViewsOf(reader, [carrying]),
      peopleViewsOf({ ...reader, personalInTeamDays: false }, [carrying]),
    ];

    // Then only the first records Personal details
    expect(views.map(({ personal }) => personal)).toEqual([true, false]);
  });

  it("record reorganizations and planned values only for rows sent holding them", () => {
    // Given a person coming to a new manager, and one with a draft giving a coming Position
    const moving = row("p2", { comingFrom: "2099-01-01" });
    const promoted = row("p3", {
      draft: { live: { comingPositionFrom: "2099-01-01" } },
    });

    // When one answer sends them, and another only a person holding neither
    const sentThem = peopleViewsOf(sight(), [moving, promoted]);
    const sentAnn = peopleViewsOf(sight(), [ann]);

    // Then only the first records reorganizations and planned values
    expect([sentThem.reorganizations, sentThem.plannedValues]).toEqual([
      true,
      true,
    ]);
    expect([sentAnn.reorganizations, sentAnn.plannedValues]).toEqual([
      false,
      false,
    ]);
  });

  it("record what a Next change reveals only for the person sent with it", () => {
    // Given a person whose Next change reveals every view
    const every = new Set<Revealed>([
      "hiringPlan",
      "reorganizations",
      "plannedValues",
    ]);
    const reader = sight({
      nexts: new Map([
        [ann.id, { revealedDrafted: every, revealedLive: new Set() }],
      ]),
    });

    // When one answer sends them, and another someone else
    const views = [
      peopleViewsOf(reader, [ann]),
      peopleViewsOf(reader, [row("p4")]),
    ];

    // Then only the first records what it reveals
    expect(views).toEqual([
      {
        personal: true,
        hiringPlan: true,
        reorganizations: true,
        plannedValues: true,
      },
      { ...none, personal: true },
    ]);
  });

  it("record on another day what that day shows, for any row sent", () => {
    // Given a later day showing planned reorganizations, but not planned values
    const reader = sight({
      onDay: { reorganizations: true, plannedValues: false },
    });

    // When an answer sends a person
    const views = peopleViewsOf(reader, [ann]);

    // Then it records reorganizations from the day
    expect(views).toEqual({ ...none, personal: true, reorganizations: true });
  });
});
