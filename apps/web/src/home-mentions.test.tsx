// SPDX-License-Identifier: Apache-2.0

// Tests for the Overview's Mentions card, with the server's responses simulated: the new mentions,
// newest first, with Show on Mentions under them, and no card, nor mentions read, with none.

import type { Mention } from "@fathom/shared";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatMoment } from "./day-formats.ts";
import { fictionalMention } from "./test-mentions.ts";
import {
  overviewGreeting,
  renderApp,
  serverAnswers,
  signedIn,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const newMention = (number: number) =>
  fictionalMention(number, { isNew: true });

function openOverview(fresh: number, newOnes: Mention[] = []) {
  const fetch = serverAnswers({
    "GET /api/session": signedIn,
    "GET /api/mentions/count": () => Response.json({ new: fresh }),
    "GET /api/mentions?new=true": () =>
      Response.json({ mentions: newOnes, olderBefore: false }),
  });
  const history = renderApp("/");
  return { fetch, history };
}

const mentionsRead = (fetch: ReturnType<typeof serverAnswers>) =>
  fetch.mock.calls.filter(([url]) => url.startsWith("/api/mentions?"));

describe("the Overview's Mentions card", () => {
  it("lists the new mentions, newest first, each with who, where, its start and when", async () => {
    // Given two new mentions
    const { fetch } = openOverview(2, [newMention(3), newMention(1)]);

    // When the Overview opens
    const card = await screen.findByRole("region", { name: "Mentions (2)" });

    // Then it lists them, newest first, having read only the new ones
    expect(
      within(card)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ).toEqual([
      `Fictional Writer 3 on Fictional Feature 3: Fictional message 3${formatMoment(newMention(3).mentionedAt)}`,
      `Fictional Writer 1 on Fictional Feature 1: Fictional message 1${formatMoment(newMention(1).mentionedAt)}`,
    ]);
    expect(mentionsRead(fetch).map(([url]) => url)).toEqual([
      "/api/mentions?new=true",
    ]);
  });

  it("says a deleted message was deleted", async () => {
    // Given a new mention whose message was deleted since
    openOverview(1, [fictionalMention(1, { isNew: true, start: null })]);

    // When the Overview opens
    const card = await screen.findByRole("region", { name: "Mentions (1)" });

    // Then the mention says so after who and where
    expect(within(card).getByRole("listitem").textContent).toContain(
      "Fictional Writer 1 on Fictional Feature 1: Message deleted",
    );
  });

  it("sits between the greeting and the jobs", async () => {
    // Given a new mention
    openOverview(1, [newMention(1)]);

    // When the Overview opens
    const card = await screen.findByRole("region", { name: "Mentions (1)" });

    // Then it follows the greeting and comes before the jobs
    const greeting = await screen.findByText(overviewGreeting);
    const jobs = screen.getByRole("region", { name: "Jobs" });
    expect(
      greeting.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      card.compareDocumentPosition(jobs) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("opens the Mentions page from Show on Mentions", async () => {
    // Given a new mention
    const { history } = openOverview(1, [newMention(1)]);
    const card = await screen.findByRole("region", { name: "Mentions (1)" });

    // When Show on Mentions is chosen
    await userEvent.click(
      within(card).getByRole("link", { name: "Show on Mentions" }),
    );

    // Then the Mentions page opens
    expect(history.location.pathname).toBe("/mentions");
  });

  it("isn't there, and reads no mentions, while none are new", async () => {
    // Given no new mentions
    const { fetch } = openOverview(0);

    // When the Overview opens
    await screen.findByText(overviewGreeting);
    await screen.findByRole("region", { name: "Jobs" });

    // Then there is no card, and no mentions are read
    expect(screen.queryByRole("region", { name: /^Mentions/u })).toBeNull();
    expect(mentionsRead(fetch)).toEqual([]);
  });
});
