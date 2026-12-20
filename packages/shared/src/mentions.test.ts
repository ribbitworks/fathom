// SPDX-License-Identifier: Apache-2.0

// Tests for mentions in messages: reading them from a message's Markdown, and how one is kept.

import { describe, expect, it } from "vitest";
import {
  mentionAddress,
  mentionedAccount,
  mentionMarkdown,
} from "./mention-links.ts";
import {
  mentionLimits,
  mentionOutsider,
  mentionsIn,
  namedAccountsRequestSchema,
  publishBeforeMentioning,
  tooManyMentions,
} from "./mentions.ts";

describe("a mention's address", () => {
  it("names an account by its ID alone", () => {
    expect([
      mentionedAccount(mentionAddress("fictional_id-1")),
      mentionedAccount("mention:"),
      mentionedAccount("mention:a b"),
      mentionedAccount(`mention:${"a".repeat(65)}`),
      mentionedAccount("https://example.com/mention:a"),
    ]).toEqual(["fictional_id-1", undefined, undefined, undefined, undefined]);
  });

  it("is kept as a link whose words are the name, without marks that would end it", () => {
    expect(mentionMarkdown("fictional-1", "Fictional [Name]\\")).toBe(
      "[@Fictional Name](mention:fictional-1)",
    );
  });
});

describe("the mentions in a message", () => {
  it("are each account named, once, in the order first named, wherever in the message", () => {
    const message = [
      `Ask ${mentionMarkdown("second", "Second")} and **${mentionMarkdown("first", "First")}**`,
      `- ${mentionMarkdown("second", "Second again")}`,
      "[Not a mention](https://example.com) and `[@Code](mention:code)`",
    ].join("\n\n");
    expect(mentionsIn(message)).toEqual(["second", "first"]);
  });

  it("are none in words with no mention", () => {
    expect(mentionsIn("Nothing here, @someone")).toEqual([]);
  });
});

describe("what a message may mention", () => {
  it("names the limit and the record in its refusals", () => {
    expect([
      tooManyMentions,
      mentionOutsider("Fictional Offline Sync"),
      publishBeforeMentioning("Fictional Offline Sync"),
    ]).toEqual([
      "Use at most 20 mentions in a message.",
      "Mention someone who sees Fictional Offline Sync.",
      "Submit Fictional Offline Sync before mentioning anyone.",
    ]);
  });

  it(`names at most ${String(mentionLimits.named)} accounts at once`, () => {
    const asked = (count: number) =>
      namedAccountsRequestSchema.safeParse({
        kind: "feature",
        id: "00000000-0000-4000-8000-000000000001",
        accounts: Array.from({ length: count }, (_, at) => `a${String(at)}`),
      }).success;
    expect([
      asked(mentionLimits.named),
      asked(mentionLimits.named + 1),
    ]).toEqual([true, false]);
  });
});
