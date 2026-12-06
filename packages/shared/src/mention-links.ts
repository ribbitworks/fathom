// SPDX-License-Identifier: Apache-2.0

// How a message keeps a mention of an account: a link to `mention:` and the account's ID, whose
// words the screens never trust, showing the account's current name instead.

const mentionScheme = "mention:";

// An account's ID as Fathom makes them: letters, digits, hyphens and underscores.
export const accountIdPattern = /^[\w-]{1,64}$/u;

// The account a mention's address names, or undefined when it isn't a mention.
export function mentionedAccount(address: string): string | undefined {
  if (!address.startsWith(mentionScheme)) return undefined;
  const id = address.slice(mentionScheme.length);
  return accountIdPattern.test(id) ? id : undefined;
}

export const mentionAddress = (accountId: string): string =>
  `${mentionScheme}${accountId}`;

// A mention as a message's Markdown keeps it.
export const mentionMarkdown = (accountId: string, name: string): string =>
  `[@${name.replaceAll(/[[\]\\]/gu, "")}](${mentionAddress(accountId)})`;
