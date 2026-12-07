// SPDX-License-Identifier: Apache-2.0

// Tests for the Mentions page, with the server's responses simulated: every mention of the account,
// newest first, read ones too, a new one marked, a deleted message said so, every page of them
// read, and no Export.

import type { Mention } from "@fathom/shared";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatMoment } from "./day-formats.ts";
import {
  detailValue,
  recordCell,
  renderApp,
  serverAnswers,
  signedIn,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const mention = (number: number, rest: Partial<Mention> = {}): Mention => ({
  messageId: `30000000-0000-4000-8000-${String(number).padStart(12, "0")}`,
  kind: "feature",
  recordId: "40000000-0000-4000-8000-000000000001",
  recordName: "Fictional Feature",
  authorName: "Fictional Writer",
  start: `Fictional message ${String(number)}`,
  mentionedAt: `2026-12-0${String(number)}T17:00:00.000Z`,
  isNew: false,
  ...rest,
});

const newest = mention(3, {
  recordName: "Fictional Sync",
  authorName: "Fictional Lead",
  isNew: true,
});
const deleted = mention(2, { start: null });
const oldest = mention(1, { kind: "person", recordName: "Avery Fictional" });

function openPage(
  answers: Record<string, () => Response>,
  path = "/mentions",
) {
  const fetch = serverAnswers({
    "GET /api/session": signedIn,
    "GET /api/mentions/count": () => Response.json({ new: 1 }),
    ...answers,
  });
  renderApp(path);
  return fetch;
}

const listed = (mentions: Mention[], olderBefore = false) => () =>
  Response.json({ mentions, olderBefore });

const table = () => screen.findByRole("grid", { name: "Mentions" });

const text = (mention: Mention, key: string) =>
  recordCell(mention.messageId, key)?.textContent;

describe("the Mentions page", () => {
  it("lists every mention, newest first, a new one's Where marked new and a deleted message said so", async () => {
    // Given three mentions, the newest new and one in a deleted message
    openPage({ "GET /api/mentions": listed([newest, deleted, oldest]) });

    // When the page opens
    await table();

    // Then each shows where, who, the message's start and when, newest first
    const order = [
      ...(await table()).querySelectorAll('[data-record-cell$=" name"]'),
    ].map((cell) => cell.getAttribute("data-record-cell"));
    expect(order).toEqual(
      [newest, deleted, oldest].map(({ messageId }) => `${messageId} name`),
    );
    expect(text(newest, "name")).toBe("Fictional Sync, new");
    expect(text(newest, "who")).toBe("Fictional Lead");
    expect(text(newest, "message")).toBe("Fictional message 3");
    expect(text(newest, "when")).toBe(formatMoment(newest.mentionedAt));
    expect(text(oldest, "name")).toBe("Avery Fictional");
    expect(text(deleted, "message")).toBe("Message deleted");
  });

  it("shows a mention's details beside the table", async () => {
    // Given a mention open in the address
    openPage(
      { "GET /api/mentions": listed([newest, oldest]) },
      `/mentions?open=${newest.messageId}`,
    );

    // When the page opens, then its details name where it is, who wrote it and its words
    const panel = await screen.findByRole("region", { name: "Fictional Sync" });
    expect(detailValue("Who", panel)).toBe("Fictional Lead");
    expect(detailValue("Message", panel)).toBe("Fictional message 3");
  });

  it("offers no Export, since it would export messages' words", async () => {
    // Given a mention
    openPage({ "GET /api/mentions": listed([oldest]) });

    // When the page opens
    await table();

    // Then nothing exports it
    expect(screen.queryByRole("button", { name: "Export" })).toBeNull();
  });

  it("reads every page of mentions, each from before the last one shown", async () => {
    // Given more mentions than one page holds
    const fetch = openPage({
      "GET /api/mentions": listed([newest], true),
      [`GET /api/mentions?before=${newest.messageId}`]: listed([oldest]),
    });

    // When the page opens
    await table();

    // Then both pages are listed
    expect(await screen.findByText("Avery Fictional")).toBeDefined();
    expect(text(newest, "name")).toBe("Fictional Sync, new");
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

  it("says when the mentions can't be read, offering to try again", async () => {
    // Given the server failing
    openPage({
      "GET /api/mentions": () => Response.json({}, { status: 500 }),
    });

    // When the page opens, then it says so
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeDefined();
  });
});
