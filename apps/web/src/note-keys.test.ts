// SPDX-License-Identifier: Apache-2.0

// Tests for marking the keys in a note's words: each in a mark of its own, and none in code, a
// link's words or anything but words.

import { describe, expect, it } from "vitest";
import { rehypeRecordKeys } from "./note-keys.ts";

const origin = "https://fathom.example.test";

type Note = Parameters<ReturnType<typeof rehypeRecordKeys>>[0];

const text = (value: string) => ({ type: "text" as const, value });
const element = (tagName: string, children: unknown[]) => ({
  type: "element" as const,
  tagName,
  properties: {},
  children,
});

const marked = (note: Note) => {
  rehypeRecordKeys({ origin })(note);
  return note;
};

describe("marking keys in a note", () => {
  it("marks each key in a paragraph's words, keeping the words around it", () => {
    const note = marked({
      type: "root",
      children: [element("p", [text("See #FEATURE-9 now")])],
    } as Note);
    expect(note.children[0]).toEqual(
      element("p", [
        text("See "),
        {
          type: "element",
          tagName: "span",
          properties: { dataRecordKey: "FEATURE-9" },
          children: [text("#FEATURE-9")],
        },
        text(" now"),
      ]),
    );
  });

  it("leaves code, a link's words, comments and words between blocks as they are", () => {
    const kept = [
      element("pre", [element("code", [text("#FEATURE-9")])]),
      element("p", [
        element("a", [text("#FEATURE-9")]),
        { type: "comment", value: "#FEATURE-9" },
      ]),
      text("#FEATURE-9"),
    ];
    const note = marked({
      type: "root",
      children: structuredClone(kept),
    } as Note);
    expect(note.children).toEqual(kept);
  });
});
