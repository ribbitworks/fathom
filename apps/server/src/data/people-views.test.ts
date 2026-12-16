// SPDX-License-Identifier: Apache-2.0

// Tests for what the access history records of a People answer: each view only where a row it
// sends, or who filled a hire, carries it, whatever else the read holds.

import type { HireTeam, Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { Revealed } from "./next-change.ts";
import { type PeopleSight, peopleViewsOf } from "./people-views.ts";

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

  it("record Personal details for a person's row, but no hiring plan, where the row holds them", () => {
    // When an answer sends a person's row alone, to a reader who sees Personal details in it and to
    // one who doesn't
    const views = [
      peopleViewsOf(sight(), [ann]),
      peopleViewsOf(sight({ personalInPeople: false }), [ann]),
    ];

    // Then only the first records Personal details, and neither the hiring plan
    expect(views).toEqual([{ ...none, personal: true }, none]);
  });

  it("record Personal details for a hire's row where it holds them", () => {
    // When an answer sends a hire's row alone, to a reader who sees Personal details in it and to
    // one who doesn't
    const views = [
      peopleViewsOf(sight(), [hire]),
      peopleViewsOf(sight({ personalInHires: false }), [hire]),
    ];

    // Then only the first records Personal details
    expect(views.map(({ personal }) => personal)).toEqual([true, false]);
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

  it("record Personal details for a hire's row carrying the days a team lead changes, where those are seen and Personal", () => {
    // Given a hire whose row holds nothing Personal but the teams it carries: one led from a day,
    // and one with no lead records
    const from = { leading: true, fromDate: "2099-01-01" };
    const team = (leads: HireTeam["leads"]): HireTeam => ({
      team: { id: "t1", name: "Fictional Team", colour: null },
      leads,
    });
    const led = row(hire.id, { teamsCarried: [team([from])] });
    const member = row(hire.id, { teamsCarried: [team([])] });
    const reader = sight({ personalInHires: false, personalInTeamDays: true });

    // When an answer sends each, and the led one where the days aren't seen and Personal
    const views = [
      peopleViewsOf(reader, [led]),
      peopleViewsOf(reader, [member]),
      peopleViewsOf({ ...reader, personalInTeamDays: false }, [led]),
    ];

    // Then only the first records Personal details
    expect(views.map(({ personal }) => personal)).toEqual([true, false, false]);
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

  it.each([
    ["a coming manager", { comingFrom: "2099-01-01" }, [true, false]],
    ["a coming Position", { comingPositionFrom: "2099-01-01" }, [false, true]],
    [
      "a coming Has reports",
      { comingIsManagerFrom: "2099-01-01" },
      [false, true],
    ],
    [
      "a coming column value",
      { comingValuesFrom: { f1: "2099-01-01" } },
      [false, true],
    ],
    [
      "no coming change",
      { comingFrom: null, comingPositionFrom: null, comingIsManagerFrom: null },
      [false, false],
    ],
  ])(
    "record %s held only by the submitted draft beneath a private change",
    (_held, fields, recorded) => {
      const person = row("p7", { draft: { live: {}, shared: { fields } } });

      const { reorganizations, plannedValues } = peopleViewsOf(sight(), [
        person,
      ]);

      expect([reorganizations, plannedValues]).toEqual(recorded);
    },
  );

  it("record what a Next change reveals, drafted or live, only for the person sent with it", () => {
    // Given a person whose Next change reveals every view
    const every = new Set<Revealed>([
      "hiringPlan",
      "reorganizations",
      "plannedValues",
    ]);
    const nothing = new Set<Revealed>();
    const reader = sight({
      nexts: new Map([
        [ann.id, { own: { revealedDrafted: every, revealedLive: nothing } }],
        ["p5", { own: { revealedDrafted: nothing, revealedLive: every } }],
        [
          "p6",
          {
            own: { revealedDrafted: nothing, revealedLive: nothing },
            beneath: { revealedDrafted: every, revealedLive: nothing },
          },
        ],
      ]),
    });

    // When one answer sends them, one a person whose live Next change reveals them, one a person
    // whose submitted one beneath a private change does, and another someone else
    const views = [
      peopleViewsOf(reader, [ann]),
      peopleViewsOf(reader, [row("p5")]),
      peopleViewsOf(reader, [row("p6")]),
      peopleViewsOf(reader, [row("p4")]),
    ];

    // Then only the first three record what they reveal
    expect(views).toEqual([
      {
        personal: true,
        hiringPlan: true,
        reorganizations: true,
        plannedValues: true,
      },
      {
        personal: true,
        hiringPlan: true,
        reorganizations: true,
        plannedValues: true,
      },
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
