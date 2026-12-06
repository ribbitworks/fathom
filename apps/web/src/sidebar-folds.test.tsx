// SPDX-License-Identifier: Apache-2.0

// Tests for the sidebar's folds, kept for the account, and for Mine's first pages and Show all,
// with the server's responses simulated.

import type { SidebarSection } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { followUps, pageAnswers, pageId } from "./test-private-pages.ts";
import {
  bodyOf,
  findSidebar,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const settingsPath = "/api/account-settings";

const keptFolds =
  (foldedSections: SidebarSection[] = []) =>
  () =>
    Response.json({ foldedSections });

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
  listed = pages(2),
  change = keptFolds(["plan"]),
}: {
  folded?: SidebarSection[];
  listed?: ReturnType<typeof pages>;
  change?: () => Response | Promise<Response>;
} = {}) {
  return serverAnswers({
    ...pageAnswers(followUps([])),
    "GET /api/private-pages": () => Response.json(listed),
    [`GET ${settingsPath}`]: keptFolds(folded),
    [`PATCH ${settingsPath}`]: change,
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
        { foldedSections: ["plan"] },
      ]);
    });
  });

  it("opens a folded section again", async () => {
    answers({ folded: ["plan"], change: keptFolds() });
    renderApp("/help");
    const plan = await heading("Plan");
    await waitFor(() => {
      expect(plan.getAttribute("aria-expanded")).toBe("false");
    });

    await userEvent.click(plan);

    expect(link("Projects")).not.toBeNull();
  });

  it("starts folded where the account folded it", async () => {
    answers({ folded: ["help"] });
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

  it("goes back to the folds kept when the server refuses a change, saying so", async () => {
    answers({ change: () => new Response(null, { status: 500 }) });
    renderApp("/help");
    const plan = await heading("Plan");

    await userEvent.click(plan);

    await waitFor(() => {
      expect(plan.getAttribute("aria-expanded")).toBe("true");
    });
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Fathom could not keep the sidebar's folds.",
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
          ? Response.json({ foldedSections: [] })
          : new Response(null, { status: 503 });
      },
      [`PATCH ${settingsPath}`]: () => new Response(null, { status: 503 }),
    });
    renderApp("/help");
    const plan = await heading("Plan");

    // When a fold is refused
    await userEvent.click(plan);

    // Then the heading is open again, as last kept, though the folds can't be read again
    await screen.findByText("Fathom could not keep the sidebar's folds.");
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
        resolve(Response.json({ foldedSections: ["plan"] }));
      };
    });
    let sent = 0;
    const fetch = answers({
      change: () => {
        sent += 1;
        return sent === 1
          ? first
          : Response.json({ foldedSections: ["plan", "help"] });
      },
    });
    renderApp("/projects");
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
        { foldedSections: ["plan"] },
        { foldedSections: ["plan", "help"] },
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
        return sent === 1
          ? first
          : Response.json({ foldedSections: ["plan", "help"] });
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
      screen.queryByText("Fathom could not keep the sidebar's folds."),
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
      await screen.findByText(
        "Fathom could not read the sidebar's folds. Try again.",
      ),
    ).toBeDefined();
  });
});

describe("the collapsed rail", () => {
  it("shows every section whole, whatever is folded", async () => {
    localStorage.setItem("fathom-sidebar-collapsed", "true");
    answers({ folded: ["plan", "mine"] });
    renderApp("/help");
    const sidebar = await findSidebar();
    expect(
      await within(sidebar).findByRole("link", { name: "Projects" }),
    ).toBeDefined();
    expect(
      await within(sidebar).findByRole("link", { name: "Fictional page 2" }),
    ).toBeDefined();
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
    answers({ listed: pages(10), folded: ["mine"] });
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
