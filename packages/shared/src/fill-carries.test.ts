// SPDX-License-Identifier: Apache-2.0

// Unit tests for what filling a planned hire carries to its person: the feature teams it leads, today
// or later, and its allocations, with the drafts of them a fill waits on.

import { describe, expect, it } from "vitest";
import {
  allocationDraftsBlockingFill,
  type AllocationOnFill,
  carriedByFill,
  carriedOnFill,
  ledByFill,
  heldAllocationsRefusal,
  leadsTodayOrLater,
} from "./fill-carries.ts";

const today = "2026-06-15";
const start = "2026-09-01";
const team = "team-1";
const otherTeam = "team-2";
const person = "person-filling";

const on = (fromDate: string, teamId = team) => ({
  teamId,
  leading: true,
  fromDate,
});
const off = (fromDate: string, teamId = team) => ({
  teamId,
  leading: false,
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
const ended = (fromDate: string, teamId = team) => ({ teamId, fromDate });

describe("what filling a planned hire carries to its person", () => {
  it("moves a record in force today to the person's start, ending the hire's there", () => {
    expect(carriedOnFill([on("2026-04-01")], person, start, today)).toEqual({
      person: [personOn(start)],
      ended: [ended(start)],
    });
  });

  it("moves a record in force today to today when the person started before then, so no past day changes", () => {
    expect(
      carriedOnFill([on("2026-06-01")], person, "2026-03-01", today),
    ).toEqual({
      person: [personOn(today)],
      ended: [ended(today)],
    });
  });

  it("keeps the day of a record the person's start comes on", () => {
    expect(carriedOnFill([on(start)], person, start, today)).toEqual({
      person: [personOn(start)],
      ended: [ended(start)],
    });
  });

  it("keeps the day of a later record after the person's start", () => {
    expect(carriedOnFill([on("2026-10-01")], person, start, today)).toEqual({
      person: [personOn("2026-10-01")],
      ended: [ended("2026-10-01")],
    });
  });

  it("moves a later record before the person's start to it", () => {
    expect(carriedOnFill([on("2026-07-01")], person, start, today)).toEqual({
      person: [personOn(start)],
      ended: [ended(start)],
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
      ended: [ended(start)],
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
    ).toEqual({ person: [personOn(start)], ended: [ended(start)] });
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
      ended: [ended(today)],
    });
  });

  it("moves a record in force today to today when the person has no start date", () => {
    expect(carriedOnFill([on("2026-01-01")], person, null, today)).toEqual({
      person: [personOn(today)],
      ended: [ended(today)],
    });
  });

  it("keeps a later record's day when the person has no start date", () => {
    expect(carriedOnFill([on("2026-07-01")], person, null, today)).toEqual({
      person: [personOn("2026-07-01")],
      ended: [ended("2026-07-01")],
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
      ended: [ended(start), ended("2026-10-01", otherTeam)],
    });
  });

  it("passes a lead to the person until the team's next lead, given the team's leads as the hire's or not", () => {
    // Given the hire leading from April, then someone else from December
    const leads = [on("2026-04-01"), off("2026-12-01")];

    // Then the person leads from their start, until December
    expect(carriedOnFill(leads, person, start, today)).toEqual({
      person: [personOn(start), personOff("2026-12-01")],
      ended: [ended(start)],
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

describe("whether a planned hire leads a team today or later", () => {
  const starts = (fromDate: string) => ({ leading: true, fromDate });
  const stops = (fromDate: string) => ({ leading: false, fromDate });

  it.each([
    ["it started before today", [starts("2026-01-01")]],
    ["it starts later", [starts("2099-01-01")]],
    ["it stops later", [starts("2026-01-01"), stops("2099-01-01")]],
    [
      "it stopped and starts again later, whatever order its records come in",
      [starts("2099-01-01"), stops("2026-02-01"), starts("2026-01-01")],
    ],
  ])("is when %s", (_, records) => {
    expect(leadsTodayOrLater(records, today)).toBe(true);
  });

  it.each([
    ["it stopped today", [starts("2026-01-01"), stops(today)]],
    ["it stopped before today", [starts("2026-01-01"), stops("2026-02-01")]],
    ["it has no records", []],
  ])("isn't when %s", (_, records) => {
    expect(leadsTodayOrLater(records, today)).toBe(false);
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
      leadsEnded: [ended(start)],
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
        carriedByFill({ leads: [] }, { id: person, startDate: start }, today),
      ),
    ]).toEqual([]);
  });
});

describe("allocationDraftsBlockingFill", () => {
  const hire = "hire-1";
  const allocation = (
    id: string,
    of: Partial<AllocationOnFill>,
  ): AllocationOnFill => ({
    id,
    personId: null,
    plannedHireId: null,
    featureId: null,
    activityId: null,
    ...of,
  });
  const hireOn = allocation("hire-on-feature", {
    plannedHireId: hire,
    featureId: "feature-1",
  });

  it.each<[string, AllocationOnFill, boolean]>([
    ["the hire's", hireOn, true],
    [
      "the hire's, drafted to be added",
      allocation("added", { plannedHireId: hire, activityId: "activity-1" }),
      true,
    ],
    [
      "the person's on the hire's feature",
      allocation("same", { personId: person, featureId: "feature-1" }),
      true,
    ],
    [
      "the person's on another feature",
      allocation("other", { personId: person, featureId: "feature-2" }),
      false,
    ],
    [
      "the person's on an activity the hire isn't on",
      allocation("activity", { personId: person, activityId: "activity-2" }),
      false,
    ],
    [
      "someone else's on the hire's feature",
      allocation("else", { personId: "someone-else", featureId: "feature-1" }),
      false,
    ],
    [
      "another hire's",
      allocation("hire-2", { plannedHireId: "hire-2", featureId: "feature-1" }),
      false,
    ],
  ])("judges a draft of %s", (_, drafted, blocks) => {
    expect(
      allocationDraftsBlockingFill([drafted], [hireOn], hire, person),
    ).toEqual(blocks ? [drafted.id] : []);
  });

  it("holds a draft of the person's on work the hire's draft adds", () => {
    const added = allocation("added", {
      plannedHireId: hire,
      featureId: "feature-3",
    });
    const theirs = allocation("theirs", {
      personId: person,
      featureId: "feature-3",
    });

    expect(
      allocationDraftsBlockingFill([added, theirs], [], hire, person),
    ).toEqual(["added", "theirs"]);
  });

  it("holds a draft of the person's on an activity the hire is on", () => {
    const hireOnActivity = allocation("hire-on-activity", {
      plannedHireId: hire,
      activityId: "activity-1",
    });
    const theirs = allocation("theirs", {
      personId: person,
      activityId: "activity-1",
    });

    expect(
      allocationDraftsBlockingFill([theirs], [hireOnActivity], hire, person),
    ).toEqual(["theirs"]);
  });

  it("judges no person's drafts for a new person", () => {
    const theirs = allocation("theirs", {
      personId: person,
      featureId: "feature-1",
    });

    expect(
      allocationDraftsBlockingFill([theirs], [hireOn], hire, null),
    ).toEqual([]);
  });
});

describe("heldAllocationsRefusal", () => {
  it.each<[(string | null)[], number, string]>([
    [
      [],
      1,
      "A draft of allocations this fill changes is waiting. Approve or discard it before filling the hire.",
    ],
    [
      [],
      2,
      "Drafts of allocations this fill changes are waiting. Approve or discard them before filling the hire.",
    ],
    [
      ["Ana Fictional"],
      1,
      "Ana Fictional has a draft of allocations this fill changes. Approve or discard it before filling the hire.",
    ],
    [
      ["Ana Fictional"],
      2,
      "Ana Fictional has drafts of allocations this fill changes. Approve or discard them before filling the hire.",
    ],
    [
      ["Bo Sample", null, "Ana Fictional", "Bo Sample"],
      2,
      "Ana Fictional and Bo Sample have drafts of allocations this fill changes. Approve or discard them before filling the hire.",
    ],
  ])("names %j for %d drafts", (makers, drafts, words) => {
    expect(heldAllocationsRefusal(makers, drafts)).toBe(words);
  });
});
