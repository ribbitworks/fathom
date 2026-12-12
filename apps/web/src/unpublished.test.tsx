// SPDX-License-Identifier: Apache-2.0

// Tests for the user's private changes in the top bar, with the server's responses simulated.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fictionalUser,
  renderApp,
  serverAnswers,
  wholeText,
} from "./test-support.tsx";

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

const done =
  (total: number, left = 0, waiting?: number) =>
  () =>
    Response.json({
      total,
      left,
      ...(waiting === undefined ? {} : { waiting }),
    });

async function openHelp(answers: Parameters<typeof serverAnswers>[0]) {
  const fetch = serverAnswers({ "GET /api/session": editor, ...answers });
  renderApp("/help/drafts");
  await screen.findByRole("heading", { name: "Drafts", level: 1 });
  return fetch;
}

const privateButton = (total: number) =>
  screen.findByRole("button", { name: `Private (${String(total)})` });

// Opens the menu and chooses one of its items.
async function choose(total: number, item: string | RegExp) {
  await userEvent.click(await privateButton(total));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

const posted = (fetch: ReturnType<typeof serverAnswers>, url: string) =>
  fetch.mock.calls.some(
    ([called, init]) => called === url && init?.method === "POST",
  );

describe("private changes", () => {
  it("says what each change does, as a record's menu does", async () => {
    await openHelp({
      "GET /api/unpublished": () =>
        Response.json({
          changes: [
            { subject: "the list Equipment", action: "created" },
            { subject: "Fictional Person", action: "deleted" },
            { subject: "the new order for Sites" },
            { subject: "the new order for Levels", discarded: true },
            { subject: "Fictional Other", discarded: true },
          ].map((change, index) => ({
            ...change,
            key: `person p${String(index)}`,
            linked: [],
          })),
        }),
    });
    await userEvent.click(await privateButton(5));
    const menu = await screen.findByRole("menu");
    for (const line of [
      "Added the list Equipment",
      "Removed Fictional Person",
      "Reordered Sites",
      "Discarded the new order for Levels",
      "Discarded the draft of Fictional Other",
    ]) {
      expect(within(menu).getByText(wholeText(line))).toBeDefined();
    }
  });

  it("counts them, names them in a menu, and submits them all", async () => {
    const fetch = await openHelp({
      "GET /api/unpublished": changes(2),
      "POST /api/unpublished/publish": done(2),
    });
    await userEvent.click(await privateButton(2));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Private changes")).toBeDefined();
    expect(
      within(menu).getByText(
        "Nobody else sees these changes until they're submitted.",
      ),
    ).toBeDefined();
    expect(
      within(menu).getByText(wholeText("Changed Fictional Person 2")),
    ).toBeDefined();
    expect(within(menu).queryByText(/more$/)).toBeNull();
    await userEvent.click(
      within(menu).getByRole("menuitem", {
        name: "Submit 2 changes for approval…",
      }),
    );
    expect(await screen.findByText("Submitted 2 changes.")).toBeDefined();
    expect(posted(fetch, "/api/unpublished/publish")).toBe(true);
  });

  it.each([
    [2, 1, "Submitted 2 changes. 1 needs another role."],
    [1, 2, "Submitted 1 change. 2 need another role."],
    [0, 1, "Nothing was submitted. 1 change needs another role."],
    [0, 2, "Nothing was submitted. 2 changes need another role."],
  ])(
    "says it submitted %i changes and left %i for another role",
    async (total, left, words) => {
      await openHelp({
        "GET /api/unpublished": changes(total + left),
        "POST /api/unpublished/publish": done(total, left),
      });
      await choose(total + left, /^Submit .* for approval…$/);
      expect(await screen.findByText(words)).toBeDefined();
    },
  );

  it("keeps a change another's draft holds listed, saying why nothing was submitted", async () => {
    await openHelp({
      "GET /api/unpublished": changes(1),
      "POST /api/unpublished/publish": done(0, 0, 1),
    });
    await choose(1, /^Submit .* for approval…$/);
    expect(
      await screen.findByText(
        "Nothing was submitted. 1 change waits for another draft.",
      ),
    ).toBeDefined();
    expect(await privateButton(1)).toBeDefined();
  });

  // Changes, the first held by the Engineering Operations Manager's waiting draft.
  const held = (total: number) => () =>
    Response.json({
      changes: Array.from({ length: total }, (_, index) => ({
        subject: `Fictional Person ${String(index + 1)}`,
        action: "changed",
        key: `person p${String(index + 1)}`,
        linked: [],
        ...(index === 0 && {
          heldBy: {
            names: ["Engineering Operations Manager"],
            submittedAt: "2026-12-11T10:00:00Z",
          },
        }),
      })),
    });

  it("counts only the changes Submit sends, naming under it whose draft the rest wait for", async () => {
    await openHelp({ "GET /api/unpublished": held(3) });
    await userEvent.click(await privateButton(3));
    const submit = await screen.findByRole("menuitem", {
      name: "Submit 2 changes for approval…",
    });
    expect(submit.getAttribute("aria-disabled")).toBeNull();
    const note = screen.getByText(
      "1 waits for Engineering Operations Manager's draft.",
    );
    expect(submit.getAttribute("aria-describedby")).toBe(note.id);
  });

  it("names whose draft the changes Submit left wait for, as Submit did", async () => {
    await openHelp({
      "GET /api/unpublished": held(3),
      "POST /api/unpublished/publish": done(2, 0, 1),
    });
    await choose(3, "Submit 2 changes for approval…");
    expect(
      await screen.findByText(
        "Submitted 2 changes. 1 waits for Engineering Operations Manager's draft.",
      ),
    ).toBeDefined();
  });

  it("turns Submit off, saying whose draft is waiting, where every change waits", async () => {
    const fetch = await openHelp({ "GET /api/unpublished": held(1) });
    await userEvent.click(await privateButton(1));
    const submit = await screen.findByRole("menuitem", {
      name: "Submit 1 change for approval…",
    });
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    const reason = screen.getByText(
      "Engineering Operations Manager's draft is waiting.",
    );
    expect(submit.getAttribute("aria-describedby")).toBe(reason.id);
    await userEvent.click(submit);
    expect(posted(fetch, "/api/unpublished/publish")).toBe(false);
  });

  it("names ten and counts the rest, and says one change", async () => {
    await openHelp({ "GET /api/unpublished": changes(12) });
    await userEvent.click(await privateButton(12));
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).getByText(wholeText("Changed Fictional Person 10")),
    ).toBeDefined();
    expect(
      within(menu).queryByText(wholeText("Changed Fictional Person 11")),
    ).toBeNull();
    expect(within(menu).getByText("and 2 more")).toBeDefined();
    vi.unstubAllGlobals();
    await openHelp({ "GET /api/unpublished": changes(1) });
    await userEvent.click(await privateButton(1));
    expect(
      await screen.findByRole("menuitem", {
        name: "Submit 1 change for approval…",
      }),
    ).toBeDefined();
  });

  it("shows them on the Drafts page's Private tab", async () => {
    serverAnswers({
      "GET /api/session": editor,
      "GET /api/unpublished": changes(2),
    });
    const app = renderApp("/help/drafts");

    await choose(2, "Show on Drafts");

    await waitFor(() => {
      expect(app.location.pathname).toBe("/drafts");
    });
    expect(app.location.search).toContain("tab=unpublished");
  });

  it("discards them all after asking, and can be cancelled", async () => {
    const fetch = await openHelp({
      "GET /api/unpublished": changes(2),
      "POST /api/unpublished/discard": done(2),
    });
    const chooseDiscard = async () => {
      await choose(2, "Discard 2 changes…");
      return screen.findByRole("dialog", { name: "Discard 2 changes?" });
    };
    await chooseDiscard();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    let dialog = await chooseDiscard();
    expect(
      within(dialog).getByText(
        "The private changes are discarded. This cannot be undone.",
      ),
    ).toBeDefined();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(posted(fetch, "/api/unpublished/discard")).toBe(false);
    dialog = await chooseDiscard();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Discard" }),
    );
    expect(await screen.findByText("Discarded 2 changes.")).toBeDefined();
    expect(posted(fetch, "/api/unpublished/discard")).toBe(true);
  });

  it("puts focus back on its menu's button once discarding is cancelled", async () => {
    await openHelp({ "GET /api/unpublished": changes(2) });
    await choose(2, "Discard 2 changes…");
    const dialog = await screen.findByRole("dialog", {
      name: "Discard 2 changes?",
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(async () => {
      expect(document.activeElement).toBe(await privateButton(2));
    });
  });

  it("leaves Private on while discarding, behind the question", async () => {
    await openHelp({
      "GET /api/unpublished": changes(2),
      "POST /api/unpublished/discard": () =>
        new Promise<Response>(() => undefined),
    });
    await choose(2, "Discard 2 changes…");
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Discard",
      }),
    );

    const button = await screen.findByRole("button", {
      name: "Private (2)",
      hidden: true,
    });
    expect(button.hasAttribute("disabled")).toBe(false);
  });

  it("keeps focus on Private once submitting leaves some changes", async () => {
    let read = 0;
    await openHelp({
      "GET /api/unpublished": () => changes(read++ === 0 ? 2 : 1)(),
      "POST /api/unpublished/publish": done(1, 1),
    });
    await choose(2, "Submit 2 changes for approval…");

    expect(await screen.findByText(/^Submitted 1 change\./u)).toBeDefined();
    await waitFor(async () => {
      expect(document.activeElement).toBe(await privateButton(1));
    });
  });

  it("says when submitting or discarding fails", async () => {
    const broken = () => Response.json({}, { status: 500 });
    await openHelp({
      "GET /api/unpublished": changes(2),
      "POST /api/unpublished/publish": broken,
      "POST /api/unpublished/discard": broken,
    });
    await choose(2, "Submit 2 changes for approval…");
    expect(
      await screen.findByText("Fathom could not submit the changes."),
    ).toBeDefined();
    await choose(2, "Discard 2 changes…");
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Discard 2 changes?" }),
      ).getByRole("button", { name: "Discard" }),
    );
    expect(
      await screen.findByText("Fathom could not discard the changes."),
    ).toBeDefined();
  });

  it("shows nothing without changes", async () => {
    const fetch = await openHelp({ "GET /api/unpublished": changes(0) });
    await waitFor(() => {
      expect(fetch.mock.calls.some(([url]) => url === "/api/unpublished")).toBe(
        true,
      );
    });
    expect(screen.queryByRole("button", { name: /^Private/ })).toBeNull();
  });

  it("reads none for those who may not make drafts", async () => {
    const viewer = serverAnswers({
      "GET /api/session": () => Response.json(fictionalUser),
    });
    renderApp("/help/drafts");
    await screen.findAllByRole("heading", { name: "Drafts", level: 1 });
    expect(screen.queryByRole("button", { name: /^Private/ })).toBeNull();
    expect(viewer.mock.calls.some(([url]) => url === "/api/unpublished")).toBe(
      false,
    );
  });
});
