// SPDX-License-Identifier: Apache-2.0

// Tests for the sidebar's folds, kept for the account, and for Mine's first pages and Show all,
// with the server's responses simulated.

import {
  type AccountSettings,
  type AccountSettingsChange,
  withSettingsChange,
  type SidebarSection,
} from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { followUps, pageAnswers, pageId } from "./test-private-pages.ts";
import {
  bodyOf,
  findSidebar,
  renderApp,
  serverAnswers,
  timesAsked,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const settingsPath = "/api/account-settings";

// The last page kept for the page most tests open, so opening it sends nothing.
const opened: AccountSettings["lastPages"] = { help: "/help" };

const settings = (
  foldedSections: SidebarSection[] = [],
  lastPages = opened,
): AccountSettings => ({ foldedSections, lastPages, newestFirst: false });

// The server keeping each change as it does, applied to what it keeps.
function keptByServer(start: AccountSettings) {
  let kept = start;
  return {
    read: () => Response.json(kept),
    change: (init?: RequestInit) => {
      kept = withSettingsChange(
        kept,
        JSON.parse(init?.body as string) as AccountSettingsChange,
      );
      return Response.json(kept);
    },
  };
}

// Fictional pages under Mine, the first of them the one pageAnswers opens.
const pages = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id:
      index === 0
        ? pageId
        : `20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    name: `Fictional page ${String(index + 1)}`,
    position: index,
  }));

function answers({
  folded = [],
  last = opened,
  listed = pages(2),
  change,
}: {
  folded?: SidebarSection[];
  last?: AccountSettings["lastPages"];
  listed?: ReturnType<typeof pages>;
  change?: (init?: RequestInit) => Response | Promise<Response>;
} = {}) {
  const server = keptByServer(settings(folded, last));
  return serverAnswers({
    ...pageAnswers(followUps([])),
    "GET /api/private-pages": () => Response.json(listed),
    [`GET ${settingsPath}`]: server.read,
    [`PATCH ${settingsPath}`]: change ?? server.change,
  });
}

const heading = async (name: string) =>
  within(await findSidebar()).findByRole("button", { name });

const link = (name: string) =>
  within(screen.getByRole("navigation", { name: "Sections" })).queryByRole(
    "link",
    { name },
  );

describe("a section's heading", () => {
  it("folds the section, keeping the fold for the account", async () => {
    // Given every section open
    const fetch = answers();
    renderApp("/help");
    const plan = await heading("Plan");
    expect(plan.getAttribute("aria-expanded")).toBe("true");
    expect(link("Projects")).not.toBeNull();

    // When its heading is selected
    await userEvent.click(plan);

    // Then its pages go, the heading says it's folded, and the fold is kept
    expect(link("Projects")).toBeNull();
    expect(plan.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", settingsPath)).toEqual([
        { folds: { plan: true } },
      ]);
    });
  });

  it("sends only the section folded, keeping a fold made in another browser", async () => {
    // Given History folded in another browser since this one read the folds
    const server = keptByServer(settings());
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/private-pages": () => Response.json(pages(2)),
      [`GET ${settingsPath}`]: server.read,
      [`PATCH ${settingsPath}`]: server.change,
    });
    renderApp("/help");
    const plan = await heading("Plan");
    server.change({ body: JSON.stringify({ folds: { history: true } }) });

    // When Plan is folded here
    await userEvent.click(plan);

    // Then only Plan is sent, and History stays folded, shown once the server answers
    await waitFor(async () => {
      expect((await heading("History")).getAttribute("aria-expanded")).toBe(
        "false",
      );
    });
    expect(bodyOf(fetch, "PATCH", settingsPath)).toEqual([
      { folds: { plan: true } },
    ]);
  });

  it("opens a folded section again", async () => {
    answers({ folded: ["plan"] });
    renderApp("/help");
    const plan = await heading("Plan");
    await waitFor(() => {
      expect(plan.getAttribute("aria-expanded")).toBe("false");
    });

    await userEvent.click(plan);

    expect(link("Projects")).not.toBeNull();
  });

  it("starts folded where the account folded it", async () => {
    answers({ folded: ["help"], last: {} });
    renderApp("/");
    await waitFor(async () => {
      expect((await heading("Help")).getAttribute("aria-expanded")).toBe(
        "false",
      );
    });
    expect(link("Help pages")).toBeNull();
    expect(link("Projects")).not.toBeNull();
  });

  it("keeps the current page shown under it while folded", async () => {
    answers({ folded: ["plan"] });
    renderApp("/projects");
    await waitFor(async () => {
      expect((await heading("Plan")).getAttribute("aria-expanded")).toBe(
        "false",
      );
    });
    expect(link("Projects")?.getAttribute("aria-current")).toBe("page");
    expect(link("Features")).toBeNull();
  });

  it("keeps the last page opened shown under it, unmarked, until another of its pages is opened", async () => {
    // Given Plan folded with Projects open
    const fetch = answers({
      folded: ["plan"],
      last: { ...opened, plan: "/projects" },
    });
    const history = renderApp("/projects");
    await waitFor(async () => {
      expect((await heading("Plan")).getAttribute("aria-expanded")).toBe(
        "false",
      );
    });

    // When a page in another section is opened
    await userEvent.click(
      await screen.findByRole("link", { name: "Help pages" }),
    );

    // Then Projects stays under Plan, no longer marked as the current page
    await waitFor(() => {
      expect(link("Help pages")?.getAttribute("aria-current")).toBe("page");
    });
    expect(link("Projects")?.getAttribute("aria-current")).toBeNull();
    expect(link("Features")).toBeNull();

    // And when another of Plan's pages is opened, it takes Projects' place, kept for the account
    history.push("/features");
    await waitFor(() => {
      expect(link("Projects")).toBeNull();
    });
    expect(link("Features")?.getAttribute("aria-current")).toBe("page");
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", settingsPath)).toEqual([
        { lastPages: { plan: "/features" } },
      ]);
    });
  });

  it("starts with the account's last page under a folded heading", async () => {
    answers({ folded: ["plan"], last: { ...opened, plan: "/features" } });
    renderApp("/help");
    await waitFor(() => {
      expect(link("Features")).not.toBeNull();
    });
    expect(link("Features")?.getAttribute("aria-current")).toBeNull();
    expect(link("Projects")).toBeNull();
  });

  it("says nothing when the server refuses a last page, and doesn't send it again", async () => {
    // Given the server refusing every change
    const fetch = answers({
      last: {},
      change: () => new Response(null, { status: 500 }),
    });

    // When a page is opened
    renderApp("/help");

    // Then its last page is sent once, refused, read again, and nothing is said
    await waitFor(() => {
      expect(timesAsked(fetch, settingsPath)).toBe(3);
    });
    expect(bodyOf(fetch, "PATCH", settingsPath)).toEqual([
      { lastPages: { help: "/help" } },
    ]);
    expect(link("Help pages")?.getAttribute("aria-current")).toBe("page");
    expect(
      screen.queryByText(
        "Fathom could not save which sidebar sections are open. Try again in a moment.",
      ),
    ).toBeNull();
  });

  it("keeps a page opened before the folds were read once they are", async () => {
    // Given the folds unread at first
    let reads = 0;
    const server = keptByServer(settings());
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/private-pages": () => Response.json(pages(2)),
      [`GET ${settingsPath}`]: () => {
        reads += 1;
        return reads === 1
          ? new Response(null, { status: 500 })
          : server.read();
      },
      [`PATCH ${settingsPath}`]: server.change,
    });
    renderApp("/projects");

    // When they are read again
    await userEvent.click(await heading("Plan"));

    // Then the page opened is kept
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", settingsPath)).toContainEqual({
        lastPages: { plan: "/projects" },
      });
    });
  });

  it("sends a page opened after a fold still on its way", async () => {
    // Given the server slow to keep a fold
    let answerFirst: () => void = () => undefined;
    const server = keptByServer(settings());
    let sent = 0;
    const fetch = answers({
      change: (init) => {
        sent += 1;
        const answer = server.change(init);
        return sent === 1
          ? new Promise<Response>((resolve) => {
              answerFirst = () => {
                resolve(answer);
              };
            })
          : answer;
      },
    });
    const history = renderApp("/help");
    const plan = await heading("Plan");

    // When Plan is folded, and Features opened before the fold is kept
    await userEvent.click(plan);
    history.push("/features");
    await waitFor(() => {
      expect(link("Features")?.getAttribute("aria-current")).toBe("page");
    });
    answerFirst();

    // Then both are kept, in order, and Plan stays folded with Features under it
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", settingsPath)).toEqual([
        { folds: { plan: true } },
        { lastPages: { plan: "/features" } },
      ]);
    });
    expect(plan.getAttribute("aria-expanded")).toBe("false");
    expect(link("Projects")).toBeNull();
  });

  it("goes back to the folds kept when the server refuses a change, saying so", async () => {
    answers({ change: () => new Response(null, { status: 500 }) });
    renderApp("/help");
    const plan = await heading("Plan");

    await userEvent.click(plan);

    await waitFor(() => {
      expect(plan.getAttribute("aria-expanded")).toBe("true");
    });
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Fathom could not save which sidebar sections are open. Try again in a moment.",
    );
  });

  it("goes back to the folds last kept when the server can't be reached to read them again", async () => {
    // Given the server answering the first read, then nothing more
    let reads = 0;
    serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/private-pages": () => Response.json(pages(2)),
      [`GET ${settingsPath}`]: () => {
        reads += 1;
        return reads === 1
          ? Response.json(settings())
          : new Response(null, { status: 503 });
      },
      [`PATCH ${settingsPath}`]: () => new Response(null, { status: 503 }),
    });
    renderApp("/help");
    const plan = await heading("Plan");

    // When a fold is refused
    await userEvent.click(plan);

    // Then the heading is open again, as last kept, though the folds can't be read again
    await screen.findByText(
      "Fathom could not save which sidebar sections are open. Try again in a moment.",
    );
    await waitFor(() => {
      expect(reads).toBe(2);
    });
    expect(plan.getAttribute("aria-expanded")).toBe("true");
  });

  it("sends quick changes one at a time, in order, each with every fold", async () => {
    // Given the server slow to answer the first change
    let answerFirst: () => void = () => undefined;
    const first = new Promise<Response>((resolve) => {
      answerFirst = () => {
        resolve(Response.json(settings(["plan"])));
      };
    });
    let sent = 0;
    const fetch = answers({
      change: () => {
        sent += 1;
        return sent === 1 ? first : Response.json(settings(["plan", "help"]));
      },
    });
    renderApp("/help");
    const plan = await heading("Plan");
    const help = await heading("Help");

    // When two headings are folded before the first change is answered
    await userEvent.click(plan);
    await userEvent.click(help);

    // Then the second waits for the first, carrying both folds, and both stay folded
    expect(bodyOf(fetch, "PATCH", settingsPath)).toHaveLength(1);
    answerFirst();
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", settingsPath)).toEqual([
        { folds: { plan: true } },
        { folds: { help: true } },
      ]);
    });
    expect(plan.getAttribute("aria-expanded")).toBe("false");
    expect(help.getAttribute("aria-expanded")).toBe("false");
  });

  it("leaves a refused change to the next one sent after it", async () => {
    // Given the server refusing the first of two quick changes
    let refuseFirst: () => void = () => undefined;
    const first = new Promise<Response>((resolve) => {
      refuseFirst = () => {
        resolve(new Response(null, { status: 500 }));
      };
    });
    let sent = 0;
    answers({
      change: () => {
        sent += 1;
        return sent === 1 ? first : Response.json(settings(["plan", "help"]));
      },
    });
    renderApp("/help");
    const plan = await heading("Plan");
    const help = await heading("Help");

    // When two headings are folded, and the first change is refused
    await userEvent.click(plan);
    await userEvent.click(help);
    refuseFirst();

    // Then the second, carrying both folds, is kept, with nothing said
    await waitFor(() => {
      expect(sent).toBe(2);
    });
    await waitFor(() => {
      expect(help.getAttribute("aria-expanded")).toBe("false");
    });
    expect(plan.getAttribute("aria-expanded")).toBe("false");
    expect(
      screen.queryByText(
        "Fathom could not save which sidebar sections are open. Try again in a moment.",
      ),
    ).toBeNull();
  });

  it("doesn't fold before the account's folds are read, so none is lost, saying so", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(followUps([])),
      "GET /api/private-pages": () => Response.json(pages(2)),
      [`GET ${settingsPath}`]: () => new Response(null, { status: 500 }),
    });
    renderApp("/help");
    const plan = await heading("Plan");

    await userEvent.click(plan);

    expect(plan.getAttribute("aria-expanded")).toBe("true");
    expect(bodyOf(fetch, "PATCH", settingsPath)).toEqual([]);
    expect(
      await screen.findByText("Fathom could not load the sidebar. Try again."),
    ).toBeDefined();
  });
});

describe("the collapsed rail", () => {
  it("follows the folds, keeping the current page under a folded heading", async () => {
    // Given Plan, Mine and Help folded, with Help's page open, in the rail
    localStorage.setItem("fathom-sidebar-collapsed", "true");
    answers({ folded: ["plan", "mine", "help"] });
    renderApp("/help");
    const sidebar = await findSidebar();

    // Then the folded sections show nothing but the current page, as the open sidebar does
    expect(
      await within(sidebar).findByRole("link", { name: "Help pages" }),
    ).toBeDefined();
    await waitFor(() => {
      expect(
        within(sidebar).queryByRole("link", { name: "Projects" }),
      ).toBeNull();
    });
    expect(
      within(sidebar).queryByRole("link", { name: "Fictional page 2" }),
    ).toBeNull();
    expect(within(sidebar).getByRole("link", { name: "Drafts" })).toBeDefined();
    expect(within(sidebar).queryByRole("button", { name: "Plan" })).toBeNull();
  });
});

describe("Mine's pages", () => {
  const showAll = async () =>
    within(await findSidebar()).findByRole("button", {
      name: /^Show (?:all|less)/u,
    });

  it("shows the first 8, then Show all counting every page, then New page", async () => {
    answers({ listed: pages(10) });
    renderApp("/help");
    const control = await showAll();
    expect(control.textContent).toBe("Show all (10)");
    expect(control.getAttribute("aria-expanded")).toBe("false");
    expect(link("Fictional page 8")).not.toBeNull();
    expect(link("Fictional page 9")).toBeNull();
    const sidebar = await findSidebar();
    const after = within(sidebar).getByRole("button", { name: "New page" });
    expect(
      control.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("unfolds the rest in place with Show all, keeping focus on it as it reads Show less", async () => {
    answers({ listed: pages(10) });
    renderApp("/help");
    const control = await showAll();

    await userEvent.click(control);

    expect(link("Fictional page 10")).not.toBeNull();
    expect(control.textContent).toBe("Show less");
    expect(document.activeElement).toBe(control);
  });

  it("shows no Show all for 8 pages or fewer", async () => {
    answers({ listed: pages(8) });
    renderApp("/help");
    expect(
      await within(await findSidebar()).findByRole("link", {
        name: "Fictional page 8",
      }),
    ).toBeDefined();
    expect(
      within(await findSidebar()).queryByRole("button", {
        name: /^Show all/u,
      }),
    ).toBeNull();
  });

  it("shows a page past the first 8 alone after them while it is open", async () => {
    const listed = pages(10);
    answers({ listed });
    renderApp(`/mine/${String(listed[9]?.id)}`);
    await showAll();
    expect(link("Fictional page 10")?.getAttribute("aria-current")).toBe(
      "page",
    );
    expect(link("Fictional page 9")).toBeNull();
  });

  it("keeps a last page past the first 8 shown alone while folded", async () => {
    const listed = pages(10);
    answers({
      listed,
      folded: ["mine"],
      last: { ...opened, mine: String(listed[9]?.id) },
    });
    renderApp("/help");
    await waitFor(() => {
      expect(link("Fictional page 10")).not.toBeNull();
    });
    expect(link("Fictional page 1")).toBeNull();
  });

  it("hides Show all and New page while folded", async () => {
    answers({ listed: pages(10), folded: ["mine"] });
    renderApp("/help");
    await waitFor(async () => {
      expect((await heading("Mine")).getAttribute("aria-expanded")).toBe(
        "false",
      );
    });
    const sidebar = await findSidebar();
    expect(
      within(sidebar).queryByRole("button", { name: "New page" }),
    ).toBeNull();
    expect(
      within(sidebar).queryByRole("button", { name: /^Show all/u }),
    ).toBeNull();
    expect(link("Fictional page 1")).toBeNull();
  });

  it("shows the first 8 in the rail, then a ⋯ named Show all", async () => {
    localStorage.setItem("fathom-sidebar-collapsed", "true");
    answers({ listed: pages(10) });
    renderApp("/help");
    const sidebar = await findSidebar();
    const more = await within(sidebar).findByRole("button", {
      name: "Show all (10)",
    });

    await userEvent.click(more);

    expect(
      within(sidebar).getByRole("link", { name: "Fictional page 10" }),
    ).toBeDefined();
  });
});
