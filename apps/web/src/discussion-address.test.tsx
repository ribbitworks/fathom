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
  typeMessage,
} from "./test-discussions.tsx";
import { setUpEachTest } from "./test-person-panel.tsx";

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

  it("opens nothing for another record's discussion, taking it out", async () => {
    discussionAnswers();
    const history = renderApp(
      "/people?open=E2&discussion=person.50000000-0000-4000-8000-000000000009",
    );
    await screen.findByRole("button", { name: "Open Discussion" });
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

  it("keeps a message being written when Back moves the address on", async () => {
    // Given Sasha's discussion, with words typed
    discussionAnswers();
    const { history } = await openSashas();
    await waitFor(() => {
      expect(searchOf(history).get("discussion")).toBe(sashasValue);
    });
    await typeMessage("Fictional words");
    // When the browser goes back
    act(() => {
      history.back();
    });
    // Then the panel stays, with the words
    await waitFor(() => {
      expect(searchOf(history).has("discussion")).toBe(false);
    });
    expect(screen.getByRole("textbox", { name: "Markdown" })).toHaveProperty(
      "value",
      "Fictional words",
    );
  });
});
