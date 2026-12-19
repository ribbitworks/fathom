// SPDX-License-Identifier: Apache-2.0

// Tests for each page with a Views menu opening on the view it last showed, through the app's
// router.

import { startingEffortConversions } from "@fathom/shared";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fictionalStream, streamsAnswer } from "./test-releases.ts";
import {
  fictionalTeamMonths,
  fictionalUser,
  gridNow,
  monthsUrl,
  overviewGreeting,
  planAnswers,
  renderApp,
  serverAnswers,
  signedIn,
  signedOut,
} from "./test-support.tsx";

type Answers = Parameters<typeof serverAnswers>[0];

const roleId = "00000000-0000-4000-8000-000000000002";

const session = (permissions: string[]) => () =>
  Response.json({ ...fictionalUser, permissions });

const onePerson: Answers = {
  "GET /api/people": () =>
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
      fields: [],
      order: [],
    }),
  "GET /api/lists": () => Response.json({ lists: [] }),
};

const noChoices = () =>
  Response.json({
    owners: [],
    statuses: [],
    featureStatuses: [],
    featureTeams: [],
    priorities: [],
    sizes: [],
    risks: [],
  });

const plan: Answers = {
  ...planAnswers([]),
  "GET /api/projects/choices": noChoices,
  "GET /api/release-streams": streamsAnswer([fictionalStream()]),
  "GET /api/effort-conversions": () => Response.json(startingEffortConversions),
};

// Opens a page with this last view of it kept, giving the address it settled on and its history.
function openOn(
  path: string,
  page: string,
  last: object,
  permissions: string[],
  answers: Answers,
) {
  serverAnswers({
    "GET /api/session": session(permissions),
    "GET /api/last-views": () => Response.json({ [page]: last }),
    [`PUT /api/last-views/${page}`]: () => new Response(null, { status: 204 }),
    ...answers,
  });
  const history = renderApp(path);
  return {
    address: () => new URLSearchParams(history.location.search),
    history,
  };
}

describe("People opening on the view it last showed", () => {
  const open = (path: string, definition: object) =>
    openOn(path, "people", { table: "people", definition }, ["people:view"], {
      ...onePerson,
    });
  const searchBox = async () =>
    screen.findByRole<HTMLInputElement>("textbox", { name: "Search people" });

  it.each([
    ["on it when the address names no view", "/people", "Fictional"],
    [
      "on the address's own view when it names one",
      "/people?search=Other",
      "Other",
    ],
  ])("opens %s", async (_, path, search) => {
    open(path, { search: "Fictional" });
    expect((await searchBox()).value).toBe(search);
  });

  it("keeps its last view when chosen in the menu while it is open", async () => {
    // Given People open on its last view
    open("/people", { search: "Fictional" });
    expect((await searchBox()).value).toBe("Fictional");

    // When People is chosen in the left-hand menu
    await userEvent.click(screen.getByRole("link", { name: "People" }));

    // Then it still shows that view
    expect((await searchBox()).value).toBe("Fictional");
  });

  it("shows the default when chosen in the menu with no last view, leaving no mark to go back to", async () => {
    // Given People open on its default, with no last view kept
    const { address, history } = open("/people", {});
    expect((await searchBox()).value).toBe("");

    // When People is chosen in the left-hand menu
    await userEvent.click(screen.getByRole("link", { name: "People" }));

    // Then it still shows its default, and the history holds no menu choice
    expect((await searchBox()).value).toBe("");
    expect(address().toString()).toBe("");
    expect(history.location.state).not.toHaveProperty("fromMenu");
  });

  it("opens a cleared view as the page's default", async () => {
    const { address } = open("/people", {});
    expect((await searchBox()).value).toBe("");
    expect(address().toString()).toBe("");
  });
});

describe("Projects opening on the view it last showed", () => {
  it.each([
    [
      "the tab it showed, even when its view was cleared",
      { table: "proposals", definition: {} },
      "Proposals",
      ["proposals", null],
    ],
    [
      "the first tab, with no tab in the address",
      { table: "projects", definition: { search: "Fictional" } },
      "Projects",
      [null, "Fictional"],
    ],
  ])("opens on %s", async (_, last, grid, shown) => {
    const { address } = openOn(
      "/projects",
      "projects",
      last,
      ["plan:view", "features:view"],
      plan,
    );

    await screen.findByRole("grid", { name: grid });
    expect([address().get("tab"), address().get("search")]).toEqual(shown);
  });
});

describe("Releases opening on the view it last showed", () => {
  it.each([
    ["with its choices", { choices: { past: "shown" } }, "shown"],
    ["when its view was cleared", {}, null],
  ])("opens on the Cycles tab %s", async (_, definition, past) => {
    const { address } = openOn(
      "/releases",
      "releases",
      { table: "cycles", definition },
      fictionalUser.permissions,
      plan,
    );

    await screen.findByRole("grid", { name: "Cycles" });
    expect([address().get("tab"), address().get("past")]).toEqual([
      "cycles",
      past,
    ]);
  });
});

describe("Features opening on the view it last showed", () => {
  it.each([
    [
      "the Board with the parts of its cards hidden",
      { choices: { hide: ["status"] } },
      "board",
      ["board", '["status"]'],
    ],
    ["the table when its view was cleared", {}, undefined, [null, null]],
  ])("opens on %s", async (_, definition, mode, shown) => {
    const { address } = openOn(
      "/features",
      "features",
      { table: "features", definition, mode },
      ["plan:view", "features:view"],
      plan,
    );

    await screen.findByRole("button", { name: /^Group by/ });
    expect([address().get("mode"), address().get("hide")]).toEqual(shown);
  });

  it("opens on a saved view without waiting for the views, which keep no day", async () => {
    // Given Features' last view is a saved view, and its views never answer
    const view = "00000000-0000-4000-8000-0000000000f1";
    const { address } = openOn(
      "/features",
      "features",
      { table: "features", definition: {}, view },
      ["plan:view", "features:view"],
      {
        ...plan,
        "GET /api/views/features": () => new Promise(() => undefined),
      },
    );

    // When the page opens
    await screen.findByRole("button", { name: /^Group by/ });

    // Then it shows the saved view
    expect(address().get("view")).toBe(view);
  });
});

describe("Drafts opening on the view it last showed", () => {
  it.each([
    ["on the tab it showed", { choices: { tab: "all" } }, /^All drafts/u],
    ["on the role's first tab when its view was cleared", {}, /^Private/u],
  ])("opens %s", async (_, definition, tab) => {
    openOn(
      "/drafts",
      "drafts",
      { table: "drafts", definition },
      ["people:view", "people:edit"],
      onePerson,
    );

    expect(
      await screen.findByRole("tab", { name: tab, selected: true }),
    ).toBeDefined();
  });

  it("opens a link to a draft on the tab the link is for, not the tab it showed", async () => {
    openOn(
      "/drafts?open=fictional-draft",
      "drafts",
      { table: "drafts", definition: { choices: { tab: "all" } } },
      ["people:view", "people:edit"],
      onePerson,
    );

    expect(
      await screen.findByRole("tab", { name: /^Private/u, selected: true }),
    ).toBeDefined();
  });
});

describe("Roles opening on the view it last showed", () => {
  it("opens on it, keeping a role's details the address names", async () => {
    const { address } = openOn(
      `/roles?open=${roleId}`,
      "roles",
      { table: "roles", definition: { search: "Fictional" } },
      ["administration:view"],
      {
        "GET /api/roles": () => Response.json({ roles: [] }),
      },
    );

    expect(
      (
        await screen.findByRole<HTMLInputElement>("textbox", {
          name: "Search roles",
        })
      ).value,
    ).toBe("Fictional");
    expect(address().get("open")).toBe(roleId);
  });
});

describe("Data classes opening on the view it last showed", () => {
  it("opens on it, keeping a built-in detail's details the address names", async () => {
    const { address } = openOn(
      "/data-classes?open=startDate",
      "data-classes",
      { table: "data-classes", definition: { search: "date" } },
      ["data:classify", "personal:view"],
      {},
    );

    expect(
      (
        await screen.findByRole<HTMLInputElement>("textbox", {
          name: "Search items",
        })
      ).value,
    ).toBe("date");
    expect(address().get("open")).toBe("startDate");
    expect(
      await screen.findByRole("region", { name: "Start date" }),
    ).toBeDefined();
  });
});

describe("the Org chart opening on the view it last showed", () => {
  it.each([
    ["with its choices", { choices: { teams: "feature" } }, "feature"],
    ["as it opens when its view was cleared", {}, null],
  ])("opens the chart %s", async (_, definition, teams) => {
    const { address } = openOn(
      "/org-chart",
      "org-chart",
      { table: "org-chart", definition },
      ["people:view", "feature-teams:view"],
      {
        ...onePerson,
        "GET /api/org-chart": () => Response.json({ people: [], drafted: [] }),
      },
    );

    await screen.findByRole("heading", { name: "Org chart" });
    expect(address().get("teams")).toBe(teams);
  });

  it.each([
    ["one team alone", { team: "FX-p9" }, "team"],
    ["feature teams", { teams: "feature" }, "teams"],
  ])(
    "opens whole to find a person where it last showed %s",
    async (_, choices, key) => {
      const { address } = openOn(
        "/org-chart?person=FX-p1",
        "org-chart",
        { table: "org-chart", definition: { choices } },
        ["people:view", "feature-teams:view"],
        {
          ...onePerson,
          "GET /api/org-chart": () =>
            Response.json({ people: [], drafted: [] }),
        },
      );

      await screen.findByRole("heading", { name: "Org chart" });
      expect([address().get(key), address().get("person")]).toEqual([
        null,
        "FX-p1",
      ]);
    },
  );

  it("opens on the day the address names, not the view it last showed", async () => {
    const day = "2026-01-05";
    const chart = () => Response.json({ people: [], drafted: [] });
    const { address } = openOn(
      `/org-chart?day=${day}`,
      "org-chart",
      { table: "org-chart", definition: { choices: { teams: "feature" } } },
      ["people:view", "feature-teams:view", "personal:view"],
      {
        ...onePerson,
        "GET /api/org-chart": chart,
        [`GET /api/org-chart?on=${day}`]: chart,
      },
    );

    await screen.findByRole("heading", { name: "Org chart" });
    expect(address().get("day")).toBe(day);
    expect(address().get("teams")).toBeNull();
  });
  it("opens on the day its last view kept, with no saved view", async () => {
    const day = "2027-01-01";
    const chart = () => Response.json({ people: [], drafted: [] });
    const { address } = openOn(
      "/org-chart",
      "org-chart",
      { table: "org-chart", definition: { day } },
      ["people:view", "feature-teams:view", "personal:view"],
      {
        ...onePerson,
        "GET /api/org-chart": chart,
        [`GET /api/org-chart?on=${day}`]: chart,
      },
    );

    await screen.findByRole("heading", { name: "Org chart" });
    expect(address().get("day")).toBe(day);
  });
});

describe("a page with tabs opening from a link", () => {
  const id = "30000000-0000-4000-8000-000000000001";

  it.each([
    ["a project", "Projects", `/projects?open=${id}`, "proposals"],
    ["a project's column", "Projects", `/projects?column=${id}`, "proposals"],
    [
      "a note in a project's cell",
      "Projects",
      `/projects?tableNote=${id}.${id}`,
      "proposals",
    ],
    ["a release", "Releases", `/releases?open=${id}`, "release-streams"],
  ])(
    "opens on the tab of %s, though another was last shown",
    async (_, heading, path, table) => {
      const { address } = openOn(
        path,
        heading.toLowerCase(),
        { table, definition: {} },
        ["plan:view", "features:view"],
        plan,
      );

      await screen.findByRole("heading", { name: heading, level: 1 });
      expect(address().get("tab")).toBeNull();
    },
  );
});

describe("Capacity opening on the view it last showed", () => {
  const capacity: Answers = {
    [monthsUrl]: () => Response.json(fictionalTeamMonths),
    "GET /api/allocations": () =>
      Response.json({ allocations: [], features: [], activities: [] }),
    "GET /api/org-chart": () => Response.json({ people: [], drafted: [] }),
    "GET /api/feature-teams": () => Response.json({ teams: [] }),
  };
  // People last showed a search, kept to those under.
  const onAllocations = {
    table: "capacity",
    definition: { search: "Casey", choices: { under: "shown" } },
  };
  const open = (path: string) =>
    openOn(
      path,
      "capacity",
      onAllocations,
      [
        "allocations:view",
        "feature-teams:view",
        "people:view",
        "personal:view",
      ],
      capacity,
    );

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens on the tab and view it last showed, with its choices, when the address names neither", async () => {
    const { address } = open("/capacity");

    await screen.findByRole("grid", { name: "Allocations by month" });
    expect([
      address().get("mode"),
      address().get("search"),
      address().get("under"),
    ]).toEqual(["people", "Casey", "shown"]);
  });

  it("opens on the last view when the address names the tab it was on", async () => {
    const { address } = open("/capacity?mode=people");

    await screen.findByRole("grid", { name: "Allocations by month" });
    expect(address().get("search")).toBe("Casey");
  });

  it.each([
    ["Feature assignments' old address", "/feature-assignments"],
    ["an address naming Features", "/capacity?mode=features"],
  ])("opens Features for %s, though People was last shown", async (_, path) => {
    const { address } = open(path);

    await screen.findByRole("grid", { name: "Features by month" });
    expect([
      address().get("mode"),
      address().get("search"),
      address().get("under"),
    ]).toEqual(["features", null, null]);
  });
});

describe("reading the views kept", () => {
  const callsTo = (fetch: ReturnType<typeof serverAnswers>, url: string) =>
    fetch.mock.calls.filter(([called]) => called === url);

  it("asks for them beside the session, not once it answers", async () => {
    // Given a session the server hasn't answered yet
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const fetch = serverAnswers({
      "GET /api/session": async () => {
        await answered;
        return session(["people:view"])();
      },
      "GET /api/last-views": () =>
        Response.json({
          people: { table: "people", definition: { search: "Fictional" } },
        }),
      ...onePerson,
    });

    // When a page opens
    renderApp("/people");

    // Then the views kept are asked for already, and the page opens on its own once the session
    // answers
    await vi.waitFor(() => {
      expect(callsTo(fetch, "/api/session")).toHaveLength(1);
    });
    expect(callsTo(fetch, "/api/last-views")).toHaveLength(1);
    answer();
    expect(
      (
        await screen.findByRole<HTMLInputElement>("textbox", {
          name: "Search people",
        })
      ).value,
    ).toBe("Fictional");
  });

  it("asks for them once, however many pages open", async () => {
    const fetch = serverAnswers({
      "GET /api/session": session(["people:view"]),
      "GET /api/last-views": () => Response.json({}),
      ...onePerson,
    });
    renderApp("/people");
    await screen.findByRole("textbox", { name: "Search people" });

    await userEvent.click(screen.getByRole("link", { name: "Overview" }));

    expect(await screen.findByText(overviewGreeting)).toBeDefined();
    expect(callsTo(fetch, "/api/last-views")).toHaveLength(1);
  });

  it("sends someone to sign in when the views kept find the session has ended", async () => {
    // Given a session that answers, then ends before the views kept answer
    let session = signedIn;
    let sessionAnswered: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      sessionAnswered = resolve;
    });
    const fetch = serverAnswers({
      "GET /api/session": () => {
        const answer = session();
        sessionAnswered();
        return answer;
      },
      "GET /api/last-views": async () => {
        await answered;
        session = signedOut;
        return signedOut();
      },
    });

    // When a page opens
    renderApp("/people");

    // Then the sign-in page shows, each read again only once as the page is checked afresh
    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeDefined();
    expect([
      callsTo(fetch, "/api/session").length,
      callsTo(fetch, "/api/last-views").length,
    ]).toEqual([2, 2]);
  });

  it("sends someone signed out to sign in, asking for the session once", async () => {
    const fetch = serverAnswers({
      "GET /api/session": signedOut,
      "GET /api/last-views": signedOut,
    });

    renderApp("/people");

    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeDefined();
    expect(callsTo(fetch, "/api/session")).toHaveLength(1);
  });
});
