// SPDX-License-Identifier: Apache-2.0

// Tests for the Mentions page, with the server's responses simulated: every mention of the account,
// newest first, read ones too, a new one marked, a deleted message said so, sorting by the time of
// day, opening one at its message, every page of them read, and no Export.

import type { Mention } from "@fathom/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatMoment } from "./day-formats.ts";
import { fictionalMention } from "./test-mentions.ts";
import { choose } from "./test-people-page.tsx";
import {
  recordCell,
  renderApp,
  serverAnswers,
  signedIn,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const newest = fictionalMention(3, {
  recordName: "Fictional Sync",
  authorName: "Fictional Lead",
  isNew: true,
});
const deleted = fictionalMention(2, { start: null });
const oldest = fictionalMention(1, {
  kind: "person",
  recordName: "Avery Fictional",
});

function openPage(answers: Record<string, () => Response>, path = "/mentions") {
  const fetch = serverAnswers({
    "GET /api/session": signedIn,
    "GET /api/mentions/count": () => Response.json({ new: 1 }),
    ...answers,
  });
  const history = renderApp(path);
  return { fetch, history };
}

const listed =
  (mentions: Mention[], olderBefore = false) =>
  () =>
    Response.json({ mentions, olderBefore });

const table = () => screen.findByRole("grid", { name: "Mentions" });

const text = (mention: Mention, key: string) =>
  recordCell(mention.messageId, key)?.textContent;

// The mentions shown, by their messages' identifiers, in order.
const shownOrder = async () =>
  [...(await table()).querySelectorAll('[data-record-cell$=" where"]')].map(
    (cell) => cell.getAttribute("data-record-cell")?.split(" ")[0],
  );

describe("the Mentions page", () => {
  it("lists every mention, newest first, a new one's Where marked new and a deleted message said so", async () => {
    // Given three mentions, the newest new and one in a deleted message
    openPage({ "GET /api/mentions": listed([newest, deleted, oldest]) });

    // When the page opens, then each shows where, who, the message's start and when, newest first
    await screen.findByText("Fictional Sync");
    expect(await shownOrder()).toEqual(
      [newest, deleted, oldest].map(({ messageId }) => messageId),
    );
    expect(text(newest, "where")).toBe("Fictional Sync, new");
    expect(text(newest, "who")).toBe("Fictional Lead");
    expect(text(newest, "message")).toBe("Fictional message 3");
    expect(text(newest, "when")).toBe(formatMoment(newest.mentionedAt));
    expect(text(oldest, "where")).toBe("Avery Fictional");
    expect(text(deleted, "message")).toBe("Message deleted");
  });

  it("sorts by the time of day, not the day alone, keeping the sort in the address", async () => {
    // Given two mentions on one day, the later listed first
    const morning = fictionalMention(4, {
      mentionedAt: "2026-12-04T16:00:00.000Z",
    });
    const evening = fictionalMention(5, {
      mentionedAt: "2026-12-04T23:00:00.000Z",
    });
    const { history } = openPage({
      "GET /api/mentions": listed([evening, morning]),
    });
    await screen.findByText("Fictional Feature 4");

    // When When is sorted oldest first
    await choose("When", "Oldest first");

    // Then the morning's comes first, and the address keeps the sort
    await waitFor(async () => {
      expect(await shownOrder()).toEqual([
        morning.messageId,
        evening.messageId,
      ]);
    });
    expect(history.location.search).toContain("sort");
  });

  it("opens a mention's record from its button, with the discussion open at the message", async () => {
    // Given a mention on a feature
    const { history } = openPage({
      "GET /api/mentions": listed([newest, oldest]),
    });

    // When its button is chosen
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Show message of Fictional Lead on Fictional Sync",
      }),
    );

    // Then the feature's page opens straight away, its discussion open at the message
    await waitFor(() => {
      expect(history.location.pathname).toBe("/features");
    });
    const search = new URLSearchParams(history.location.search);
    expect([
      search.get("open"),
      search.get("discussion"),
      search.get("at"),
    ]).toEqual([
      newest.recordId,
      `feature.${newest.recordId}`,
      newest.messageId,
    ]);
  });

  it("opens a person's mention on People by the person's own ID", async () => {
    // Given a mention on a person's discussion
    const { history } = openPage({ "GET /api/mentions": listed([oldest]) });

    // When its button is chosen
    await userEvent.click(
      await screen.findByRole("button", {
        name: `Show message of ${oldest.authorName} on Avery Fictional`,
      }),
    );

    // Then People opens at once at the person, its discussion open at the message
    await waitFor(() => {
      expect(history.location.pathname).toBe("/people");
    });
    const search = new URLSearchParams(history.location.search);
    expect([
      search.get("open"),
      search.get("discussion"),
      search.get("at"),
    ]).toEqual([
      oldest.recordId,
      `person.${oldest.recordId}`,
      oldest.messageId,
    ]);
  });

  it("names its menu's action for the message it opens", async () => {
    // Given a mention
    openPage({ "GET /api/mentions": listed([newest]) });

    // When its row is right-clicked
    fireEvent.contextMenu(await screen.findByText("Fictional Lead"));

    // Then its menu offers Show message, not Show details
    expect(
      within(await screen.findByRole("menu"))
        .getAllByRole("menuitem")
        .map(({ textContent }) => textContent),
    ).toEqual(["Show messageCtrl+Enter"]);
  });

  it("offers no Export, since it would export messages' words", async () => {
    // Given a mention
    openPage({ "GET /api/mentions": listed([oldest]) });

    // When the page opens
    await screen.findByText("Avery Fictional");

    // Then nothing exports it
    expect(screen.queryByRole("button", { name: "Export" })).toBeNull();
  });

  it("reads every page of mentions, each from before the last one shown", async () => {
    // Given more mentions than one page holds
    const { fetch } = openPage({
      "GET /api/mentions": listed([newest], true),
      [`GET /api/mentions?before=${newest.messageId}`]: listed([oldest]),
    });

    // When the page opens, then both pages are listed
    expect(await screen.findByText("Avery Fictional")).toBeDefined();
    expect(text(newest, "where")).toBe("Fictional Sync, new");
    expect(fetch).toHaveBeenCalledWith(
      `/api/mentions?before=${newest.messageId}`,
      expect.anything(),
    );
  });

  it("says when no one has mentioned the account", async () => {
    // Given no mentions
    openPage({ "GET /api/mentions": listed([]) });

    // When the page opens, then it says so
    expect(await screen.findByText("No mentions yet")).toBeDefined();
  });

  it("says when the mentions can't be read, and reads them again on Try again", async () => {
    // Given the server failing once
    let answer = () => Response.json({}, { status: 500 });
    openPage({ "GET /api/mentions": () => answer() });
    const retry = await screen.findByRole("button", { name: "Try again" });

    // When Try again is chosen once the server answers
    answer = listed([oldest]);
    await userEvent.click(retry);

    // Then the mentions show
    expect(await screen.findByText("Avery Fictional")).toBeDefined();
  });
});
