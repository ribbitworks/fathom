// SPDX-License-Identifier: Apache-2.0

// Unit tests for what filling a planned hire carries to its person: the feature teams it leads, today
// or later.

import { describe, expect, it } from "vitest";
import {
  carriedByFill,
  carriedOnFill,
  ledByFill,
  onTeamTodayOrLater,
} from "./fill-carries.ts";

const today = "2026-06-15";
const start = "2026-09-01";
const team = "team-1";
const otherTeam = "team-2";
const person = "person-filling";

const on = (fromDate: string, teamId = team) => ({
  teamId,
  member: true,
  fromDate,
});
const off = (fromDate: string, teamId = team) => ({
  teamId,
  member: false,
  fromDate,
});
const personOn = (fromDate: string, teamId = team) => ({
  ...on(fromDate, teamId),
  memberId: person,
});
const personOff = (fromDate: string, teamId = team) => ({
  ...off(fromDate, teamId),
  memberId: person,
});
const ended = (fromDate: string, wasOn: boolean, teamId = team) => ({
  teamId,
  fromDate,
  wasOn,
});

describe("what filling a planned hire carries to its person", () => {
  it("moves a record in force today to the person's start, ending the hire's there", () => {
    expect(carriedOnFill([on("2026-04-01")], person, start, today)).toEqual({
      person: [personOn(start)],
      ended: [ended(start, true)],
    });
  });

  it("moves a record in force today to today when the person started before then, so no past day changes", () => {
    expect(
      carriedOnFill([on("2026-06-01")], person, "2026-03-01", today),
    ).toEqual({
      person: [personOn(today)],
      ended: [ended(today, true)],
    });
  });

  it("keeps the day of a record the person's start comes on", () => {
    expect(carriedOnFill([on(start)], person, start, today)).toEqual({
      person: [personOn(start)],
      ended: [ended(start, false)],
    });
  });

  it("keeps the day of a later record after the person's start", () => {
    expect(carriedOnFill([on("2026-10-01")], person, start, today)).toEqual({
      person: [personOn("2026-10-01")],
      ended: [ended("2026-10-01", false)],
    });
  });

  it("moves a later record before the person's start to it", () => {
    expect(carriedOnFill([on("2026-07-01")], person, start, today)).toEqual({
      person: [personOn(start)],
      ended: [ended(start, true)],
    });
  });

  it("carries leaving later, after the person's start", () => {
    expect(
      carriedOnFill(
        [on("2026-04-01"), off("2026-12-01")],
        person,
        start,
        today,
      ),
    ).toEqual({
      person: [personOn(start), personOff("2026-12-01")],
      ended: [ended(start, true)],
    });
  });

  it("carries nothing of a team the hire leaves before the person's start", () => {
    expect(
      carriedOnFill(
        [on("2026-04-01"), off("2026-08-01")],
        person,
        start,
        today,
      ),
    ).toEqual({ person: [], ended: [] });
  });

  it("carries nothing of a team the hire left before today", () => {
    expect(
      carriedOnFill(
        [on("2026-01-01"), off("2026-02-01")],
        person,
        "2026-01-15",
        today,
      ),
    ).toEqual({ person: [], ended: [] });
  });

  it("takes the latest of the records moved to the person's start", () => {
    expect(
      carriedOnFill(
        [on("2026-04-01"), off("2026-07-01"), on("2026-08-01")],
        person,
        start,
        today,
      ),
    ).toEqual({ person: [personOn(start)], ended: [ended(start, true)] });
  });

  it("leaves the hire's records before the one in force today with the hire", () => {
    expect(
      carriedOnFill(
        [on("2026-01-01"), off("2026-02-01"), on("2026-03-01")],
        person,
        "2026-02-15",
        today,
      ),
    ).toEqual({
      person: [personOn(today)],
      ended: [ended(today, true)],
    });
  });

  it("moves a record in force today to today when the person has no start date", () => {
    expect(carriedOnFill([on("2026-01-01")], person, null, today)).toEqual({
      person: [personOn(today)],
      ended: [ended(today, true)],
    });
  });

  it("keeps a later record's day when the person has no start date", () => {
    expect(carriedOnFill([on("2026-07-01")], person, null, today)).toEqual({
      person: [personOn("2026-07-01")],
      ended: [ended("2026-07-01", false)],
    });
  });

  it("carries each team apart, whatever order the records come in", () => {
    expect(
      carriedOnFill(
        [
          off("2026-12-01"),
          on("2026-10-01", otherTeam),
          on("2026-04-01"),
          off("2026-05-01", otherTeam),
          on("2026-02-01", otherTeam),
        ],
        person,
        start,
        today,
      ),
    ).toEqual({
      person: [
        personOn(start),
        personOff("2026-12-01"),
        personOn("2026-10-01", otherTeam),
      ],
      ended: [ended(start, true), ended("2026-10-01", false, otherTeam)],
    });
  });

  it("passes a lead to the person until the team's next lead, given the team's leads as the hire's or not", () => {
    // Given the hire leading from April, then someone else from December
    const leads = [on("2026-04-01"), off("2026-12-01")];

    // Then the person leads from their start, until December
    expect(carriedOnFill(leads, person, start, today)).toEqual({
      person: [personOn(start), personOff("2026-12-01")],
      ended: [ended(start, true)],
    });
  });

  it("carries nothing of a team the hire never leads today or later", () => {
    expect(
      carriedOnFill(
        [off("2026-01-01"), off("2026-10-01")],
        person,
        start,
        today,
      ),
    ).toEqual({ person: [], ended: [] });
  });
});

describe("whether a planned hire is on a team today or later", () => {
  const joins = (fromDate: string) => ({ member: true, fromDate });
  const leaves = (fromDate: string) => ({ member: false, fromDate });

  it.each([
    ["it joined before today", [joins("2026-01-01")]],
    ["it joins later", [joins("2099-01-01")]],
    ["it leaves later", [joins("2026-01-01"), leaves("2099-01-01")]],
    [
      "it left and joins again later, whatever order its records come in",
      [joins("2099-01-01"), leaves("2026-02-01"), joins("2026-01-01")],
    ],
  ])("is when %s", (_, records) => {
    expect(onTeamTodayOrLater(records, today)).toBe(true);
  });

  it.each([
    ["it left today", [joins("2026-01-01"), leaves(today)]],
    ["it left before today", [joins("2026-01-01"), leaves("2026-02-01")]],
    ["it has no records", []],
  ])("isn't when %s", (_, records) => {
    expect(onTeamTodayOrLater(records, today)).toBe(false);
  });
});

describe("what a fill carries", () => {
  it("passes the hire's lead to the person from their start, ending the hire's", () => {
    expect(
      carriedByFill(
        { leads: [on("2026-04-01")] },
        { id: person, startDate: start },
        today,
      ),
    ).toEqual({
      leadsEnded: [ended(start, true)],
      leads: [{ teamId: team, fromDate: start, leadId: person }],
    });
  });

  it("writes no record for the next lead's day, which stays theirs", () => {
    expect(
      carriedByFill(
        { leads: [on("2026-04-01"), off("2026-12-01")] },
        { id: person, startDate: start },
        today,
      ).leads,
    ).toEqual([{ teamId: team, fromDate: start, leadId: person }]);
  });
});

describe("the teams a fill has its person lead", () => {
  it("names each team's first day the person leads it", () => {
    const carried = carriedByFill(
      {
        leads: [
          on("2026-11-01"),
          off("2026-12-01"),
          on("2027-01-01"),
          on(start, otherTeam),
        ],
      },
      { id: person, startDate: start },
      today,
    );

    expect([...ledByFill(carried)]).toEqual([
      [team, "2026-11-01"],
      [otherTeam, start],
    ]);
  });

  it("names none when the hire leads no team", () => {
    expect([
      ...ledByFill(
        carriedByFill(
          { leads: [] },
          { id: person, startDate: start },
          today,
        ),
      ),
    ]).toEqual([]);
  });
});
