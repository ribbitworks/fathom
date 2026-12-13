// SPDX-License-Identifier: Apache-2.0

// Unit tests for working out who is on a feature team from allocations.

import { describe, expect, it } from "vitest";
import { membershipsFromAllocations } from "./team-members.ts";

const team = "team-1";
const otherTeam = "team-2";
const person = "person-1";

const joins = (month: string, teamId = team, memberId = person) => ({
  teamId,
  memberId,
  member: true,
  fromDate: `${month}-01`,
});
const leaves = (month: string, teamId = team, memberId = person) => ({
  ...joins(month, teamId, memberId),
  member: false,
});

describe("membershipsFromAllocations", () => {
  it("puts someone on a team from the month their allocation starts until it stops", () => {
    expect(
      membershipsFromAllocations([
        {
          memberId: person,
          teamId: team,
          months: { "2027-01": 50, "2027-04": null },
        },
      ]),
    ).toEqual([joins("2027-01"), leaves("2027-04")]);
  });

  it("keeps someone on a team while any of its work holds a share", () => {
    expect(
      membershipsFromAllocations([
        {
          memberId: person,
          teamId: team,
          months: { "2027-01": 50, "2027-03": null },
        },
        {
          memberId: person,
          teamId: team,
          months: { "2027-02": 25, "2027-06": null },
        },
      ]),
    ).toEqual([joins("2027-01"), leaves("2027-06")]);
  });

  it("records no change when a share changes but stays above none", () => {
    expect(
      membershipsFromAllocations([
        {
          memberId: person,
          teamId: team,
          months: { "2027-01": 50, "2027-02": 100 },
        },
      ]),
    ).toEqual([joins("2027-01")]);
  });

  it("puts someone split across two teams' work on both", () => {
    expect(
      membershipsFromAllocations([
        { memberId: person, teamId: team, months: { "2027-02": 50 } },
        { memberId: person, teamId: otherTeam, months: { "2027-01": 50 } },
      ]),
    ).toEqual([joins("2027-01", otherTeam), joins("2027-02")]);
  });

  it("puts no one on a team for work no team delivers", () => {
    expect(
      membershipsFromAllocations([
        { memberId: person, teamId: null, months: { "2027-01": 100 } },
      ]),
    ).toEqual([]);
  });

  it("records nothing for an allocation that only stops", () => {
    expect(
      membershipsFromAllocations([
        { memberId: person, teamId: team, months: { "2027-01": null } },
      ]),
    ).toEqual([]);
  });
});
