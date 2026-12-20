// SPDX-License-Identifier: Apache-2.0

// What notes allow, as the browser holds it: the formats the note editor loads, so typing or pasting
// can make nothing else, and what the sanitiser lets through to the screen. Both follow the shared
// note format, which the server checks every note against.

import {
  headingLevels,
  isMarkdownFile,
  isNoteColour,
  noteAddress,
  noteColours,
  webAddress,
} from "@fathom/shared";
import { getTaskListExtension } from "@mantine/tiptap";
import {
  Extension,
  Mark,
  mergeAttributes,
  wrappingInputRule,
} from "@tiptap/core";
import Bold from "@tiptap/extension-bold";
import Code from "@tiptap/extension-code";
import Document from "@tiptap/extension-document";
import HardBreak from "@tiptap/extension-hard-break";
import Heading from "@tiptap/extension-heading";
import Italic from "@tiptap/extension-italic";
import Link from "@tiptap/extension-link";
import {
  BulletList,
  ListItem,
  ListKeymap,
  OrderedList,
  orderedListInputRegex,
  TaskItem,
  TaskList,
} from "@tiptap/extension-list";
import Paragraph from "@tiptap/extension-paragraph";
import Strike from "@tiptap/extension-strike";
import TextNode from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import { Plugin } from "@tiptap/pm/state";
import type { Options } from "rehype-sanitize";
import { fathomLinkOf } from "./record-links.ts";

// The text shade of a palette colour, readable in light and dark mode alike.
export const colourText = (colour: string) =>
  `var(--mantine-color-${colour}-text)`;

// Text coloured from the palette, kept as the one tag notes allow for it. Pasted text keeps a
// colour only when it is the palette's.
const NoteColourMark = Mark.create({
  name: "colour",
  addAttributes() {
    return {
      colour: {
        parseHTML: (element) => element.getAttribute("data-colour"),
        renderHTML: (attributes: { colour: string }) => ({
          "data-colour": attributes.colour,
          style: `color: ${colourText(attributes.colour)}`,
        }),
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: "span[data-colour]",
        getAttrs: (element) =>
          isNoteColour(element.getAttribute("data-colour")) ? null : false,
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },
});

// A numbered list always counts from 1 in plain numbers, as notes keep it, whatever number or
// style it is typed or pasted with.
const NoteOrderedList = OrderedList.extend({
  addAttributes: () => ({
    start: { default: 1, parseHTML: () => 1, renderHTML: () => ({}) },
  }),
  addInputRules() {
    return [
      wrappingInputRule({ find: orderedListInputRegex, type: this.type }),
    ];
  },
});

// What stands between a pasted table's cells, which notes have no table to hold.
export const pastedCellGap = " | ";

// The blocks a pasted table's cell may hold, a table within it among them once made lines, kept as
// their words in its row's line.
const cellBlocks = "p, div, h1, h2, h3, h4, h5, h6, ul, ol, li";

// A table pasted keeps each row as a line, its cells apart, where the editor would run every cell's
// words together.
export function pastedTablesAsLines(html: string): string {
  const pasted = new DOMParser().parseFromString(html, "text/html");
  // Innermost first, so a table within a cell is made lines before its cell's row is.
  const tables = [...pasted.body.querySelectorAll("table")].reverse();
  if (tables.length === 0) return html;
  for (const table of tables) {
    const lines = [...table.rows].map((row) => {
      const line = pasted.createElement("p");
      [...row.cells].forEach((cell, place) => {
        for (const block of [...cell.querySelectorAll(cellBlocks)].reverse()) {
          const apart = block.nextSibling === null ? [] : [" "];
          block.replaceWith(...block.childNodes, ...apart);
        }
        if (place > 0) line.append(pastedCellGap);
        line.append(...cell.childNodes);
      });
      return line;
    });
    table.replaceWith(...lines);
  }
  return pasted.body.innerHTML;
}

const PastedTables = Extension.create({
  name: "pastedTables",
  addProseMirrorPlugins: () => [
    new Plugin({ props: { transformPastedHTML: pastedTablesAsLines } }),
  ],
});

// A list item holds paragraphs and lists, never headings.
const itemContent =
  "paragraph (paragraph | bulletList | orderedList | taskList)*";

// Only the formats notes allow, and links only to web addresses and Help pages.
export const noteExtensions = [
  Document,
  Paragraph,
  TextNode,
  HardBreak,
  // Deeper headings, as pasted, become the deepest a note has.
  Heading.configure({ levels: [...headingLevels] }).extend({
    parseHTML: () =>
      [1, 2, 3, 4, 5, 6].map((level) => ({
        tag: `h${String(level)}`,
        attrs: { level: Math.min(level, headingLevels.length) },
      })),
  }),
  Bold,
  Italic,
  Strike,
  Code,
  BulletList,
  NoteOrderedList,
  ListItem.extend({ content: itemContent }),
  getTaskListExtension(TaskList),
  TaskItem.configure({ nested: true }).extend({ content: itemContent }),
  ListKeymap,
  UndoRedo,
  NoteColourMark,
  PastedTables,
  Link.configure({
    openOnClick: false,
    autolink: true,
    protocols: [],
    isAllowedUri: (address) => noteAddress(address) !== null,
    // A Help page's file name typed or pasted, such as lists.md, is never made a link to the .md
    // domain; a link to a Help page is set with the link button. A Fathom link typed becomes its
    // key instead.
    shouldAutoLink: (text) =>
      !isMarkdownFile(text) &&
      webAddress(text) !== null &&
      fathomLinkOf(text) === undefined,
  }),
];

// What sanitising lets through to the screen: the elements and attributes notes make, and links
// only to web addresses and, with no scheme, Help pages.
export const shownOnly: Options = {
  tagNames: [
    "p",
    "h1",
    "h2",
    "h3",
    "br",
    "strong",
    "em",
    "del",
    "code",
    "a",
    "ul",
    "ol",
    "li",
    "input",
    "span",
  ],
  attributes: {
    a: ["href"],
    span: [["dataColour", ...noteColours]],
    // Checkboxes, which only show whether they are ticked.
    input: [["type", "checkbox"], ["disabled", true], "checked"],
    ul: [["className", "contains-task-list"]],
    li: [["className", "task-list-item"]],
  },
  protocols: { href: ["http", "https"] },
  strip: ["script", "style"],
};

// What a message lets through besides: its mentions' links to accounts.
export const mentionsShown: Options = {
  ...shownOnly,
  protocols: { href: ["http", "https", "mention"] },
};

// A link's address as shown: only a web address or a Help page, as the server keeps them, never any
// other relative address, which sanitising alone would let through.
export const shownAddress = (address: string): string =>
  noteAddress(address) === address ? address : "";
