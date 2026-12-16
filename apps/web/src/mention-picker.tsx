// SPDX-License-Identifier: Apache-2.0

// Mentioning an account in a message: typing @ lists the accounts that read the discussion, by name
// with their role under it, narrowed as more is typed, and the one picked goes into the message as a
// mention, shown by the account's current name.

import { type Mentionable, mentionLimits, startsAWord } from "@fathom/shared";
import Mention, { type MentionNodeAttrs } from "@tiptap/extension-mention";
import { PluginKey } from "@tiptap/pm/state";
import {
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import type { SuggestionOptions } from "@tiptap/suggestion";
import { OptionWords } from "./choice-picker.tsx";
import { MentionName } from "./mention-name.tsx";
import type { Subject } from "./discussions.ts";
import {
  insertPicked,
  type Offering,
  suggestionList,
} from "./suggestion-list.tsx";
import { suggestionPlace } from "./suggestion-place.ts";

export type Account = Mentionable["accounts"][number];

type Picked = MentionNodeAttrs;

const accounts: Offering<Account, Picked> = {
  name: "Accounts",
  failed: "Accounts couldn't be listed.",
  idOf: (account) => account.id,
  wordsOf: (account) => (
    <OptionWords option={{ label: account.name, description: account.role }} />
  ),
  pickedAs: (account) => ({ id: account.id, label: account.name }),
  offersOnlyTyped: false,
  pickedUnseen: (listed) => listed[0],
};

// Letters, digits and the marks of an email address, after which an @ is part of an address, not a
// mention. Words in scripts written without spaces may come straight before one.
const addressBefore = /[\w.%+-]$/u;

// The editor's mentions of accounts in the discussion about the subject, each shown by the account's
// current name, never the words it was written with. A full-width ＠, which some input methods type,
// mentions too. The accounts are those kept for the discussion, narrowed by name as each letter is
// typed, and read only while none are kept, such as after a failed read.
export function mentionExtension(
  subject: Subject,
  kept: () => Promise<readonly Account[]>,
) {
  const listing = { failed: false };
  const items = async ({ query }: { query: string }) => {
    try {
      const accounts = (await kept())
        .filter(({ name }) => startsAWord(name, query))
        .slice(0, mentionLimits.offered);
      listing.failed = false;
      return accounts;
    } catch {
      listing.failed = true;
      return [];
    }
  };
  const suggestion = (
    char: string,
  ): Omit<SuggestionOptions<Account, Picked>, "editor"> => ({
    char,
    pluginKey: new PluginKey(`mention ${char}`),
    allowedPrefixes: null,
    allow: ({ state, range }) =>
      !addressBefore.test(state.doc.textBetween(range.from - 1, range.from)),
    items,
    ...suggestionPlace,
    render: suggestionList(accounts, listing),
    command: ({ editor, range, props }) => {
      insertPicked(editor, range, (marks) => ({
        type: Mention.name,
        attrs: { ...props, mentionSuggestionChar: char },
        marks,
      }));
    },
  });
  function Mentioned({ node }: ReactNodeViewProps) {
    return (
      <NodeViewWrapper as="span">
        <MentionName subject={subject} account={String(node.attrs.id)} />
      </NodeViewWrapper>
    );
  }
  return Mention.extend({
    addNodeView: () => ReactNodeViewRenderer(Mentioned, { as: "span" }),
  }).configure({ suggestions: [suggestion("@"), suggestion("＠")] });
}
