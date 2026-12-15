// SPDX-License-Identifier: Apache-2.0

// Names, such as a column's, marked in a sentence so the screen sets them apart, whether the server
// or the screen wrote it. The marks are Unicode's isolates, which also keep a name in another
// script from reordering the words around it, and show as nothing where a sentence is read plain.

import { plainTextOf } from "./text.ts";

const opens = String.fromCodePoint(0x20_68);
const closes = String.fromCodePoint(0x20_69);

// The name as plain text, so no mark of its own can end it early or turn the words after it around.
export const named = (name: unknown): string =>
  `${opens}${plainTextOf(String(name))}${closes}`;

export type NamedPart = string | { name: string };

const withoutMarks = (words: string) =>
  words.replaceAll(opens, "").replaceAll(closes, "");

// A mark without its pair, or a name nothing was given for, is dropped, leaving the words around it,
// which keep every other character they have.
export function namesIn(words: string): NamedPart[] {
  const parts: NamedPart[] = [];
  const add = (part: NamedPart) => {
    const last = parts.at(-1);
    if (typeof part === "string" && typeof last === "string") {
      parts[parts.length - 1] = last + part;
    } else if (part !== "" && (typeof part === "string" || part.name !== "")) {
      parts.push(part);
    }
  };
  let at = 0;
  while (at < words.length) {
    const start = words.indexOf(opens, at);
    const end = start === -1 ? -1 : words.indexOf(closes, start);
    if (end === -1) {
      add(withoutMarks(words.slice(at)));
      break;
    }
    add(withoutMarks(words.slice(at, start)));
    add({ name: plainTextOf(words.slice(start + 1, end)) });
    at = end + 1;
  }
  return parts;
}
