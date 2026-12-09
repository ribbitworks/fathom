// SPDX-License-Identifier: Apache-2.0

// Tests for Mentions in the sidebar: its count of new mentions on every page, read aloud, in the
// rail too, and on History's heading while the section is folded, with the server's responses
// simulated.

import { defaultAccountSettings, type SidebarSection } from "@fathom/shared";
import { waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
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

// The server's answers, with the count of new mentions it gives from now on.
function answers(fresh: number, foldedSections: SidebarSection[] = []) {
  let count = fresh;
  serverAnswers({
    "GET /api/session": signedIn,
    "GET /api/mentions/count": () => Response.json({ new: count }),
    "GET /api/account-settings": () =>
      Response.json({ ...defaultAccountSettings, foldedSections }),
  });
  return (next: number) => {
    count = next;
  };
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
    expect(
      within(await history())
        .getAllByRole("link")
        .at(-1),
    ).toBe(mentions);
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

  it("counts on a folded heading only what its hidden pages hold, so the count shows once", async () => {
    // Given History folded while Mentions, with one new mention, is open
    answers(1, ["history"]);

    // When the page opens
    renderApp("/mentions");

    // Then Mentions shows under the heading with its count, and the heading has none
    expect(
      await within(await history()).findByRole("link", {
        name: "Mentions, 1 new",
      }),
    ).toBeDefined();
    expect(
      within(await findSidebar()).getByRole("button", { name: "History" }),
    ).toBeDefined();
  });

  it("puts the count on a folded heading's line in the rail", async () => {
    // Given the rail, with History folded and two new mentions
    localStorage.setItem("fathom-sidebar-collapsed", "true");
    answers(2, ["history"]);

    // When a page opens
    renderApp("/help");

    // Then History's group says two are new
    expect(
      await within(await findSidebar()).findByRole("group", {
        name: "History, 2 new",
      }),
    ).toBeDefined();
  });

  it("reads the count again as another page opens", async () => {
    // Given one new mention, then another posted
    const postAnother = answers(1);
    renderApp("/help");
    await within(await history()).findByRole("link", {
      name: "Mentions, 1 new",
    });
    postAnother(2);

    // When another page opens
    await userEvent.click(
      within(await findSidebar()).getByRole("link", { name: "Overview" }),
    );

    // Then the count follows
    expect(
      await within(await history()).findByRole("link", {
        name: "Mentions, 2 new",
      }),
    ).toBeDefined();
  });

  it("waits for a page's own reads before reading the count again", async () => {
    // Given a page whose read is held
    let answerMentions: (answer: Response) => void = () => undefined;
    const fetch = serverAnswers({
      "GET /api/session": signedIn,
      "GET /api/mentions/count": () => Response.json({ new: 1 }),
      "GET /api/account-settings": () =>
        Response.json({ foldedSections: [], lastPages: {} }),
      "GET /api/mentions": () =>
        new Promise<Response>((resolve) => {
          answerMentions = resolve;
        }),
    });
    const counts = () =>
      fetch.mock.calls.filter(([url]) => url === "/api/mentions/count").length;
    renderApp("/help");
    await within(await history()).findByRole("link", {
      name: "Mentions, 1 new",
    });
    const before = counts();

    // When that page opens, and its read is answered
    await userEvent.click(
      within(await history()).getByRole("link", { name: "Mentions, 1 new" }),
    );
    await waitFor(() => {
      expect(fetch.mock.calls.some(([url]) => url === "/api/mentions")).toBe(
        true,
      );
    });
    const whileReading = counts();
    answerMentions(Response.json({ mentions: [], olderBefore: false }));

    // Then the count is read only once the page's read is done
    await waitFor(() => {
      expect(counts()).toBe(before + 1);
    });
    expect(whileReading).toBe(before);
  });
});
