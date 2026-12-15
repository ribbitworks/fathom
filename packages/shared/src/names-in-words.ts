// SPDX-License-Identifier: Apache-2.0

// Names, such as a column's, marked in a sentence so the screen sets them apart, whether the server
// or the screen wrote it. The marks are Unicode's isolates, which also keep a name in another
// script from reordering the words around it, and show as nothing where a sentence is read plain.

const opens = String.fromCodePoint(0x20_68);
const closes = String.fromCodePoint(0x20_69);

export const nameMarks = { opens, closes };

export const named = (name: unknown): string =>
  `${opens}${String(name).replaceAll(opens, "").replaceAll(closes, "")}${closes}`;

// A sentence's words and the names marked in it, in order; a mark without its pair is dropped.
export type NamedPart = string | { name: string };

export function namesIn(words: string): NamedPart[] {
  const parts: NamedPart[] = [];
  let plain = "";
  let at = 0;
  while (at < words.length) {
    const start = words.indexOf(opens, at);
    const end = start === -1 ? -1 : words.indexOf(closes, start);
    if (end === -1) {
      plain += words.slice(at).replaceAll(opens, "").replaceAll(closes, "");
      break;
    }
    plain += words.slice(at, start).replaceAll(closes, "");
    if (plain !== "") parts.push(plain);
    plain = "";
    parts.push({ name: words.slice(start + 1, end) });
    at = end + 1;
  }
  if (plain !== "") parts.push(plain);
  return parts;
}

// The words as read, without the marks, such as for a field's accessible description.
export const plainWords = (words: string): string =>
  namesIn(words)
    .map((part) => (typeof part === "string" ? part : part.name))
    .join("");
