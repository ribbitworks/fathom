// SPDX-License-Identifier: Apache-2.0

// Plain text, as Fathom keeps names and a link's text: without control characters or the marks that
// change which way text runs, which could make what is shown beside it read as something else. Other
// format characters, such as those joining emoji, are left alone.

import { z } from "zod";
import { tooLong } from "./refusal-words.ts";

// Global, so plainTextOf takes out every one; search and replace never keep its place between calls.
const notPlain = /[\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;

export const isPlainText = (text: string): boolean => text.search(notPlain) < 0;

// The refusal of text that isn't plain, under its field.
export const plainTextNeeded = "Plain text needed, without hidden characters";

// A name as Fathom keeps it: given, at most so long once trimmed, and plain, so no hidden character
// turns the words after it round wherever it is named.
export const plainName = (maximum: number, tooLongWords = tooLong("Name")) =>
  z
    .string()
    .trim()
    .min(1)
    .max(maximum, tooLongWords)
    .refine(isPlainText, plainTextNeeded);

// The text with every character plain text never holds taken out.
export const plainTextOf = (text: string): string => text.replace(notPlain, "");

// Text starting with a capital letter, as a sentence does.
export const capitalized = (text: string): string =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

// Orders records by their names, ignoring letter case.
export const byName = (
  first: { name: string },
  second: { name: string },
): number =>
  first.name.localeCompare(second.name, undefined, { sensitivity: "base" });
