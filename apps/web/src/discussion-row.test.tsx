// SPDX-License-Identifier: Apache-2.0

// Tests for a record's Discussion row and opening its discussion beside the details: how many
// messages it reads, who sees it, focus, and what showing another record does to it.

import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { bodyOf, renderApp } from "./test-support.tsx";
import {
  counted,
  discussionAnswers,
  discussionPanel,
  message,
  openButton,
  openSashas,
  page,
  personCounts,
  refused,
  sashaId,
  sashasDiscussion,
  showSasha,
  typeMessage,
  umaId,
} from "./test-discussions.tsx";
import { panel, session, setUpEachTest } from "./test-person-panel.tsx";
import { customerId, openPage, plan } from "./test-projects-page.tsx";

setUpEachTest();

const rowValue = () => (openButton().closest("dd") as HTMLElement).textContent;

const discardQuestion = () =>
  screen.findByRole("dialog", { name: "Discard the message?" });

describe("the Discussion row", () => {
  it("reads how many messages there are, and how many are new", async () => {
    // Given Sasha's discussion holds two messages, one new
    discussionAnswers();
    // When her details show
    await showSasha();
    // Then the row says so
    await waitFor(() => {
      expect(rowValue()).toBe("2 messages, 1 new");
    });
  });

  it("reads one message, none of it new", async () => {
    discussionAnswers({ [`GET ${personCounts}`]: counted(1, 0) });
    await showSasha();
    await waitFor(() => {
      expect(rowValue()).toBe("1 message");
    });
  });

  it("turns plain as the discussion opens, before the counts are read again", async () => {
    // Given marking the discussion read hasn't been answered, and Uma's discussion is counted too
    discussionAnswers({
      [`GET ${personCounts}`]: () =>
        Response.json({
          counts: [
            { id: umaId, messages: 1, new: 1 },
            { id: sashaId, messages: 2, new: 1 },
          ],
        }),
      [`PUT ${sashasDiscussion}/read`]: () =>
        new Promise<Response>(() => undefined),
    });
    // When it opens
    await openSashas();
    // Then the row reads nothing new
    await waitFor(() => {
      expect(rowValue()).toBe("2 messages");
    });
  });

  it("still marks a discussion read when the counts couldn't be read", async () => {
    const fetch = discussionAnswers({
      [`GET ${personCounts}`]: refused("Fictional failure", 500),
    });
    await openSashas();
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", `${sashasDiscussion}/read`)).toHaveLength(1);
    });
  });

  it("reads None for a record with no messages", async () => {
    discussionAnswers({
      [`GET ${personCounts}`]: () => Response.json({ counts: [] }),
    });
    await showSasha();
    await waitFor(() => {
      expect(rowValue()).toBe("None");
    });
  });

  it("is left out for a role that doesn't read Person discussions, which never asks for counts", async () => {
    // Given a role that sees people but not Personal details
    const fetch = discussionAnswers({
      "GET /api/session": session(["people:view", "plan:view"]),
    });
    // When Sasha's details show
    renderApp("/people?open=E2");
    await panel("Sasha Fictional");
    // Then there is no Discussion row, and no counts were asked for
    expect(
      screen.queryByRole("button", { name: "Open Discussion" }),
    ).toBeNull();
    expect(fetch.mock.calls.map(([url]) => url)).not.toContain(personCounts);
  });

  it("opens the discussion under the details from anywhere on the row, with focus on its title", async () => {
    discussionAnswers();
    await showSasha();
    // When the row's value is clicked
    await userEvent.click(
      within(openButton().closest("dd") as HTMLElement).getByText(
        "2 messages",
        { exact: false },
      ),
    );
    // Then the discussion opens under the details, with focus on its title
    await discussionPanel();
    expect(
      screen.getByRole("region", { name: "Sasha Fictional" }),
    ).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Discussion" }),
      );
    });
  });

  it("puts focus back on the row's button once closed", async () => {
    discussionAnswers();
    await openSashas();
    await userEvent.click(
      screen.getByRole("button", { name: "Close Discussion" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Discussion" })).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(openButton());
    });
  });
});

describe("showing another record", () => {
  it("closes a discussion nobody is writing in", async () => {
    discussionAnswers();
    const { history } = await openSashas();
    // When the address shows Uma
    act(() => {
      history.push("/people?open=E3");
    });
    // Then Sasha's discussion closes
    await panel("Uma Fictional");
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Discussion" })).toBeNull();
    });
  });

  it("asks before giving up a message being written, and keeps it on Keep writing", async () => {
    discussionAnswers();
    await openSashas();
    await typeMessage("Fictional words");
    // When the details are closed
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    // Then the question is asked, and Keep writing keeps the message
    const question = await discardQuestion();
    await userEvent.click(
      within(question).getByRole("button", { name: "Keep writing" }),
    );
    expect(screen.getByRole("textbox", { name: "Markdown" })).toHaveProperty(
      "value",
      "Fictional words",
    );
    // And Discard closes the details and the discussion
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    await userEvent.click(
      within(await discardQuestion()).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Discussion" })).toBeNull();
    });
    expect(
      screen.queryByRole("region", { name: "Sasha Fictional" }),
    ).toBeNull();
  });

  it("does nothing while a message is being posted", async () => {
    // Given a post the server hasn't answered yet
    let answer: (response: Response) => void = () => undefined;
    discussionAnswers({
      [`POST ${sashasDiscussion}/messages`]: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    await openSashas();
    await typeMessage("Fictional words");
    await userEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveProperty(
        "disabled",
        true,
      );
    });
    // When the details are closed, and then the post is answered
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    answer(Response.json(page([message(3, { own: true })]), { status: 201 }));
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Add message" }),
      );
    });
    // Then nothing was asked, and both stay
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("region", { name: "Sasha Fictional" }),
    ).toBeDefined();
    expect(screen.getByRole("region", { name: "Discussion" })).toBeDefined();
  });

  it("keeps a message being written when the address moves on its own, and keeps focus on it", async () => {
    // Given a message being written in Sasha's discussion
    discussionAnswers({
      [`GET /api/discussions/person/${umaId}`]: () =>
        Response.json(page([message(9)])),
    });
    const { history } = await openSashas();
    await typeMessage("Fictional words");
    // When the address shows Uma, as Back would
    act(() => {
      history.push("/people?open=E3");
    });
    await panel("Uma Fictional");
    // Then the message stays, and opening Uma's discussion keeps focus on it
    expect(screen.getByRole("region", { name: "Discussion" })).toBeDefined();
    await userEvent.click(openButton());
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Discussion" }),
      );
    });
    expect(screen.queryByText("Fictional message 9")).toBeNull();
    // And closing it, once discarded, puts focus on Uma's details
    await userEvent.click(
      screen.getByRole("button", { name: "Close Discussion" }),
    );
    await userEvent.click(
      within(await discardQuestion()).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Uma Fictional" }),
      );
    });
  });
});

describe("on other pages", () => {
  it("opens a customer's discussion under its details on Customers", async () => {
    // Given a customer's details, its discussion holding a message
    await openPage(`/projects?tab=customers&open=${customerId}`, plan(), {
      "GET /api/discussions/counts/customer": () =>
        Response.json({ counts: [{ id: customerId, messages: 1, new: 0 }] }),
      [`GET /api/discussions/customer/${customerId}`]: () =>
        Response.json(page([message(1)])),
    });
    await screen.findByRole("heading", { name: /Fictional Customer/u });
    // When its discussion is opened
    await waitFor(() => {
      expect(rowValue()).toBe("1 message");
    });
    await userEvent.click(openButton());
    // Then it shows under the details
    expect(
      await within(await discussionPanel()).findByText("Fictional message 1"),
    ).toBeDefined();
  });

  it("opens a person's discussion under their details on the org chart", async () => {
    discussionAnswers();
    renderApp("/org-chart?open=E2");
    await panel("Sasha Fictional");
    await waitFor(() => {
      expect(openButton()).toBeDefined();
    });
    await userEvent.click(openButton());
    expect(
      await within(await discussionPanel()).findByText("Fictional message 2"),
    ).toBeDefined();
  });
});
