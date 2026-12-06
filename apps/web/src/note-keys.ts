// SPDX-License-Identifier: Apache-2.0

// Marking the keys in a note's words, and its links' paths to records, so each can be drawn as the
// record it names. Run after the note is sanitised, which would otherwise take the marks off.

import { keysInText, recordKey } from "@fathom/shared";
import type { ExtraProps } from "react-markdown";
import type rehypeSlug from "rehype-slug";

type ShownElement = NonNullable<ExtraProps["node"]>;
type ShownContent = ShownElement["children"][number];
// A whole note, as every step after the Markdown is read takes it.
type ShownNote = Parameters<ReturnType<typeof rehypeSlug>>[0];

// A link's words, and code, are left as typed.
const keptAsTyped = new Set(["a", "code", "pre"]);

function marked(words: string, origin: string): ShownContent[] {
  const found = keysInText(words, origin);
  if (found.length === 0) return [{ type: "text", value: words }];
  const parts: ShownContent[] = [];
  let after = 0;
  for (const { key, start, end } of found) {
    if (start > after) {
      parts.push({ type: "text", value: words.slice(after, start) });
    }
    // Drawn by its key, in data-record-key.
    parts.push({
      type: "element",
      tagName: "span",
      properties: { dataRecordKey: recordKey(key) },
      children: [{ type: "text", value: words.slice(start, end) }],
    });
    after = end;
  }
  if (after < words.length) {
    parts.push({ type: "text", value: words.slice(after) });
  }
  return parts;
}

function markIn(element: ShownElement, origin: string): void {
  if (keptAsTyped.has(element.tagName)) return;
  element.children = element.children.flatMap((child) => {
    if (child.type === "text") return marked(child.value, origin);
    if (child.type === "element") markIn(child, origin);
    return [child];
  });
}

// Words lie only inside the note's paragraphs, lists and headings, never between them.
export const rehypeRecordKeys =
  ({ origin }: { origin: string }) =>
  (note: ShownNote): void => {
    for (const child of note.children) {
      if (child.type === "element") markIn(child, origin);
    }
  };
