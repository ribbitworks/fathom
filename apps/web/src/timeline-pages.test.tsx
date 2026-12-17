// SPDX-License-Identifier: Apache-2.0

// Tests for the Table | Timeline switch on each page whose table has dates, through the app's
// router: switching keeps the view and the record open in the address, and a page opens on its
// timeline when its last view showed it.

import { type Field, startingEffortConversions } from "@fathom/shared";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { accountList, manager, roleList } from "./test-accounts-page.tsx";
import { approver } from "./test-drafts-page.tsx";
import { followUps, pageAnswers, pageId, row } from "./test-private-pages.ts";
import { fictionalStream, streamsAnswer } from "./test-releases.ts";
import {
  fictionalUser,
  noPlanColumns,
  planAnswers,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

type Answers = Parameters<typeof serverAnswers>[0];

// An added Date column, which gives People a timeline.
const reviewOn: Field = {
  id: "f9",
  keyNumber: 9,
  name: "Review on",
  type: "date",
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
};

const session = (permissions: string[]) => () =>
  Response.json({ ...fictionalUser, permissions });

const keptViews = (page: string, last: object = {}): Answers => ({
  "GET /api/last-views": () => Response.json(last),
  [`PUT /api/last-views/${page}`]: () => new Response(null, { status: 204 }),
});

const peopleList = () =>
  Response.json({
    people: [
      {
        id: "p1",
        keyNumber: 1,
        preferredName: "Uma Fictional",
        employeeId: "FX-p1",
        positionId: "position-1",
        values: {},
      },
    ],
    fields: [reviewOn],
    order: [],
  });

const people: Answers = {
  "GET /api/session": session(["people:view"]),
  "GET /api/people": peopleList,
  "GET /api/lists": () => Response.json({ lists: [] }),
};

const planned = (columns: {
  featureColumns?: typeof noPlanColumns;
  activityColumns?: typeof noPlanColumns;
}): Answers => ({
  "GET /api/session": session(["plan:view", "features:view"]),
  "GET /api/projects": async () => {
    const answer = planAnswers([])["GET /api/projects"];
    const plan = (await answer().json()) as object;
    return Response.json({ ...plan, ...columns });
  },
  "GET /api/projects/choices": () =>
    Response.json({
      owners: [],
      statuses: [],
      featureStatuses: [],
      featureTeams: [],
      priorities: [],
      sizes: [],
      risks: [],
    }),
  "GET /api/release-streams": streamsAnswer([fictionalStream()]),
  "GET /api/effort-conversions": () => Response.json(startingEffortConversions),
});

const pages: [string, string, string, Answers][] = [
  ["People", "/people?search=Uma", "people", people],
  [
    "Accounts",
    "/accounts?search=Fictional",
    "accounts",
    {
      "GET /api/session": manager,
      "GET /api/roles": roleList,
      "GET /api/accounts": accountList,
    },
  ],
  [
    "a private page",
    `/mine/${pageId}?search=Check`,
    "mine",
    pageAnswers(
      followUps([row("r1", "Check offline conflicts", "2026-12-04")]),
    ),
  ],
  ["Activities", "/activities?search=Fictional", "activities", planned({})],
  [
    "Projects' Milestones tab",
    "/projects?tab=milestones&search=Fictional",
    "projects",
    planned({}),
  ],
  ["Features", "/features?search=Fictional", "features", planned({})],
];

describe("the Table | Timeline switch on a page whose table has dates", () => {
  it.each(pages)(
    "on %s, switches to the timeline and back, keeping the view in the address",
    async (_, path, page, answers) => {
      serverAnswers({ ...keptViews(page), ...answers });
      const history = renderApp(path);
      const address = () => new URLSearchParams(history.location.search);
      const search = address().get("search");

      await userEvent.click(
        await screen.findByRole("radio", { name: "Timeline" }),
      );
      expect([address().get("mode"), address().get("search")]).toEqual([
        "timeline",
        search,
      ]);

      await userEvent.click(screen.getByRole("radio", { name: "Table" }));
      expect([address().get("mode"), address().get("search")]).toEqual([
        null,
        search,
      ]);
    },
  );

  it("isn't offered on a page whose table shows no column marking a timeline", async () => {
    serverAnswers({ ...keptViews("customers"), ...planned({}) });
    renderApp("/projects?tab=customers");
    await screen.findByRole("grid", { name: "Customers" });
    expect(screen.queryByRole("radio", { name: "Timeline" })).toBeNull();
  });

  it("shows Features' Table chosen while every column marking one is hidden, so the timeline asked for isn't offered", async () => {
    serverAnswers({
      ...keptViews("features", {
        features: {
          table: "features",
          definition: {
            hidden: ["targetCycle", "startCycle", "release", "neededBy"],
          },
          mode: "timeline",
        },
      }),
      ...planned({}),
    });
    renderApp("/features");
    await screen.findByRole("grid", { name: "Features" });
    expect(
      (await screen.findByRole<HTMLInputElement>("radio", { name: "Table" }))
        .checked,
    ).toBe(true);
    expect(screen.queryByRole("radio", { name: "Timeline" })).toBeNull();
  });

  it("isn't offered on Drafts, though its table has dates", async () => {
    serverAnswers({
      ...keptViews("drafts"),
      "GET /api/session": approver,
      "GET /api/people": () =>
        Response.json({ people: [], fields: [], order: [] }),
      "GET /api/release-streams": streamsAnswer([]),
      "GET /api/lists": () => Response.json({ lists: [] }),
    });
    renderApp("/drafts");
    await screen.findByRole("grid", { name: "Drafts" });
    expect(screen.queryByRole("radio", { name: "Timeline" })).toBeNull();
  });

  it("shows People's timeline as of today, hiding the date row, whatever day the table shows", async () => {
    const fetch = serverAnswers({
      ...keptViews("people"),
      ...people,
      "GET /api/people?on=2025-03-01": peopleList,
      "GET /api/session": session(["people:view", "personal:view"]),
    });
    renderApp("/people?day=2025-03-01");
    expect(
      await screen.findByRole("button", { name: "Previous month" }),
    ).toBeDefined();
    const today = () =>
      fetch.mock.calls.filter(([url]) => url === "/api/people").length;
    const before = today();

    await userEvent.click(screen.getByRole("radio", { name: "Timeline" }));

    expect(screen.queryByRole("button", { name: "Previous month" })).toBeNull();
    await waitFor(() => {
      expect(today()).toBeGreaterThan(before);
    });
  });
});

describe("a page opening on its last view", () => {
  it("opens People on its timeline when its last view showed it", async () => {
    serverAnswers({
      ...keptViews("people", {
        people: { table: "people", definition: {}, mode: "timeline" },
      }),
      ...people,
    });
    const history = renderApp("/people");

    expect(
      (await screen.findByRole<HTMLInputElement>("radio", { name: "Timeline" }))
        .checked,
    ).toBe(true);
    expect(new URLSearchParams(history.location.search).get("mode")).toBe(
      "timeline",
    );
  });
});
