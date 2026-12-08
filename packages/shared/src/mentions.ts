// SPDX-License-Identifier: Apache-2.0

// Mentions of accounts in messages: reading them from a message's Markdown, for the server and the
// screens alike, what a message may hold, and the shapes of the routes that name and list them.

import type { Nodes } from "mdast";
import { z } from "zod";
import { discussedKindSchema } from "./discussions.ts";
import { accountIdPattern, mentionedAccount } from "./mention-links.ts";
import { parseNote } from "./notes.ts";
import { keyNumberSchema } from "./record-keys.ts";

export const mentionLimits = {
  // Accounts one message may mention.
  message: 20,
  // Accounts the picker offers at once.
  offered: 10,
  // Accounts named at once, as the messages on screen mention them.
  named: 200,
  // Mentions listed at once.
  page: 200,
} as const;

function collect(node: Nodes, into: Set<string>): void {
  if (node.type === "link") {
    const account = mentionedAccount(node.url);
    if (account !== undefined) into.add(account);
  }
  if ("children" in node) {
    for (const child of node.children) collect(child, into);
  }
}

// The accounts a message mentions, each once, in the order they are first named.
export function mentionsIn(markdown: string): string[] {
  const found = new Set<string>();
  collect(parseNote(markdown), found);
  return [...found];
}

export const tooManyMentions = `Use at most ${String(mentionLimits.message)} mentions in a message`;

// Refusals naming the record as the writer sees it.
export const mentionOutsider = (recordName: string): string =>
  `Mention someone who sees ${recordName}`;

export const publishBeforeMentioning = (recordName: string): string =>
  `Publish ${recordName} before mentioning anyone`;

const accountIdSchema = z.string().regex(accountIdPattern);

// An account the picker offers: its name and its role, never its email address.
export const mentionableSchema = z.object({
  accounts: z.array(
    z.object({ id: accountIdSchema, name: z.string(), role: z.string() }),
  ),
});

export type Mentionable = z.infer<typeof mentionableSchema>;

export const namedAccountsRequestSchema = z.object({
  kind: discussedKindSchema,
  id: z.uuid(),
  accounts: z.array(accountIdSchema).max(mentionLimits.named),
});

export type NamedAccountsRequest = z.infer<typeof namedAccountsRequestSchema>;

// Each account asked for that still exists: its current name, and whether it reads the discussion
// now, so a mention of one who no longer does shows as plain words.
export const namedAccountsSchema = z.object({
  accounts: z.array(
    z.object({ id: accountIdSchema, name: z.string(), reads: z.boolean() }),
  ),
});

export type NamedAccounts = z.infer<typeof namedAccountsSchema>;

export const mentionSchema = z.object({
  messageId: z.uuid(),
  kind: discussedKindSchema,
  recordId: z.uuid(),
  // The record's key, which a link to the message opens it by.
  keyNumber: keyNumberSchema,
  recordName: z.string(),
  authorName: z.string(),
  // The message's first words, without their formatting; null once it is deleted.
  start: z.string().nullable(),
  mentionedAt: z.iso.datetime({ offset: true }),
  // Whether it came since the account last read its discussion.
  isNew: z.boolean(),
});

export type Mention = z.infer<typeof mentionSchema>;

// A page of the account's mentions, newest first, and whether older ones lie beyond it.
export const mentionsSchema = z.object({
  mentions: z.array(mentionSchema),
  olderBefore: z.boolean(),
});

export type Mentions = z.infer<typeof mentionsSchema>;

export const mentionCountSchema = z.object({ new: z.number().int() });

export type MentionCount = z.infer<typeof mentionCountSchema>;
