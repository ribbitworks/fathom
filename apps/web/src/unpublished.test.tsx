// SPDX-License-Identifier: Apache-2.0

// Tests for the top bar's Private link to the user's private changes, and for submitting and
// discarding them from the Drafts page, with the server's responses simulated.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fictionalUser, renderApp, serverAnswers } from "./test-support.tsx";
import { ownChangeTo, submitAllOnDrafts } from "./test-drafts-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const editor = () =>
  Response.json({
    ...fictionalUser,
    permissions: ["people:view", "people:edit"],
  });

const changes = (total: number) => () =>
  Response.json({
    changes: Array.from({ length: total }, (_, index) => ({
      subject: `Fictional Person ${String(index + 1)}`,
      action: "changed",
      key: `person p${String(index + 1)}`,
      linked: [],
    })),
  });

const people = (total: number) =>
  Array.from({ length: total }, (_, index) =>
    ownChangeTo(
      `p${String(index + 1)}`,
      `Fictional Person ${String(index + 1)}`,
    ),
  );

async function openHelp(answers: Parameters<typeof serverAnswers>[0]) {
  const fetch = serverAnswers({ "GET /api/session": editor, ...answers });
  const app = renderApp("/help/drafts");
  await screen.findByRole("heading", { name: "Drafts", level: 1 });
  return { fetch, app };
}

const privateLink = (total: number) =>
  screen.findByRole("link", { name: `Private (${String(total)})` });

describe("the top bar's Private", () => {
  it("counts the changes, one or many", async () => {
    await openHelp({ "GET /api/unpublished": changes(1) });
    expect(await privateLink(1)).toBeDefined();
    vi.unstubAllGlobals();
    await openHelp({ "GET /api/unpublished": changes(12) });
    expect(await privateLink(12)).toBeDefined();
  });

  it("opens the Drafts page's Private tab, the address naming the tab alone, keeping focus", async () => {
    const { app } = await openHelp({ "GET /api/unpublished": changes(2) });
    const link = await privateLink(2);
    expect(link.getAttribute("href")).toBe("/drafts?tab=unpublished");

    await userEvent.click(link);

    await waitFor(() => {
      expect(app.location.pathname).toBe("/drafts");
    });
    expect(app.location.search).toBe("?tab=unpublished");
    expect(document.activeElement).toBe(await privateLink(2));
  });

  it("shows nothing without changes", async () => {
    const { fetch } = await openHelp({ "GET /api/unpublished": changes(0) });
    await waitFor(() => {
      expect(fetch.mock.calls.some(([url]) => url === "/api/unpublished")).toBe(
        true,
      );
    });
    expect(screen.queryByRole("link", { name: /^Private/ })).toBeNull();
  });

  it("reads none for those who may not make drafts", async () => {
    const viewer = serverAnswers({
      "GET /api/session": () => Response.json(fictionalUser),
    });
    renderApp("/help/drafts");
    await screen.findAllByRole("heading", { name: "Drafts", level: 1 });
    expect(screen.queryByRole("link", { name: /^Private/ })).toBeNull();
    expect(viewer.mock.calls.some(([url]) => url === "/api/unpublished")).toBe(
      false,
    );
  });
});

describe("submitting and discarding private changes", () => {
  it("keeps a change another's draft holds counted, saying why nothing was submitted", async () => {
    await submitAllOnDrafts(people(1), {
      "GET /api/session": editor,
      "GET /api/unpublished": changes(1),
      "POST /api/unpublished/publish": () =>
        Response.json({ total: 0, left: 0, waiting: 1 }),
    });
    expect(
      await screen.findByText(
        "Nothing was submitted. 1 change waits for another draft.",
      ),
    ).toBeDefined();
    expect(await privateLink(1)).toBeDefined();
  });

  it("says when submitting or discarding fails", async () => {
    const broken = () => Response.json({}, { status: 500 });
    await submitAllOnDrafts(people(2), {
      "GET /api/session": editor,
      "GET /api/unpublished": changes(2),
      "POST /api/unpublished/publish": broken,
      "POST /api/unpublished/discard": broken,
    });
    expect(
      await screen.findByText(
        "Fathom could not submit the changes. Try again in a moment.",
      ),
    ).toBeDefined();
    await userEvent.click(
      await screen.findByRole("button", { name: "Discard 2 changes…" }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Discard 2 changes?" }),
      ).getByRole("button", { name: "Discard" }),
    );
    expect(
      await screen.findByText(
        "Fathom could not discard the changes. Try again in a moment.",
      ),
    ).toBeDefined();
  });
});
