// SPDX-License-Identifier: Apache-2.0

// Tests for links to records by their keys, with the server's answers simulated.

import type { RecordKeyKind, RecordLookup } from "@fathom/shared";
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fictionalUser,
  overviewGreeting,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";
import { refusal } from "./test-refusal.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const recordId = "40000000-0000-4000-8000-000000000001";
const otherId = "40000000-0000-4000-8000-000000000002";

const lookup = (answer: RecordLookup) => () => Response.json(answer);

const found = (kind: RecordKeyKind, more = {}) =>
  lookup({ result: "found", kind, id: recordId, ...more });

const peopleAnswer = () =>
  Response.json({
    people: [
      {
        id: recordId,
        keyNumber: 3,
        preferredName: "Quinn Fictional",
        employeeId: "FX-301",
        positionId: "position-1",
        values: {},
      },
    ],
    fields: [],
    order: [],
  });

// Follows a link from the home page, as a reader would, giving the browser's history and the
// requests the page sent.
async function follow(
  link: string,
  answers: Parameters<typeof serverAnswers>[0],
  permissions: readonly string[] = [],
) {
  const fetch = serverAnswers({
    "GET /api/session": () =>
      Response.json({
        ...fictionalUser,
        permissions: ["plan:view", "people:view", ...permissions],
      }),
    ...answers,
  });
  const history = renderApp("/");
  await screen.findByText(overviewGreeting);
  act(() => {
    history.push(link);
  });
  return { history, fetch };
}

describe("a link to a record found", () => {
  it.each([
    ["feature", "/features", `?open=${recordId}`],
    ["activity", "/activities", `?open=${recordId}`],
    ["project", "/projects", `?open=${recordId}`],
    ["proposal", "/projects", `?tab=proposals&open=${recordId}`],
    ["customer", "/projects", `?tab=customers&open=${recordId}`],
    ["milestone", "/projects", `?tab=milestones&open=${recordId}`],
    ["schedule", "/releases", `?tab=schedules&open=${recordId}`],
    ["release", "/releases", `?open=${recordId}`],
    ["team", "/org-chart", `?teams=feature&featureTeam=${recordId}`],
    ["list", `/lists/${recordId}`, ""],
    ["account", "/accounts", `?open=${recordId}`],
    ["role", "/roles", `?open=${recordId}`],
  ] as const)(
    "opens a %s on its page, with its details open",
    async (kind, pathname, search) => {
      const { history } = await follow(`/go/${kind}/2`, {
        [`GET /api/go/${kind}/2`]: found(kind),
      });
      await waitFor(() => {
        expect(history.location.pathname).toBe(pathname);
      });
      expect(history.location.search).toBe(search);
    },
  );

  it("passes on the discussion to open and the message it opens at", async () => {
    const messageId = "50000000-0000-4000-8000-000000000001";
    const { history } = await follow(
      `/go/feature/2?discussion=feature.${recordId}&at=${messageId}`,
      { "GET /api/go/feature/2": found("feature") },
    );
    await waitFor(() => {
      expect(history.location.pathname).toBe("/features");
    });
    expect(
      Object.fromEntries(new URLSearchParams(history.location.search)),
    ).toEqual({
      open: recordId,
      discussion: `feature.${recordId}`,
      at: messageId,
    });
  });

  it("passes on a person's discussion to their details on People", async () => {
    // A person's discussion is kept in the Personal class, which the role reads.
    const { history } = await follow(
      `/go/person/3?discussion=person.${recordId}`,
      {
        "GET /api/go/person/3": found("person"),
        "GET /api/people": peopleAnswer,
      },
      ["personal:view"],
    );
    await waitFor(() => {
      expect(
        Object.fromEntries(new URLSearchParams(history.location.search)),
      ).toEqual({ open: "FX-301", discussion: `person.${recordId}` });
    });
    expect(history.location.pathname).toBe("/people");
  });

  it("passes no discussion on to a kind of record that has none", async () => {
    const { history } = await follow(`/go/list/2?discussion=list.${recordId}`, {
      "GET /api/go/list/2": found("list"),
    });
    await waitFor(() => {
      expect(history.location.pathname).toBe(`/lists/${recordId}`);
    });
    expect(history.location.search).toBe("");
  });

  it("gives way to the record's page, so Back returns to the page the link was followed from", async () => {
    const { history } = await follow("/go/feature/2", {
      "GET /api/go/feature/2": found("feature"),
    });
    await waitFor(() => {
      expect(history.location.pathname).toBe("/features");
    });
    act(() => {
      history.back();
    });
    await waitFor(() => {
      expect(history.location.pathname).toBe("/");
    });
  });

  it("reads a key typed in any letter case, with or without the #", async () => {
    const { history } = await follow("/go/%23Feature-2", {
      "GET /api/go/feature/2": found("feature"),
    });
    await waitFor(() => {
      expect(history.location.pathname).toBe("/features");
    });
  });

  it.each(["person", "hire"] as const)(
    "opens a %s's details on People by their Employee ID",
    async (kind) => {
      const { history } = await follow(`/go/${kind}/3`, {
        [`GET /api/go/${kind}/3`]: found(kind),
        "GET /api/people": peopleAnswer,
      });
      await waitFor(() => {
        expect(history.location.search).toBe("?open=FX-301");
      });
      expect(history.location.pathname).toBe("/people");
    },
  );

  it("opens People alone for someone People doesn't list", async () => {
    const { history, fetch } = await follow("/go/person/3", {
      "GET /api/go/person/3": lookup({
        result: "found",
        kind: "person",
        id: otherId,
      }),
      "GET /api/people": peopleAnswer,
    });
    await waitFor(() => {
      expect(fetch.mock.calls.some(([url]) => url === "/api/people")).toBe(
        true,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(history.location.pathname).toBe("/people");
    expect(history.location.search).toBe(`?open=${otherId}`);
  });

  it.each([
    ["features", "/features"],
    ["activities", "/activities"],
    ["people", "/people"],
  ] as const)(
    "opens an added column on the %s table it is on",
    async (table, pathname) => {
      const { history } = await follow("/go/column/4", {
        "GET /api/go/column/4": found("column", { table }),
      });
      await waitFor(() => {
        expect(history.location.pathname).toBe(pathname);
      });
    },
  );

  it.each([
    ["proposals", "?tab=proposals"],
    ["customers", "?tab=customers"],
    ["milestones", "?tab=milestones"],
    ["projects", ""],
  ] as const)(
    "opens a column on %s on that table of Projects",
    async (table, search) => {
      const { history } = await follow("/go/column/4", {
        "GET /api/go/column/4": found("column", { table }),
      });
      await waitFor(() => {
        expect(history.location.pathname).toBe("/projects");
        expect(history.location.search).toBe(search);
      });
    },
  );

  it.each([
    ["releases", ""],
    ["schedules", "?tab=schedules"],
  ] as const)(
    "opens a column on %s on that table of Releases",
    async (table, search) => {
      const { history } = await follow("/go/column/4", {
        "GET /api/session": () =>
          Response.json({ ...fictionalUser, permissions: ["features:view"] }),
        "GET /api/go/column/4": found("column", { table }),
      });
      await waitFor(() => {
        expect(history.location.pathname).toBe("/releases");
        expect(history.location.search).toBe(search);
      });
    },
  );

  it("opens an added column that names no table on People", async () => {
    const { history } = await follow("/go/column/4", {
      "GET /api/go/column/4": found("column", {}),
    });
    await waitFor(() => {
      expect(history.location.pathname).toBe("/people");
    });
  });
});

describe("a link to a private page or row by its random key", () => {
  it.each([
    ["page", "/go/PAGE-K7QM", "GET /api/go/PAGE-K7QM", `/mine/${recordId}`, ""],
    [
      "row",
      "/go/row-4x9t",
      "GET /api/go/ROW-4X9T",
      `/mine/${otherId}`,
      `?open=${recordId}`,
    ],
  ] as const)(
    "opens a %s on its page's address",
    async (kind, link, asked, pathname, search) => {
      const { history } = await follow(link, {
        [asked]: lookup({
          result: "found",
          kind,
          id: recordId,
          pageId: kind === "row" ? otherId : recordId,
        }),
      });
      await waitFor(() => {
        expect(history.location.pathname).toBe(pathname);
      });
      expect(history.location.search).toBe(search);
    },
  );

  it("passes no discussion on to a private page", async () => {
    const { history } = await follow(
      `/go/PAGE-K7QM?discussion=feature.${recordId}`,
      {
        "GET /api/go/PAGE-K7QM": lookup({
          result: "found",
          kind: "page",
          id: recordId,
          pageId: recordId,
        }),
      },
    );
    await waitFor(() => {
      expect(history.location.pathname).toBe(`/mine/${recordId}`);
    });
    expect(history.location.search).toBe("");
  });

  it("says nothing was found for a key the reader may not follow", async () => {
    await follow("/go/ROW-4X9T", {
      "GET /api/go/ROW-4X9T": lookup({ result: "nothing" }),
    });
    expect(
      await screen.findByRole("heading", {
        name: "Nothing found for #ROW-4X9T",
      }),
    ).toBeDefined();
  });
});

describe("a link to no record", () => {
  it("says nothing was found, the same whether no record has the key or the reader may not see it", async () => {
    await follow("/go/feature/9", {
      "GET /api/go/feature/9": lookup({ result: "nothing" }),
    });
    expect(
      await screen.findByRole("heading", {
        name: "Nothing found for #FEATURE-9",
      }),
    ).toBeDefined();
    expect(
      screen.queryByRole("link", { name: "Show change history" }),
    ).toBeNull();
  });

  it("says a record was removed, linking to the change history", async () => {
    const { history } = await follow("/go/FEATURE-9", {
      "GET /api/go/feature/9": lookup({
        result: "removed",
        kind: "feature",
        id: recordId,
      }),
    });
    expect(
      await screen.findByRole("heading", { name: "#FEATURE-9 was removed" }),
    ).toBeDefined();
    act(() => {
      screen.getByRole("link", { name: "Show change history" }).click();
    });
    await waitFor(() => {
      expect(history.location.pathname).toBe("/changes");
    });
  });

  it.each([
    ["/go/nonsense", "Nothing found for nonsense"],
    ["/go/feature/first", "Nothing found for #FEATURE-first"],
    ["/go/ROW-01IL", "Nothing found for ROW-01IL"],
  ])(
    "says nothing was found for %s, which names no key, without asking the server",
    async (link, shown) => {
      const { fetch } = await follow(link, {});
      expect(await screen.findByText(shown)).toBeDefined();
      expect(fetch.mock.calls.some(([url]) => url.startsWith("/api/go/"))).toBe(
        false,
      );
    },
  );
});

describe("a link whose lookup fails", () => {
  it("shows the server problem page rather than a blank one", async () => {
    await follow("/go/feature/9", {
      "GET /api/go/feature/9": () => refusal(500, "Down"),
    });
    expect(
      await screen.findByText("Fathom could not reach its server."),
    ).toBeDefined();
  });
});
