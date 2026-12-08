// SPDX-License-Identifier: Apache-2.0

// Tests for keeping a record's open discussion, and the message it opens at, in the page's address.

import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "./test-support.tsx";
import {
  discussionAnswers,
  discussionPanel,
  openSashas,
  sashaId,
} from "./test-discussions.tsx";
import { session, setUpEachTest } from "./test-person-panel.tsx";

setUpEachTest();

const sashasValue = `person.${sashaId}`;
const messageId = "50000000-0000-4000-8000-000000000001";

const searchOf = (history: { location: { search: string } }) =>
  new URLSearchParams(history.location.search);

const noPanel = () => screen.queryByRole("region", { name: "Discussion" });

describe("a discussion kept in the address", () => {
  it("is put there as it opens, and closed by Back", async () => {
    // Given Sasha's details, with her discussion opened
    discussionAnswers();
    const { history } = await openSashas();
    // Then the address keeps it open
    await waitFor(() => {
      expect(searchOf(history).get("discussion")).toBe(sashasValue);
    });
    // When the browser goes back
    act(() => {
      history.back();
    });
    // Then it closes, her details staying
    await waitFor(() => {
      expect(noPanel()).toBeNull();
    });
    expect(searchOf(history).get("open")).toBe("E2");
  });

  it("opens from the address, as a reload or a link does", async () => {
    discussionAnswers();
    renderApp(`/people?open=E2&discussion=${sashasValue}`);
    const opened = await discussionPanel();
    expect(
      await within(opened).findByRole("list", { name: "Messages" }),
    ).toBeDefined();
  });

  it("opens from a link by the person's own ID, which gives way to the ID People shows", async () => {
    // Given a link to Sasha's discussion, at a message, by her record's ID
    discussionAnswers();
    const history = renderApp(
      `/people?open=${sashaId}&discussion=${sashasValue}&at=${messageId}`,
    );

    // When People has read the people
    const opened = await discussionPanel();

    // Then her details and discussion are open, by the ID People shows, still at the message
    expect(opened).toBeDefined();
    await waitFor(() => {
      expect(searchOf(history).get("open")).toBe("E2");
    });
    expect([
      searchOf(history).get("discussion"),
      searchOf(history).get("at"),
    ]).toEqual([sashasValue, messageId]);
  });

  it("is taken out on the panel's ×, with the message it opened at", async () => {
    // Given Sasha's discussion opened from the address, at a message
    discussionAnswers();
    const history = renderApp(
      `/people?open=E2&discussion=${sashasValue}&at=${messageId}`,
    );
    await discussionPanel();
    // When its panel is closed
    await userEvent.click(
      screen.getByRole("button", { name: "Close Discussion" }),
    );
    // Then the address keeps neither
    await waitFor(() => {
      expect(searchOf(history).has("discussion")).toBe(false);
    });
    expect(searchOf(history).has("at")).toBe(false);
    expect(noPanel()).toBeNull();
  });

  it("adds nothing to Back's history when the discussion kept is opened again", async () => {
    // Given Sasha's discussion opened from the address
    discussionAnswers();
    const history = renderApp(`/people?open=E2&discussion=${sashasValue}`);
    await discussionPanel();
    // When it is opened again from her details
    await userEvent.click(
      screen.getByRole("button", { name: "Open Discussion" }),
    );
    // Then no step was added to Back's history
    expect(history.length).toBe(1);
  });

  it("opens nothing for another record's discussion, taking it out with its message", async () => {
    discussionAnswers();
    const history = renderApp(
      `/people?open=E2&discussion=person.50000000-0000-4000-8000-000000000009&at=${messageId}`,
    );
    await screen.findByRole("button", { name: "Open Discussion" });
    await waitFor(() => {
      expect(searchOf(history).has("discussion")).toBe(false);
    });
    expect(searchOf(history).has("at")).toBe(false);
    expect(noPanel()).toBeNull();
  });

  it("opens nothing for a role that doesn't read the discussion, taking it out", async () => {
    // Given a role that sees people but not their Personal details, where Person discussions are
    discussionAnswers({
      "GET /api/session": session(["people:view", "plan:view"]),
    });
    const history = renderApp(`/people?open=E2&discussion=${sashasValue}`);
    await screen.findByRole("region", { name: "Sasha Fictional" });
    await waitFor(() => {
      expect(searchOf(history).has("discussion")).toBe(false);
    });
    expect(noPanel()).toBeNull();
  });

  it("stays open while the table's view changes", async () => {
    discussionAnswers();
    const history = renderApp(`/people?open=E2&discussion=${sashasValue}`);
    await discussionPanel();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search people" }),
      "Sasha",
    );
    await waitFor(() => {
      expect(searchOf(history).get("search")).toBe("Sasha");
    });
    expect(searchOf(history).get("discussion")).toBe(sashasValue);
    expect(await discussionPanel()).toBeDefined();
  });

  it("closes, and is taken out, once no person is shown", async () => {
    discussionAnswers();
    const history = renderApp(`/people?open=E2&discussion=${sashasValue}`);
    await discussionPanel();
    act(() => {
      history.push(`/people?discussion=${sashasValue}`);
    });
    await waitFor(() => {
      expect(searchOf(history).has("discussion")).toBe(false);
    });
    expect(noPanel()).toBeNull();
  });

  it("opens nothing for an address naming no kind of record discussed", async () => {
    discussionAnswers();
    const history = renderApp(`/people?open=E2&discussion=planet.${sashaId}`);
    await screen.findByRole("button", { name: "Open Discussion" });
    expect(noPanel()).toBeNull();
    await waitFor(() => {
      expect(searchOf(history).has("discussion")).toBe(false);
    });
  });
});
