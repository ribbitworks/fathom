// SPDX-License-Identifier: Apache-2.0

// Finding records' keys, such as #FEATURE-9, and links to records, in a note's or message's words,
// so each can be shown as the record it names.

import {
  parseRecordKey,
  parseRecordLink,
  type RecordKeyOf,
  shownRecordKey,
} from "./record-keys.ts";

export interface KeyInText {
  key: RecordKeyOf;
  // Where in the words the key or link starts, and where it ends.
  start: number;
  end: number;
}

// A key needs its #, so a word such as TEAM-2 in a sentence is left as it is, and stands apart from
// the words around it, which a link's address or another word would join it to.
const keyPattern =
  /(?<![\p{L}\p{N}_/#&])#[a-z]+-[0-9a-z]+(?![\p{L}\p{N}_]|-[\p{L}\p{N}])/giu;

// A web address, or a link's path on its own, up to the next space or bracket.
const addressPattern = /(?:https?:\/\/|(?<![^\s(])\/go\/)[^\s<>()]+/giu;

// Marks that end a sentence rather than an address.
const sentenceEnds = new Set(".,;:!?)");

// The address without the marks ending the sentence it is in, found by a loop rather than a pattern,
// which a long run of marks inside an address would slow.
function withoutSentenceEnd(address: string): string {
  let end = address.length;
  while (sentenceEnds.has(address.charAt(end - 1))) end -= 1;
  return address.slice(0, end);
}

// The record a link names, when it is Fathom's own link to one: at the address Fathom is open at,
// to a record's path alone, with nothing after it.
export function fathomLinkKey(
  address: string,
  origin: string,
): RecordKeyOf | undefined {
  let url: URL;
  try {
    url = new URL(address, origin);
  } catch {
    return undefined;
  }
  if (url.origin !== origin || url.search !== "" || url.hash !== "") {
    return undefined;
  }
  // A path always starts with a slash, so splitting it leaves nothing first.
  const [, go, first = "", second, ...more] = url.pathname.split("/");
  if (go !== "go" || more.length > 0) return undefined;
  return second === undefined
    ? parseRecordKey(first)
    : parseRecordLink(first, second);
}

// The keys and Fathom links in the words, in order. A key inside any web address belongs to the
// address, so isn't one.
export function keysInText(text: string, origin: string): KeyInText[] {
  const links: KeyInText[] = [];
  const addresses: [number, number][] = [];
  for (const match of text.matchAll(addressPattern)) {
    const address = withoutSentenceEnd(match[0]);
    const start = match.index;
    const end = start + address.length;
    addresses.push([start, start + match[0].length]);
    const key = fathomLinkKey(address, origin);
    if (key !== undefined) links.push({ key, start, end });
  }
  const inAddress = (at: number) =>
    addresses.some(([start, end]) => at >= start && at < end);
  const keys: KeyInText[] = [];
  for (const match of text.matchAll(keyPattern)) {
    const key = parseRecordKey(match[0]);
    if (key === undefined || inAddress(match.index)) continue;
    keys.push({ key, start: match.index, end: match.index + match[0].length });
  }
  return [...links, ...keys].sort((one, other) => one.start - other.start);
}

// Whether a # typed after these words would be joined to them, as in C# or an address, and start
// no key, by the same rule that finds keys in words.
export const joinsKeyMark = (before: string): boolean => {
  const probe = `${before}#feature-1`;
  return !keysInText(probe, "").some(({ start }) => start === before.length);
};

// The words with each key and Fathom link written as the key, such as #FEATURE-9, as a note keeps
// it.
export function withKeysWritten(text: string, origin: string): string {
  let written = "";
  let after = 0;
  for (const { key, start, end } of keysInText(text, origin)) {
    written += text.slice(after, start) + shownRecordKey(key);
    after = end;
  }
  return written + text.slice(after);
}

// The key a word is, written as a note keeps it, when the word is a whole key or Fathom link.
export function keyOfWord(word: string, origin: string): string | undefined {
  const [found] = keysInText(word, origin);
  return found?.start === 0 && found.end === word.length
    ? shownRecordKey(found.key)
    : undefined;
}
