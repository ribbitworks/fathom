// SPDX-License-Identifier: Apache-2.0

// Tests for the Overview's Mentions card, with the server's responses simulated: only new mentions,
// newest first, with Show on Mentions under them, and no card, nor its mentions read, with none.

import type { Mention } from "@fathom/shared";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatMoment } from "./day-formats.ts";
import {
  overviewGreeting,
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
  recordName: `Fictional Feature ${String(number)}`,
  authorName: `Fictional Writer ${String(number)}`,
  start: `Fictional message ${String(number)}`,
  mentionedAt: `2026-12-0${String(number)}T17:00:00.000Z`,
  isNew: true,
  ...rest,
});

function openOverview(fresh: number, mentions: Mention[] = []) {
  const fetch = serverAnswers({
    "GET /api/session": signedIn,
    "GET /api/mentions/count": () => Response.json({ new: fresh }),
    "GET /api/mentions": () => Response.json({ mentions, olderBefore: false }),
  });
  const history = renderApp("/");
  return { fetch, history };
}

describe("the Overview's Mentions card", () => {
  it("lists only the new mentions, newest first, each with who, where, its start and when", async () => {
    // Given two new mentions and one read
    openOverview(2, [
      mention(3),
      mention(2, { isNew: false }),
      mention(1),
    ]);

    // When the Overview opens
    const card = await screen.findByRole("region", { name: "Mentions (2)" });

    // Then it lists the new ones, newest first
    expect(
      within(card)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ).toEqual([
      `Fictional Writer 3 on Fictional Feature 3: Fictional message 3${formatMoment(mention(3).mentionedAt)}`,
      `Fictional Writer 1 on Fictional Feature 1: Fictional message 1${formatMoment(mention(1).mentionedAt)}`,
    ]);
  });

  it("sits between the greeting and the jobs", async () => {
    // Given a new mention
    openOverview(1, [mention(1)]);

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
    const { history } = openOverview(1, [mention(1)]);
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
    const { fetch } = openOverview(0, [mention(1, { isNew: false })]);

    // When the Overview opens
    await screen.findByText(overviewGreeting);
    await screen.findByRole("region", { name: "Jobs" });

    // Then there is no card, and the mentions aren't read
    expect(screen.queryByRole("region", { name: /^Mentions/u })).toBeNull();
    expect(fetch).not.toHaveBeenCalledWith("/api/mentions", expect.anything());
  });
});
