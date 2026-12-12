// SPDX-License-Identifier: Apache-2.0

// Tests for a person's months under the user's private change over another's waiting team draft:
// the private row's marks, the row as the waiting draft makes it, and the rows Feature teams shows.

import type { TeamMonths } from "@fathom/shared";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { teamMonthRecords } from "./team-months.tsx";
import { openPage } from "./test-feature-teams.tsx";
import { fictionalTeamMonths, gridNow } from "./test-support.tsx";

const search = { id: "t-search", name: "Search", colour: null };
const mobile = { id: "t-mobile", name: "Mobile apps", colour: null };
const madeBy = {
  madeAs: "Engineering Manager",
  madeAt: "2027-03-01T09:00:00Z",
};

// Casey, on no team, whom a waiting draft adds to Mobile apps from March, and the user's private
// change over it moving to Search from April.
const data: TeamMonths = {
  months: ["2027-03", "2027-04"],
  teams: [search, mobile],
  people: [
    {
      id: "p-casey",
      preferredName: "Casey Fictional",
      manager: null,
      managers: {},
      teams: {},
      drafted: {
        teams: { "2027-03": [mobile.id], "2027-04": [search.id] },
        by: [mobile.id, search.id],
        shared: {
          teams: { "2027-03": [mobile.id], "2027-04": [mobile.id] },
          by: [mobile.id],
        },
      },
    },
  ],
  drafts: [
    {
      teamId: mobile.id,
      action: "changed",
      state: "waiting",
      unpublished: true,
      madeBy: "Engineering Operations Manager",
      ...madeBy,
      shared: {
        action: "changed",
        state: "waiting",
        madeBy: "Engineering Manager",
        ...madeBy,
      },
    },
    {
      teamId: search.id,
      action: "changed",
      state: "waiting",
      unpublished: true,
      madeBy: "Engineering Operations Manager",
      ...madeBy,
    },
  ],
};

const waiting = { state: "waiting" };
const mine = { state: "waiting", unpublished: true };

describe("a person's months under a private change over a waiting team draft", () => {
  it("keeps the waiting draft's mark on a team the private change leaves as that draft has it", () => {
    const [record] = teamMonthRecords(data, undefined, "both");

    expect([
      record?.teamsIn.get("2027-03"),
      record?.teamsIn.get("2027-04"),
    ]).toEqual([
      [{ ...mobile, drafted: "added", draftedBy: waiting }],
      [{ ...search, drafted: "added", draftedBy: mine }],
    ]);
  });

  it("gives the row the waiting draft beside it, made as that draft makes every month", () => {
    const [record] = teamMonthRecords(data, undefined, "both");

    expect([
      record?.draft?.unpublished,
      record?.draft?.shared?.state,
      record?.shared?.draft?.unpublished,
      record?.shared?.draft?.madeBy,
      record?.shared?.teamsIn.get("2027-04"),
    ]).toEqual([
      true,
      "waiting",
      undefined,
      "Engineering Manager",
      [{ ...mobile, drafted: "added", draftedBy: waiting }],
    ]);
  });

  it("gives a rejected published draft's row as rejected", () => {
    const [record] = teamMonthRecords(
      {
        ...data,
        drafts: data.drafts.map((draft) =>
          draft.shared === undefined
            ? draft
            : { ...draft, shared: { ...draft.shared, state: "rejected" } },
        ),
      },
      undefined,
      "both",
    );

    expect([
      record?.shared?.draft?.state,
      record?.shared?.teamsIn.get("2027-04"),
    ]).toEqual([
      "rejected",
      [{ ...mobile, drafted: "added", draftedBy: { state: "rejected" } }],
    ]);
  });

  it("gives a published draft removing a team, taken off every month of its row", () => {
    // Given Casey on Mobile apps, whose team a waiting draft removes, and the user's private change
    // over it
    const [record] = teamMonthRecords(
      {
        ...data,
        people: data.people.map((person) => ({
          ...person,
          teams: { "2027-03": [mobile.id], "2027-04": [mobile.id] },
          drafted: {
            teams: {},
            by: [mobile.id],
            shared: {
              teams: { "2027-03": [], "2027-04": [] },
              by: [mobile.id],
            },
          },
        })),
        drafts: data.drafts.flatMap((draft) =>
          draft.shared === undefined
            ? []
            : [{ ...draft, shared: { ...draft.shared, action: "deleted" } }],
        ),
      },
      undefined,
      "both",
    );

    expect(record?.shared?.teamsIn.get("2027-03")).toEqual([
      { ...mobile, drafted: "removed", draftedBy: waiting },
    ]);
  });

  it("gives the waiting draft's row alone where the private change leaves every month as that draft has it", () => {
    const [record] = teamMonthRecords(
      {
        ...data,
        people: data.people.map((person) => ({
          ...person,
          drafted: {
            teams: {
              "2027-03": [mobile.id],
              "2027-04": [search.id, mobile.id],
            },
            by: [mobile.id],
            shared: {
              teams: {
                "2027-04": [mobile.id, search.id],
                "2027-03": [mobile.id],
              },
              by: [mobile.id],
            },
          },
        })),
      },
      undefined,
      "both",
    );

    expect([
      record?.draft?.unpublished,
      record?.draft?.state,
      record?.shared,
      record?.teamsIn.get("2027-03"),
    ]).toEqual([
      undefined,
      "waiting",
      undefined,
      [{ ...mobile, drafted: "added", draftedBy: waiting }],
    ]);
  });

  it("keeps the waiting version under each team when grouped by feature team", () => {
    const records = teamMonthRecords(data, "feature-team", "both");

    expect(
      records.map(({ id, shared }) => [id === shared?.id, shared?.group]),
    ).toEqual(records.map(({ group }) => [true, group]));
  });
});

describe("Feature teams under a private change over a waiting team draft", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // The fictional months, with Casey under the private change over the waiting draft above.
  const months = (): Response =>
    Response.json({
      ...fictionalTeamMonths,
      teams: [...fictionalTeamMonths.teams, search],
      people: fictionalTeamMonths.people.map((person) =>
        person.id === "p-casey"
          ? { ...person, drafted: data.people[0]?.drafted }
          : person,
      ),
      drafts: data.drafts,
    });

  it("shows the waiting draft's row under the private row", async () => {
    await openPage("", { months });

    expect(document.querySelector('[class*="sharedRow"]')).not.toBeNull();
  });

  const caseyRow = () =>
    screen.getByText("Casey Fictional").closest("tr") as HTMLElement;

  it("shows the live row alone under Live only", async () => {
    await openPage("?show=live", { months });

    expect([
      document.querySelector('[class*="sharedRow"]'),
      caseyRow().textContent.includes("Platform reliability"),
      caseyRow().textContent.includes("Search"),
    ]).toEqual([null, true, false]);
  });

  it("shows the private row alone with drafts applied", async () => {
    await openPage("?show=drafts", { months });

    expect([
      document.querySelector('[class*="sharedRow"]'),
      caseyRow().textContent.includes("Search"),
    ]).toEqual([null, true]);
  });
});
