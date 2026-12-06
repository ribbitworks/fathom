// SPDX-License-Identifier: Apache-2.0

// Tests for a discussion's panel: its messages, oldest first and read a page at a time, marking it
// read, and writing and posting a message.

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { bodyOf } from "./test-support.tsx";
import {
  answered,
  discussionAnswers,
  discussionPanel,
  message,
  openButton,
  openSashas,
  page,
  personCounts,
  refused,
  sashasDiscussion,
  showSasha,
  typeMessage,
} from "./test-discussions.tsx";
import { setUpEachTest } from "./test-person-panel.tsx";

setUpEachTest();

const messagesShown = () =>
  within(screen.getByRole("list", { name: "Messages" }))
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);

const button = (name: string) => screen.getByRole("button", { name });

const timesAsked = (fetch: ReturnType<typeof discussionAnswers>, url: string) =>
  fetch.mock.calls.filter(([called]) => called === url).length;

describe("a discussion's messages", () => {
  it("shows each oldest first, with its author and time, marked edited, or deleted in place", async () => {
    discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(
        page([
          message(1, { authorName: "Fictional Lead" }),
          message(2, { editedAt: "2026-12-02T10:00:00.000Z" }),
          message(3, { body: null, editedAt: "2026-12-02T10:00:00.000Z" }),
        ]),
      ),
    });
    await openSashas();
    const shown = messagesShown();
    expect(shown[0]).toMatch(/^Fictional Lead.*2026.*Fictional message 1$/u);
    expect(shown[1]).toMatch(/, editedFictional message 2$/u);
    expect(shown[2]).toMatch(/2026.*Message deleted$/u);
    expect(shown[2]).not.toContain("edited");
  });

  it("says when there are none yet", async () => {
    discussionAnswers({ [`GET ${sashasDiscussion}`]: answered(page([])) });
    await showSasha();
    await userEvent.click(openButton());
    expect(
      await within(await discussionPanel()).findByText("No messages yet."),
    ).toBeDefined();
  });

  it("says when it couldn't be read, and reads it again on Try again", async () => {
    const fetch = discussionAnswers({
      [`GET ${sashasDiscussion}`]: refused("Fictional failure", 500),
    });
    await showSasha();
    await userEvent.click(openButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Fathom could not load the discussion.",
    );
    await userEvent.click(
      within(alert).getByRole("button", { name: "Try again" }),
    );
    await waitFor(() => {
      expect(timesAsked(fetch, sashasDiscussion)).toBe(2);
    });
  });

  it("reads the messages before those shown on Show earlier messages, putting them first", async () => {
    const fetch = discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(page([message(5)], true)),
      [`GET ${sashasDiscussion}?before=${message(5).id}`]: answered(
        page([message(4)]),
      ),
    });
    await openSashas();
    await userEvent.click(button("Show earlier messages"));
    await waitFor(() => {
      expect(messagesShown()).toEqual([
        expect.stringContaining("Fictional message 4"),
        expect.stringContaining("Fictional message 5"),
      ]);
    });
    expect(
      screen.queryByRole("button", { name: "Show earlier messages" }),
    ).toBeNull();
    expect(
      timesAsked(fetch, `${sashasDiscussion}?before=${message(5).id}`),
    ).toBe(1);
  });

  it("says when earlier messages couldn't be read", async () => {
    discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(page([message(5)], true)),
      [`GET ${sashasDiscussion}?before=${message(5).id}`]: refused(
        "Fictional failure",
        500,
      ),
    });
    await openSashas();
    await userEvent.click(button("Show earlier messages"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Fathom could not load earlier messages. Try again in a moment.",
    );
    expect(messagesShown()).toHaveLength(1);
  });
});

describe("marking a discussion read", () => {
  it("marks it read up to the newest message shown, then reads the counts again", async () => {
    const fetch = discussionAnswers();
    await openSashas();
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", `${sashasDiscussion}/read`)).toEqual([
        { messageId: message(2).id },
      ]);
    });
    await waitFor(() => {
      expect(timesAsked(fetch, personCounts)).toBe(2);
    });
  });

  it("marks it read up to the reader's own newest message, when an earlier one is new", async () => {
    const fetch = discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(
        page([message(1, { isNew: true }), message(2, { own: true })]),
      ),
    });
    await openSashas();
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", `${sashasDiscussion}/read`)).toEqual([
        { messageId: message(2).id },
      ]);
    });
  });

  it("leaves one with nothing new as it is", async () => {
    const fetch = discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(page([message(1)])),
    });
    await openSashas();
    expect(bodyOf(fetch, "PUT", `${sashasDiscussion}/read`)).toEqual([]);
  });

  it("says nothing when it can't be marked read", async () => {
    const fetch = discussionAnswers({
      [`PUT ${sashasDiscussion}/read`]: refused("Fictional failure", 500),
    });
    await openSashas();
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", `${sashasDiscussion}/read`)).toHaveLength(1);
    });
    // Opening the editor after it gives the refusal time to be answered.
    await userEvent.click(button("Add message"));
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: "Message" }),
      );
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(timesAsked(fetch, personCounts)).toBe(1);
  });
});

describe("writing a message", () => {
  const posted = page([message(1), message(2), message(3, { own: true })]);

  it("opens the editor on Add message, with focus in it", async () => {
    discussionAnswers();
    await openSashas();
    await userEvent.click(button("Add message"));
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: "Message" }),
      );
    });
  });

  it("refuses an empty message under the editor, posting nothing", async () => {
    const fetch = discussionAnswers();
    await openSashas();
    await userEvent.click(button("Add message"));
    await userEvent.click(button("Post"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Message needed",
    );
    expect(bodyOf(fetch, "POST", `${sashasDiscussion}/messages`)).toEqual([]);
  });

  it.each(["Editor", "Markdown"])(
    "outlines an empty message refused in the %s view, until words are typed",
    async (view) => {
      discussionAnswers();
      await openSashas();
      await userEvent.click(button("Add message"));
      await userEvent.click(await screen.findByRole("radio", { name: view }));
      const words = () =>
        screen.getByRole("textbox", {
          name: view === "Editor" ? "Message" : "Markdown",
        });
      await userEvent.click(button("Post"));
      await screen.findByRole("alert");
      await waitFor(() => {
        expect(document.activeElement).toBe(words());
      });
      expect(words().getAttribute("aria-invalid")).toBe("true");
      await userEvent.keyboard("Fictional words");
      await waitFor(() => {
        expect(screen.queryByRole("alert")).toBeNull();
      });
      expect(words().getAttribute("aria-invalid")).not.toBe("true");
    },
  );

  it("posts it, closing the editor, showing it last, with focus on Add message", async () => {
    const fetch = discussionAnswers({
      [`POST ${sashasDiscussion}/messages`]: () =>
        Response.json(posted, { status: 201 }),
    });
    await openSashas();
    await typeMessage("Fictional words");
    await userEvent.click(button("Post"));
    expect(bodyOf(fetch, "POST", `${sashasDiscussion}/messages`)).toEqual([
      { body: "Fictional words" },
    ]);
    await waitFor(() => {
      expect(messagesShown().at(-1)).toContain("Fictional message 3");
    });
    expect(screen.queryByRole("button", { name: "Post" })).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(button("Add message"));
    });
    await waitFor(() => {
      expect(timesAsked(fetch, personCounts)).toBeGreaterThan(2);
    });
  });

  it("posts once on Cmd or Ctrl+Enter, however often it is pressed while posting", async () => {
    let answer: (response: Response) => void = () => undefined;
    const fetch = discussionAnswers({
      [`POST ${sashasDiscussion}/messages`]: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    await openSashas();
    await typeMessage("Fictional words");
    const words = screen.getByRole("textbox", { name: "Markdown" });
    const sent = () => bodyOf(fetch, "POST", `${sashasDiscussion}/messages`);
    fireEvent.keyDown(words, { key: "Enter", ctrlKey: true });
    await waitFor(() => {
      expect(sent()).toHaveLength(1);
    });
    fireEvent.keyDown(words, { key: "Enter", metaKey: true });
    await userEvent.click(button("Post"));
    expect(sent()).toHaveLength(1);
    answer(Response.json(posted, { status: 201 }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Post" })).toBeNull();
    });
  });

  it("keeps the panel open, and Cancel turned off, until a message is posted", async () => {
    let answer: (response: Response) => void = () => undefined;
    discussionAnswers({
      [`POST ${sashasDiscussion}/messages`]: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    await openSashas();
    await typeMessage("Fictional words");
    await userEvent.click(button("Post"));
    await waitFor(() => {
      expect(button("Cancel")).toHaveProperty("disabled", true);
    });
    await userEvent.click(button("Close Discussion"));
    answer(Response.json(posted, { status: 201 }));
    await waitFor(() => {
      expect(document.activeElement).toBe(button("Add message"));
    });
    expect(screen.getByRole("region", { name: "Discussion" })).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("names the server's refusal under the editor, keeping the message", async () => {
    discussionAnswers({
      [`POST ${sashasDiscussion}/messages`]: refused("Too many messages today"),
    });
    await openSashas();
    await typeMessage("Fictional words");
    await userEvent.click(button("Post"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Too many messages today",
    );
    expect(screen.getByRole("textbox", { name: "Markdown" })).toHaveProperty(
      "value",
      "Fictional words",
    );
  });

  it("closes an empty editor on Esc, with focus on Add message, and then Esc closes the panel", async () => {
    discussionAnswers();
    await openSashas();
    await userEvent.click(button("Add message"));
    await userEvent.click(
      await screen.findByRole("radio", { name: "Markdown" }),
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Markdown" }),
      "{Escape}",
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(button("Add message"));
    });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Discussion" })).toBeNull();
    });
  });

  it("does nothing on Esc with words typed", async () => {
    discussionAnswers();
    await openSashas();
    await typeMessage("Fictional words{Escape}");
    // Words typed after Esc reach the editor, so no question took focus from it.
    await userEvent.keyboard("!");
    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Markdown" })).toHaveProperty(
        "value",
        "Fictional words!",
      );
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks before Cancel gives up the words, keeping them on Keep writing", async () => {
    discussionAnswers();
    await openSashas();
    await typeMessage("Fictional words");
    await userEvent.click(button("Cancel"));
    const question = await screen.findByRole("dialog", {
      name: "Discard the message?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Keep writing" }),
    );
    expect(screen.getByRole("textbox", { name: "Markdown" })).toBeDefined();
    await userEvent.click(button("Cancel"));
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Discard the message?" }),
      ).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(button("Add message"));
    });
  });

  it("closes an empty editor on Cancel without asking", async () => {
    discussionAnswers();
    await openSashas();
    await userEvent.click(button("Add message"));
    await userEvent.click(button("Cancel"));
    await waitFor(() => {
      expect(document.activeElement).toBe(button("Add message"));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks before the panel's close gives up the words", async () => {
    discussionAnswers();
    await openSashas();
    await typeMessage("Fictional words");
    await userEvent.click(button("Close Discussion"));
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Discard the message?" }),
      ).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Discussion" })).toBeNull();
    });
  });
});
