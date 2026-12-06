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
  folded = [] as SidebarSection[],
  listed = pages(2),
  change = keptFolds(["plan"]),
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

  it("goes back to the folds kept when the server refuses a change", async () => {
    answers({ change: () => new Response(null, { status: 500 }) });
    renderApp("/help");
    const plan = await heading("Plan");

    await userEvent.click(plan);

    await waitFor(() => {
      expect(plan.getAttribute("aria-expanded")).toBe("true");
    });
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
