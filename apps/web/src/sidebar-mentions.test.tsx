// SPDX-License-Identifier: Apache-2.0

// Tests for Mentions in the sidebar: its count of new mentions on every page, read aloud, in the
// rail too, and on History's heading while the section is folded, with the server's responses
// simulated.

import type { SidebarSection } from "@fathom/shared";
import { within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  findSidebar,
  renderApp,
  serverAnswers,
  signedIn,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function answers(fresh: number, foldedSections: SidebarSection[] = []) {
  return serverAnswers({
    "GET /api/session": signedIn,
    "GET /api/mentions/count": () => Response.json({ new: fresh }),
    "GET /api/account-settings": () =>
      Response.json({ foldedSections, lastPages: {} }),
  });
}

const history = async () =>
  within(await findSidebar()).findByRole("group", { name: /^History/u });

describe("Mentions in the sidebar", () => {
  it("comes last under History for every role, with its count of new mentions read aloud", async () => {
    // Given a Team Member with two new mentions
    answers(2);

    // When any page opens
    renderApp("/help");

    // Then Mentions is History's last page, saying how many are new
    const mentions = await within(await history()).findByRole("link", {
      name: "Mentions, 2 new",
    });
    expect(within(await history()).getAllByRole("link").at(-1)).toBe(
      mentions,
    );
  });

  it("shows no count while none are new", async () => {
    // Given no new mentions
    answers(0);

    // When a page opens
    renderApp("/help");

    // Then Mentions is plain
    expect(
      await within(await history()).findByRole("link", { name: "Mentions" }),
    ).toBeDefined();
  });

  it("keeps the count in the rail, beside the icon", async () => {
    // Given the sidebar collapsed to its rail
    localStorage.setItem("fathom-sidebar-collapsed", "true");
    answers(3);

    // When a page opens
    renderApp("/help");

    // Then the rail's Mentions says how many are new
    expect(
      await within(await findSidebar()).findByRole("link", {
        name: "Mentions, 3 new",
      }),
    ).toBeDefined();
  });

  it("puts the count on History's heading while it is folded, and only then", async () => {
    // Given History folded, with one new mention
    answers(1, ["history"]);

    // When a page opens
    renderApp("/help");

    // Then the heading says one is new
    const heading = await within(await findSidebar()).findByRole("button", {
      name: "History, 1 new",
    });
    expect(heading.getAttribute("aria-expanded")).toBe("false");
    expect(
      within(await findSidebar()).queryByRole("link", { name: /^Mentions/u }),
    ).toBeNull();
  });

  it("leaves an open History's heading plain", async () => {
    // Given History open, with one new mention
    answers(1);

    // When a page opens
    renderApp("/help");
    await within(await history()).findByRole("link", {
      name: "Mentions, 1 new",
    });

    // Then the heading names the section alone
    expect(
      within(await findSidebar()).getByRole("button", { name: "History" }),
    ).toBeDefined();
  });
});
