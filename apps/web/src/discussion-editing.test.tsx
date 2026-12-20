// SPDX-License-Identifier: Apache-2.0

// Tests for the reader's own messages, edited and deleted from their ⋯ with Undo, and for the
// messages newest first, as the account chooses, with Add message above them.

import { defaultAccountSettings, type Message } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { bodyOf, undoWithKeys, timesAsked } from "./test-support.tsx";
import {
  answered,
  discussionAnswers,
  message,
  openSashas,
  page,
  sashasDiscussion,
  typeMessage,
} from "./test-discussions.tsx";
import { setUpEachTest } from "./test-person-panel.tsx";
import { refusal } from "./test-refusal.ts";

setUpEachTest();

const mine = message(2, { own: true, body: "Fictional words" });
const minePath = `/api/messages/${mine.id}`;
const saved = "40000000-0000-4000-8000-000000000001";
const undone = "40000000-0000-4000-8000-000000000002";

const messagesShown = () =>
  within(screen.getByRole("list", { name: "Messages" }))
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);

const menuOf = (item: number) =>
  within(
    within(screen.getByRole("list", { name: "Messages" }))
      .getAllByRole("listitem")
      .at(item) as HTMLElement,
  ).queryByRole("button", { name: /^Actions for message at / });

// Sasha's discussion, holding another's message and the reader's own, which the server keeps as
// edited, deleted, or back as it was once undone.
function answers(more: Parameters<typeof discussionAnswers>[0] = {}) {
  let held: Message = mine;
  const keeping =
    (next: (init?: RequestInit) => Message) => (init?: RequestInit) => {
      held = next(init);
      return Response.json({ changeSetId: saved });
    };
  return discussionAnswers({
    [`GET ${sashasDiscussion}`]: () => Response.json(page([message(1), held])),
    [`PATCH ${minePath}`]: keeping((init) => ({
      ...held,
      body: (JSON.parse(init?.body as string) as { body: string }).body,
      editedAt: "2026-12-02T10:00:00.000Z",
    })),
    [`DELETE ${minePath}`]: keeping(() => ({ ...held, body: null })),
    [`POST /api/undo/${saved}`]: () => {
      held = mine;
      return Response.json({ changeSetId: undone });
    },
    ...more,
  });
}

async function chooseFromMenu(item: string) {
  const menu = menuOf(1);
  if (menu === null) throw new Error("The reader's message has no ⋯");
  await userEvent.click(menu);
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

// Opens the reader's message in its editor, in the Markdown view.
async function editMine() {
  await chooseFromMenu("Edit message");
  const list = within(screen.getByRole("list", { name: "Messages" }));
  await userEvent.click(await list.findByRole("radio", { name: "Markdown" }));
  return list.getByRole("textbox", { name: "Markdown" });
}

describe("the reader's own message", () => {
  it("has a ⋯ named by its time, where another's message has none", async () => {
    answers();
    await openSashas();
    expect(menuOf(0)).toBeNull();
    expect(menuOf(1)?.getAttribute("aria-label")).toMatch(/2026/u);
  });

  it("is edited in place, saved with Save, marked edited, and focus goes back to its ⋯", async () => {
    const fetch = answers();
    await openSashas();
    const editor = await editMine();
    await userEvent.clear(editor);
    await userEvent.type(editor, "Fictional new words");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(messagesShown()[1]).toMatch(/, editedFictional new words$/u);
    });
    expect(bodyOf(fetch, "PATCH", minePath)).toEqual([
      { body: "Fictional new words" },
    ]);
    await waitFor(() => {
      expect(document.activeElement).toBe(menuOf(1));
    });
  });

  it("is saved unchanged without asking the server", async () => {
    const fetch = answers();
    await openSashas();
    await editMine();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    });
    expect(bodyOf(fetch, "PATCH", minePath)).toEqual([]);
  });

  it("refuses a link its Markdown holds that cleaning would drop, sending nothing", async () => {
    const fetch = answers();
    await openSashas();
    const editor = await editMine();
    await userEvent.clear(editor);
    await userEvent.paste("[Help](javascript:alert(1))");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText(
        "A message's links must be web addresses, starting with http or https, or Help pages, such as lists.md.",
      ),
    ).toBeDefined();
    expect(bodyOf(fetch, "PATCH", minePath)).toEqual([]);
  });

  it("puts focus back in its Markdown once the server refuses it there", async () => {
    answers({ [`PATCH ${minePath}`]: () => refusal(409, "Fictional refusal") });
    await openSashas();
    await editMine();
    await userEvent.click(screen.getByText("Markdown"));
    const markdown = screen.getByRole("textbox", { name: "Markdown" });
    await userEvent.type(markdown, " more");

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByText("Fictional refusal");
    await waitFor(() => {
      expect(document.activeElement).toBe(markdown);
    });
  });

  it("refuses an empty edit, keeping the editor open", async () => {
    const fetch = answers();
    await openSashas();
    await userEvent.clear(await editMine());
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Message needed",
    );
    expect(bodyOf(fetch, "PATCH", minePath)).toEqual([]);
  });

  it("asks before Cancel drops an edit", async () => {
    answers();
    await openSashas();
    await userEvent.type(await editMine(), " more");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const asked = await screen.findByRole("dialog");
    await userEvent.click(
      within(asked).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(messagesShown()[1]).toMatch(/Fictional words$/u);
    });
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("keeps the editor open with the server's refusal under it, and the words typed", async () => {
    answers({ [`PATCH ${minePath}`]: () => refusal(409, "Fictional refusal") });
    await openSashas();
    const editor = await editMine();
    await userEvent.type(editor, " more");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Fictional refusal",
    );
    expect(
      screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Markdown" })
        .value,
    ).toBe("Fictional words more");
    expect(screen.getByRole("button", { name: "Save" })).toBeDefined();
  });

  it("takes Message needed away once words are typed again", async () => {
    answers();
    await openSashas();
    const editor = await editMine();
    await userEvent.clear(editor);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("alert");
    await userEvent.type(editor, "Fictional");
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("asks before closing the discussion drops an edit", async () => {
    answers();
    await openSashas();
    await userEvent.type(await editMine(), " more");
    await userEvent.click(
      screen.getByRole("button", { name: "Close Discussion" }),
    );
    expect(
      await screen.findByRole("dialog", {
        name: "Discard changes to the message?",
      }),
    ).toBeDefined();
  });

  it("is deleted once asked, shown as Message deleted, with Undo in the notification", async () => {
    const fetch = answers();
    await openSashas();
    await chooseFromMenu("Delete message…");
    const asked = await screen.findByRole("dialog", {
      name: "Delete the message?",
    });
    await userEvent.click(
      within(asked).getByRole("button", { name: "Delete" }),
    );
    await waitFor(() => {
      expect(messagesShown()[1]).toMatch(/Message deleted$/u);
    });
    expect(menuOf(1)).toBeNull();
    expect(timesAsked(fetch, minePath, "DELETE")).toBe(1);
    expect(await screen.findByText("Deleted the message.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(messagesShown()[1]).toMatch(/Fictional words$/u);
    });
  });

  it("stays when the deletion is cancelled", async () => {
    const fetch = answers();
    await openSashas();
    await chooseFromMenu("Delete message…");
    const asked = await screen.findByRole("dialog", {
      name: "Delete the message?",
    });
    await userEvent.click(
      within(asked).getByRole("button", { name: "Cancel" }),
    );
    expect(messagesShown()[1]).toMatch(/Fictional words$/u);
    expect(fetch.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(
      false,
    );
  });

  it("goes back to its words with Cmd+Z once edited", async () => {
    const fetch = answers();
    await openSashas();
    await userEvent.type(await editMine(), " more");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await undoWithKeys(fetch);
    await waitFor(() => {
      expect(messagesShown()[1]).toMatch(/[^,]Fictional words$/u);
    });
    expect(messagesShown()[1]).not.toContain("edited");
  });
});

// The server's answer to an edit, held until the test gives it.
function heldAnswer() {
  let answer: (response: Response) => void = () => undefined;
  return {
    held: () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
    give: (response: Response) => {
      answer(response);
    },
  };
}

// Saves an edit of the reader's own message, then closes the discussion before the server answers,
// discarding the edit.
async function savedThenClosed() {
  await openSashas();
  await userEvent.type(await editMine(), " more");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Close Discussion" }),
  );
  await userEvent.click(
    within(
      await screen.findByRole("dialog", {
        name: "Discard changes to the message?",
      }),
    ).getByRole("button", { name: "Discard" }),
  );
}

describe("an edit the server answers late", () => {
  it("says the server refused it once its editor has closed", async () => {
    const answer = heldAnswer();
    answers({ [`PATCH ${minePath}`]: answer.held });
    await savedThenClosed();
    answer.give(refusal(409, "Fictional refusal"));
    expect(await screen.findByText(/Fictional refusal/u)).toBeDefined();
  });

  it("leaves another message's editor open once the first edit is saved", async () => {
    const answer = heldAnswer();
    const other = message(3, { own: true, body: "Fictional other words" });
    const fetch = answers({
      [`GET ${sashasDiscussion}`]: answered(page([message(1), mine, other])),
      [`PATCH ${minePath}`]: answer.held,
    });
    await savedThenClosed();
    await userEvent.click(
      screen.getByRole("button", { name: "Open Discussion" }),
    );
    await screen.findByRole("list", { name: "Messages" });
    const otherMenu = menuOf(2);
    if (otherMenu === null) throw new Error("The other message has no ⋯");
    await userEvent.click(otherMenu);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit message" }),
    );
    await screen.findByRole("button", { name: "Save" });
    const readsBefore = timesAsked(fetch, sashasDiscussion);
    answer.give(Response.json({ changeSetId: saved }));
    await waitFor(() => {
      expect(timesAsked(fetch, sashasDiscussion)).toBeGreaterThan(readsBefore);
    });
    expect(screen.getByRole("button", { name: "Save" })).toBeDefined();
  });

  it("asks before another message's edit drops this one", async () => {
    const other = message(3, { own: true, body: "Fictional other words" });
    answers({
      [`GET ${sashasDiscussion}`]: answered(page([message(1), mine, other])),
    });
    await openSashas();
    await userEvent.type(await editMine(), " more");
    const otherMenu = menuOf(2);
    if (otherMenu === null) throw new Error("The other message has no ⋯");
    await userEvent.click(otherMenu);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit message" }),
    );
    expect(
      await screen.findByRole("dialog", {
        name: "Discard changes to the message?",
      }),
    ).toBeDefined();
  });
});

describe("an edit beside a message being written", () => {
  it("asks once before closing the discussion drops both", async () => {
    answers();
    await openSashas();
    await typeMessage("Fictional new message");
    await userEvent.type(await editMine(), " more");
    await userEvent.click(
      screen.getByRole("button", { name: "Close Discussion" }),
    );
    expect(
      await screen.findByRole("dialog", {
        name: "Discard changes to the messages?",
      }),
    ).toBeDefined();
  });

  it("puts focus back in the message being written once a message is deleted", async () => {
    answers();
    await openSashas();
    await userEvent.click(screen.getByRole("button", { name: "Add message" }));
    const writer = await screen.findByRole("textbox", { name: "Message" });
    await chooseFromMenu("Delete message…");
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Delete the message?" }),
      ).getByRole("button", { name: "Delete" }),
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(writer);
    });
  });
});

describe("messages newest first", () => {
  const newestFirst = {
    "GET /api/account-settings": answered({
      ...defaultAccountSettings,
      newestFirst: true,
    }),
  };

  it("opens scrolled to the top", async () => {
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    const scrolledTo: number[] = [];
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(500);
    vi.spyOn(Element.prototype, "scrollTop", "set").mockImplementation(
      (top: number) => {
        scrolledTo.push(top);
      },
    );
    answers(newestFirst);
    await openSashas();
    await waitFor(() => {
      expect(messagesShown()[0]).toMatch(/Fictional words$/u);
    });
    expect(scrolledTo.at(-1)).toBe(0);
  });

  it("lists the newest first, with Add message above them", async () => {
    answers(newestFirst);
    await openSashas();
    await waitFor(() => {
      expect(messagesShown()[0]).toMatch(/Fictional words$/u);
    });
    expect(messagesShown()[1]).toMatch(/Fictional message 1$/u);
    const add = screen.getByRole("button", { name: "Add message" });
    expect(
      add.compareDocumentPosition(
        screen.getByRole("list", { name: "Messages" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("puts Show earlier messages after the messages", async () => {
    answers({
      ...newestFirst,
      [`GET ${sashasDiscussion}`]: answered(page([message(1), mine], true)),
    });
    await openSashas();
    const earlier = await screen.findByRole("button", {
      name: "Show earlier messages",
    });
    await waitFor(() => {
      expect(
        screen
          .getByRole("list", { name: "Messages" })
          .compareDocumentPosition(earlier) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  it("posts a message written above them, showing it first", async () => {
    const fetch = answers({
      ...newestFirst,
      [`POST ${sashasDiscussion}/messages`]: () =>
        Response.json(page([message(1), mine, message(3)]), { status: 201 }),
    });
    await openSashas();
    await typeMessage("Fictional words");
    await userEvent.click(screen.getByRole("button", { name: "Post" }));
    expect(bodyOf(fetch, "POST", `${sashasDiscussion}/messages`)).toEqual([
      { body: "Fictional words" },
    ]);
    await waitFor(() => {
      expect(messagesShown()[0]).toMatch(/Fictional message 3$/u);
    });
  });
});
