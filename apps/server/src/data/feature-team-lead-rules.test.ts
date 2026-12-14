// SPDX-License-Identifier: Apache-2.0

// Unit tests for who may lead a feature team, and how a planned hire that can't is refused, by what
// the role sees.

import { defaultClasses, startingRoles, withImplied } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  type Everyone,
  filledLeads,
  leadRefusal,
  type Member,
} from "./feature-team-rules.ts";
import { plannedHire, someone } from "./test-feature-team-people.ts";

const current = "person-current";
const joining = "person-joining";
const outsider = "person-outsider";
const hire = "hire-open";
const filledHire = "hire-filled";
const removedHire = "hire-removed";

describe("a team's new lead", () => {
  const seesPeople = {
    permissions: withImplied(
      startingRoles["workforce-administrator"].permissions,
    ),
    dataClasses: defaultClasses,
  };
  const seesNoEmployment = {
    permissions: withImplied(startingRoles["feature-lead"].permissions),
    dataClasses: defaultClasses,
  };
  const everyone: Everyone = new Map<string, Member>([
    [current, someone()],
    [joining, someone({ started: false, startDate: "2099-01-01" })],
    [outsider, someone({ left: true, endDate: "2021-06-30" })],
    [hire, plannedHire()],
    [filledHire, plannedHire({ filledBy: "person-filler" })],
    [removedHire, plannedHire({ removing: true })],
  ]);
  const refusal = (access: typeof seesPeople, leadId: string) =>
    leadRefusal(access, leadId, everyone);
  const cantLead = "This planned hire can't lead a team.";

  it.each([
    ["a role that sees employment dates", seesPeople],
    ["a role that doesn't", seesNoEmployment],
  ])(
    "asks %s for someone from People for a lead who is not a person",
    (_, access) => {
      expect(refusal(access, "person-unknown")).toBe(
        "Choose the lead from People",
      );
    },
  );

  it.each([
    ["a role that sees employment dates", seesPeople],
    ["a role that doesn't", seesNoEmployment],
  ])("takes a current person from %s", (_, access) => {
    expect(refusal(access, current)).toBeUndefined();
  });

  it("refuses someone who has left, as such, to a role that sees employment dates", () => {
    expect(refusal(seesPeople, outsider)).toBe(
      "Someone who has left can't lead a team",
    );
  });

  it.each([
    ["has left", outsider],
    ["has not started", joining],
  ])(
    "asks for someone from People for someone who %s, to a role that doesn't see employment dates",
    (_, leadId) => {
      expect(refusal(seesNoEmployment, leadId)).toBe(
        "Choose the lead from People",
      );
    },
  );

  it("takes someone who has not started from a role that sees employment dates", () => {
    expect(refusal(seesPeople, joining)).toBeUndefined();
  });

  it.each([
    ["a role that sees employment dates", seesPeople],
    ["a role that doesn't", seesNoEmployment],
  ])("takes an open planned hire from %s", (_, access) => {
    expect(refusal(access, hire)).toBeUndefined();
  });

  it("refuses a filled planned hire, saying so to a role that sees its fill", () => {
    expect(refusal(seesPeople, filledHire)).toBe(
      "This planned hire has been filled. Choose the person who filled it.",
    );
  });

  it("takes a filled planned hire from a role that doesn't see its fill, as an open one", () => {
    expect(refusal(seesNoEmployment, filledHire)).toBeUndefined();
  });

  it("refuses a planned hire drafted to be removed", () => {
    expect(refusal(seesPeople, removedHire)).toBe(
      "This planned hire is drafted to be removed, so it can't lead a team.",
    );
  });

  it("refuses a planned hire drafted to be removed to a role that doesn't see the hiring plan, without saying why", () => {
    expect(refusal(seesNoEmployment, removedHire)).toBe(cantLead);
  });
});

describe("the filled planned hires made leads", () => {
  const everyone: Everyone = new Map<string, Member>([
    [current, someone()],
    [hire, plannedHire()],
    [filledHire, plannedHire({ filledBy: "person-filler" })],
  ]);

  it.each([
    ["no lead", [null], []],
    ["a person", [current], []],
    ["an unfilled hire", [hire], []],
    ["someone not named", ["person-unknown"], []],
    ["a filled hire", [filledHire], [[filledHire, "person-filler"]]],
    [
      "a filled hire made lead of two teams, once",
      [filledHire, current, filledHire],
      [[filledHire, "person-filler"]],
    ],
  ] as const)(
    "given %s, is the filled hires and who fills each",
    (_, ids, filled) => {
      expect([...filledLeads(ids, everyone)]).toEqual(filled);
    },
  );
});
