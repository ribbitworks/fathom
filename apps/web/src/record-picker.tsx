// SPDX-License-Identifier: Apache-2.0

// Linking records in a note or a message by their keys: typing # lists the records the writer is
// shown, by key or name, and the one picked goes in as its key; a whole key typed, or a Fathom link
// pasted, goes in as the key too, such as #FEATURE-9, which is how a note keeps a link to a record.

import {
  joinsKeyMark,
  keyKindName,
  keyOfWord,
  type RecordToLink,
  parseRecordKey,
  recordsFound,
  shownRecordKey,
  withKeysWritten,
} from "@fathom/shared";
import { Extension, InputRule } from "@tiptap/core";
import { Fragment, type Node, Slice } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import Suggestion from "@tiptap/suggestion";
import { OptionWords } from "./choice-picker.tsx";
import { KeyedName } from "./record-key.tsx";
import {
  insertPicked,
  type Offering,
  suggestionList,
} from "./suggestion-list.tsx";
import { suggestionPlace } from "./suggestion-place.ts";

const records: Offering<RecordToLink, RecordToLink> = {
  name: "Records",
  failed: "Records couldn't be listed.",
  idOf: (record) => shownRecordKey(record),
  wordsOf: (record) => (
    <OptionWords
      option={{ label: record.name, description: keyKindName(record.kind) }}
      name={<KeyedName record={record} name={record.name} />}
    />
  ),
  pickedAs: (record) => record,
  offersOnlyTyped: true,
  // A whole key picks only its own record, never another whose number starts with it.
  pickedUnseen: (listed, typed) => {
    const key = parseRecordKey(typed);
    return key === undefined
      ? listed[0]
      : listed.find((record) => shownRecordKey(record) === shownRecordKey(key));
  },
};

// A whole word, then the space typed after it; a line break typed isn't one, so Enter never rewrites
// the word before it.
const wordThenSpace = /(?:^|\s)(\S+)[ \u00a0]$/u;

// The pasted words with each Fathom link and key written as the key. Code is left as pasted, and so
// is a link's text, unless it is the Fathom link itself.
function keysPasted(content: Fragment, origin: string): Fragment {
  const nodes: Node[] = [];
  content.forEach((node) => {
    if (!node.isText) {
      nodes.push(node.copy(keysPasted(node.content, origin)));
      return;
    }
    const text = node.textContent;
    const link = node.marks.find((mark) => mark.type.name === "link");
    if (node.marks.some((mark) => mark.type.name === "code")) {
      nodes.push(node);
    } else if (link === undefined) {
      const written = withKeysWritten(text, origin);
      nodes.push(
        written === text ? node : node.type.schema.text(written, node.marks),
      );
    } else {
      const key = keyOfWord(text, origin);
      nodes.push(
        key !== undefined && text === link.attrs.href
          ? node.type.schema.text(key, link.removeFromSet(node.marks))
          : node,
      );
    }
  });
  return Fragment.from(nodes);
}

// The editor's links to records by key, for a writer at the address Fathom is open at. The records
// to link are read as # is typed, kept for a minute, and narrowed in the browser as each letter is
// typed.
export const recordKeysExtension = (
  origin: string,
  kept: () => Promise<readonly RecordToLink[]>,
) => {
  const listing = { failed: false };
  return Extension.create({
    name: "recordKeys",
    addInputRules: () => [
      new InputRule({
        find: wordThenSpace,
        handler: ({ state, range, match }) => {
          const [whole, word = ""] = match;
          const written = withKeysWritten(word, origin);
          if (written === word) return null;
          const from = range.from + whole.length - word.length - 1;
          state.tr.insertText(`${written} `, from, range.to);
        },
      }),
    ],
    addProseMirrorPlugins() {
      return [
        Suggestion<RecordToLink, RecordToLink>({
          editor: this.editor,
          char: "#",
          pluginKey: new PluginKey("record keys"),
          allowedPrefixes: null,
          minQueryLength: 1,
          allow: ({ state, range }) =>
            !joinsKeyMark(state.doc.textBetween(range.from - 1, range.from)),
          items: async ({ query }) => {
            try {
              const found = recordsFound(await kept(), query);
              listing.failed = false;
              return found;
            } catch {
              listing.failed = true;
              return [];
            }
          },
          ...suggestionPlace,
          render: suggestionList(records, listing),
          command: ({ editor, range, props }) => {
            insertPicked(editor, range, (marks) => ({
              type: "text",
              text: shownRecordKey(props),
              marks,
            }));
          },
        }),
        new Plugin({
          key: new PluginKey("records read on #"),
          props: {
            // Started on the # itself, so the read is done by the time the next letter is typed.
            handleTextInput: (view, from, _to, text) => {
              if (
                text === "#" &&
                !joinsKeyMark(view.state.doc.textBetween(from - 1, from))
              )
                kept().catch(() => undefined);
              return false;
            },
          },
        }),
        new Plugin({
          key: new PluginKey("pasted record links"),
          props: {
            transformPasted: (slice) =>
              new Slice(
                keysPasted(slice.content, origin),
                slice.openStart,
                slice.openEnd,
              ),
          },
        }),
      ];
    },
  });
};
