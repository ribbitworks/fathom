// SPDX-License-Identifier: Apache-2.0

// Tests for a discussion's panel: its messages, oldest first and read a page at a time, their
// mentions by current name, marking it read, and writing and posting a message, mentioning with @.

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { mentionMarkdown } from "@fathom/shared";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { bodyOf, renderApp } from "./test-support.tsx";
import {
  answered,
  discussionAnswers,
  discussionPanel,
  message,
  openButton,
  openSashas,
  page,
  personCounts,
  sashaId,
  sashasDiscussion,
  showSasha,
  timesAsked,
  typeMessage,
} from "./test-discussions.tsx";
import { setUpEachTest } from "./test-person-panel.tsx";
import { refusal } from "./test-refusal.ts";

setUpEachTest();

const messagesShown = () =>
  within(screen.getByRole("list", { name: "Messages" }))
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);

const button = (name: string) => screen.getByRole("button", { name });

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

  it("shows a mention by the account's current name", async () => {
    discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(
        page([
          message(1, { body: `${mentionMarkdown("reader", "Old Name")} hi` }),
        ]),
      ),
      "POST /api/accounts/named": () =>
        Response.json({
          accounts: [
            { id: "reader", name: "Fictional Feature Lead", reads: true },
          ],
        }),
    });
    await openSashas();
    expect(await screen.findByText("@Fictional Feature Lead")).toBeDefined();
    expect(screen.queryByText(/Old Name/u)).toBeNull();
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
      [`GET ${sashasDiscussion}`]: () => refusal(500, "Fictional failure"),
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

  // Sasha's details with her discussion open at a message, as a link to it opens them, noting
  // which message the list moves to.
  async function openAt(messageId: string) {
    const movedTo: string[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      movedTo.push(this.id);
    });
    renderApp(`/people?open=E2&discussion=person.${sashaId}&at=${messageId}`);
    await screen.findByRole("list", { name: "Messages" });
    return movedTo;
  }

  it("reads earlier messages until the one a link names is shown, and moves to it", async () => {
    const fetch = discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(page([message(5)], true)),
      [`GET ${sashasDiscussion}?before=${message(5).id}`]: answered(
        page([message(4)]),
      ),
    });
    const movedTo = await openAt(message(4).id);
    await waitFor(() => {
      expect(movedTo).toEqual([`message-${message(4).id}`]);
    });
    expect(
      timesAsked(fetch, `${sashasDiscussion}?before=${message(5).id}`),
    ).toBe(1);
  });

  it("stays at the newest message when the one a link names is no longer there", async () => {
    const fetch = discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(page([message(5)])),
    });
    const movedTo = await openAt(message(4).id);
    await screen.findByText("Fictional message 5");
    expect(movedTo).toEqual([]);
    expect(timesAsked(fetch, sashasDiscussion)).toBe(1);
  });

  it("says when earlier messages couldn't be read", async () => {
    discussionAnswers({
      [`GET ${sashasDiscussion}`]: answered(page([message(5)], true)),
      [`GET ${sashasDiscussion}?before=${message(5).id}`]: () =>
        refusal(500, "Fictional failure"),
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
  it("marks it read up to the newest message shown, then reads the counts and mentions again", async () => {
    let markedRead = () => {};
    const marking = new Promise<void>((resolve) => {
      markedRead = resolve;
    });
    const fetch = discussionAnswers({
      [`PUT ${sashasDiscussion}/read`]: async () => {
        await marking;
        return new Response(null, { status: 204 });
      },
    });
    await openSashas();
    const mentionCounts = timesAsked(fetch, "/api/mentions/count");
    markedRead();
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", `${sashasDiscussion}/read`)).toEqual([
        { messageId: message(2).id },
      ]);
    });
    await waitFor(() => {
      expect(timesAsked(fetch, personCounts)).toBe(2);
    });
    await waitFor(() => {
      expect(timesAsked(fetch, "/api/mentions/count")).toBeGreaterThan(
        mentionCounts,
      );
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
      [`PUT ${sashasDiscussion}/read`]: () => refusal(500, "Fictional failure"),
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

  it("reads the discussion's readers as it opens, and lists them on @ asking nothing more", async () => {
    const mentionable = `${sashasDiscussion}/mentionable`;
    const fetch = discussionAnswers({
      [`GET ${mentionable}`]: answered({
        accounts: [
          { id: "reader", name: "Fictional Feature Lead", role: "Planner" },
        ],
      }),
    });
    await openSashas();
    await waitFor(() => {
      expect(timesAsked(fetch, mentionable)).toBe(1);
    });
    await userEvent.click(button("Add message"));
    await userEvent.keyboard("@");
    expect(
      (await screen.findByRole("listbox", { name: "Accounts" })).textContent,
    ).toBe("Fictional Feature LeadPlanner");
    expect(timesAsked(fetch, mentionable)).toBe(1);
  });

  it("reads the readers once, ahead of the panel, never again beside its messages", async () => {
    const mentionable = `${sashasDiscussion}/mentionable`;
    let answer = () => {};
    const messagesCome = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const fetch = discussionAnswers({
      [`GET ${sashasDiscussion}`]: async () => {
        await messagesCome;
        return Response.json(page([message(1)]));
      },
    });
    await showSasha();
    await userEvent.click(openButton());
    await discussionPanel();
    // Read ahead as the pointer came to the Discussion row, and not again by the panel, before the
    // messages or after them, while that read is fresh
    await waitFor(() => {
      expect(timesAsked(fetch, mentionable)).toBe(1);
    });
    answer();
    await screen.findByText("Fictional message 1");
    expect(timesAsked(fetch, mentionable)).toBe(1);
  });

  it("reads the readers again as the discussion reopens", async () => {
    const mentionable = `${sashasDiscussion}/mentionable`;
    const fetch = discussionAnswers();
    await openSashas();
    await waitFor(() => {
      expect(timesAsked(fetch, mentionable)).toBe(1);
    });
    await userEvent.click(button("Close Discussion"));
    await userEvent.click(openButton());
    await waitFor(() => {
      expect(timesAsked(fetch, mentionable)).toBe(2);
    });
  });

  const edgeName = "Resize heights of messages and editor";
  const edge = () => screen.getByRole("separator", { name: edgeName });
  const edgeAt = () => edge().getAttribute("aria-valuenow");

  // The panel drawn 500 pixels tall, as a browser draws it: the messages and the editor each with
  // their share of the room their padding and borders leave, the editor never shorter than the
  // floor given.
  function layOut(floor = { editor: 0 }) {
    const tall = 500;
    const framing = {
      body: { paddingBottom: "16px", borderTopWidth: "1px" },
      foot: {
        paddingTop: "12px",
        paddingBottom: "12px",
        borderTopWidth: "1px",
      },
    };
    const [bodyFraming, footFraming] = [17, 25];
    const room = tall - bodyFraming - footFraming;
    onTestFinished(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      localStorage.clear();
    });
    // The messages' size, told as the browser first draws them and when told to.
    const watching: ((entries: never[]) => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        private readonly told: (entries: never[]) => void;
        constructor(told: (entries: never[]) => void) {
          this.told = told;
        }
        observe(target: Element) {
          if (!target.id.endsWith("-body")) return;
          watching.push(this.told);
          queueMicrotask(() => {
            this.told([]);
          });
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const partOf = (element: Element) =>
      /-(?<part>body|foot)$/u.exec(element.id)?.groups?.part as
        keyof typeof framing | undefined;
    const drawn = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      const style = drawn(element);
      const part = partOf(element);
      if (part === undefined) return style;
      const framed = new Map(
        Object.entries(part === "body" ? framing.body : framing.foot),
      );
      return new Proxy(style, {
        get: (target, name: string): unknown => {
          const value: unknown = framed.get(name) ?? Reflect.get(target, name);
          return typeof value === "function"
            ? (value as () => unknown).bind(target)
            : value;
        },
      });
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const part = partOf(this);
        const body = document.getElementById(
          this.id.replace(/-foot$/u, "-body"),
        );
        if (part === undefined || body === null)
          return { top: 0, bottom: tall, height: tall } as DOMRect;
        const share = Number(body.style.getPropertyValue("--share"));
        const editor = Math.max(
          floor.editor,
          footFraming + (room * (100 - share)) / 100,
        );
        return (
          part === "body"
            ? { top: 0, height: tall - editor, bottom: tall - editor }
            : { top: tall - editor, height: editor, bottom: tall }
        ) as DOMRect;
      },
    );
    return {
      resized: () => {
        act(() => {
          for (const told of watching) told([]);
        });
      },
    };
  }

  it("shares the panel's height with the messages by an edge, kept for the next message", async () => {
    // Given Sasha's discussion
    layOut();
    discussionAnswers();
    await openSashas();
    // Then no edge shows until a message is written
    expect(screen.queryByRole("separator", { name: edgeName })).toBeNull();
    // When Add message is selected
    await userEvent.click(button("Add message"));
    // Then the messages have 40% of the height, the editor the rest
    expect(edgeAt()).toBe("40");
    const [messages, writer] = (edge().getAttribute("aria-controls") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id) as HTMLElement);
    expect(messages?.style.getPropertyValue("--share")).toBe("40");
    expect(writer?.style.getPropertyValue("--share")).toBe("60");
    // When the edge is moved down from the keyboard
    edge().focus();
    await userEvent.keyboard("{ArrowDown}");
    // Then the messages have 5% more
    expect(edgeAt()).toBe("45");
    // When it is dragged to where the messages end 60% of the way through the room the padding
    // leaves, then near the top
    edge().setPointerCapture = vi.fn();
    edge().hasPointerCapture = () => true;
    fireEvent.pointerDown(edge(), { pointerId: 1 });
    fireEvent.pointerMove(edge(), { clientY: 17 + 0.6 * 458 });
    // Then the edge follows the pointer, and the messages keep their least
    expect(edgeAt()).toBe("60");
    fireEvent.pointerMove(edge(), { clientY: 25 });
    expect(edgeAt()).toBe("20");
    // When the editor is closed and opened again
    await userEvent.click(button("Cancel"));
    await userEvent.click(button("Add message"));
    // Then the share is as it was left
    expect(edgeAt()).toBe("20");
  });

  it("stops the edge where the editor can't be drawn shorter", async () => {
    // Given Sasha's discussion, in a panel where the editor needs 350 of its 500 pixels
    layOut({ editor: 350 });
    discussionAnswers();
    await openSashas();
    // When Add message is selected
    await userEvent.click(button("Add message"));
    // Then the edge says where the messages end, 29% of the way down the room, which it goes no
    // further than, keeping the share kept for when there's more room
    await waitFor(() => {
      expect(edgeAt()).toBe("29");
    });
    expect(edge().getAttribute("aria-valuemax")).toBe("29");
    edge().focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(edgeAt()).toBe("29");
    expect(localStorage.getItem("fathom-discussion-messages-share")).toBe("40");
    // And moving it up moves it at once
    await userEvent.keyboard("{ArrowUp}");
    expect(edgeAt()).toBe("24");
  });

  it("says how little room the messages have where the editor leaves them less than their least", async () => {
    // Given Sasha's discussion, in a panel where the editor needs 450 of its 500 pixels
    layOut({ editor: 450 });
    discussionAnswers();
    await openSashas();
    // When Add message is selected
    await userEvent.click(button("Add message"));
    // Then the edge says the messages have 7% of the room, the least it can go to
    await waitFor(() => {
      expect(edgeAt()).toBe("7");
    });
    expect(edge().getAttribute("aria-valuemin")).toBe("7");
  });

  it("lets the edge go further once the panel is drawn with more room", async () => {
    // Given the editor needing 350 of the panel's 500 pixels
    const floor = { editor: 350 };
    const { resized } = layOut(floor);
    discussionAnswers();
    await openSashas();
    await userEvent.click(button("Add message"));
    await waitFor(() => {
      expect(edgeAt()).toBe("29");
    });
    // When the panel is drawn with room for the editor's share, as on Maximize
    floor.editor = 0;
    resized();
    // Then the edge is back at the share kept
    expect(edgeAt()).toBe("40");
  });

  it("starts the edge at 40% when the share kept isn't a number", async () => {
    // Given a share kept that isn't a number
    layOut();
    localStorage.setItem("fathom-discussion-messages-share", "abc");
    discussionAnswers();
    await openSashas();
    await userEvent.click(button("Add message"));
    // Then the edge starts at 40%, and moves from there
    expect(edgeAt()).toBe("40");
    edge().focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(edgeAt()).toBe("45");
    expect(localStorage.getItem("fathom-discussion-messages-share")).toBe("45");
  });

  it("keeps a share kept past the most to the most", async () => {
    // Given a share kept past the most the messages may have
    layOut();
    localStorage.setItem("fathom-discussion-messages-share", "95");
    discussionAnswers();
    await openSashas();
    await userEvent.click(button("Add message"));
    // Then the edge starts at the most
    expect(edgeAt()).toBe("80");
  });

  it("has no edge while there are no messages to share the height with", async () => {
    // Given a discussion with no messages
    layOut();
    discussionAnswers({ [`GET ${sashasDiscussion}`]: answered(page([])) });
    await showSasha();
    await userEvent.click(openButton());
    await within(await discussionPanel()).findByText("No messages yet.");
    // When Add message is selected
    await userEvent.click(button("Add message"));
    // Then the editor opens with no edge
    expect(screen.getByRole("textbox", { name: "Message" })).toBeDefined();
    expect(screen.queryByRole("separator", { name: edgeName })).toBeNull();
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
      [`POST ${sashasDiscussion}/messages`]: () =>
        refusal(409, "Too many messages today"),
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

  it("asks before the panel's close gives up the first letter typed in the editor", async () => {
    discussionAnswers();
    await openSashas();
    await userEvent.click(button("Add message"));
    await userEvent.keyboard("F");
    await userEvent.click(button("Close Discussion"));
    expect(
      await screen.findByRole("dialog", { name: "Discard the message?" }),
    ).toBeDefined();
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
