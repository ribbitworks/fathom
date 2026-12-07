// SPDX-License-Identifier: Apache-2.0

// Mentioning an account in a message: typing @ lists the accounts that read the discussion, by name
// with their role under it, narrowed as more is typed, and the one picked goes into the message as a
// mention, shown by the account's current name. Nothing is highlighted until something is typed, as
// in every picker, so Enter after a lone @ starts a new line.

import {
  type Mentionable,
  mentionableSchema,
  mentionLimits,
} from "@fathom/shared";
import { Paper, Text } from "@mantine/core";
import Mention, { type MentionNodeAttrs } from "@tiptap/extension-mention";
import { PluginKey } from "@tiptap/pm/state";
import {
  type JSONContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
  ReactRenderer,
} from "@tiptap/react";
import type {
  SuggestionKeyDownProps,
  SuggestionOptions,
  SuggestionProps,
} from "@tiptap/suggestion";
import { getJson } from "./api.ts";
import { OptionWords } from "./choice-picker.tsx";
import comboboxClasses from "./combobox.module.css";
import { MentionName } from "./mention-name.tsx";
import type { Subject } from "./discussions.ts";
import classes from "./mention-picker.module.css";

type Account = Mentionable["accounts"][number];

type Picked = MentionNodeAttrs;

// What the list draws: the accounts last listed, kept while the next are found, so the list doesn't
// empty on every letter typed.
interface Shown {
  id: string;
  accounts: Account[];
  highlighted: number | undefined;
  loading: boolean;
  failed: boolean;
  onPoint: (index: number) => void;
  onPick: (account: Account) => void;
}

const optionId = (list: string, index: number) => `${list}-${String(index)}`;

function MentionList({
  id,
  accounts,
  highlighted,
  loading,
  failed,
  onPoint,
  onPick,
}: Shown) {
  if (accounts.length === 0 && loading) return null;
  return (
    <Paper shadow="md" withBorder p={4} className={classes.list}>
      {failed || accounts.length === 0 ? (
        <Text size="sm" c="dimmed" px="sm" py={6}>
          {failed ? "Accounts couldn't be listed." : "No matches"}
        </Text>
      ) : (
        <div id={id} role="listbox" aria-label="Accounts">
          {accounts.map((account, index) => (
            <div
              key={account.id}
              id={optionId(id, index)}
              role="option"
              aria-selected={index === highlighted}
              data-combobox-selected={index === highlighted || undefined}
              className={[comboboxClasses.option, classes.option].join(" ")}
              onPointerEnter={() => {
                onPoint(index);
              }}
              // Keeps the cursor in the message as the account is picked.
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => {
                onPick(account);
              }}
            >
              <OptionWords
                option={{ label: account.name, description: account.role }}
              />
            </div>
          ))}
        </div>
      )}
    </Paper>
  );
}

const steps: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

let listsMade = 0;

// The list as the editor's suggestion draws it. Its keys are answered here, not by the list, so a
// key pressed before the list is drawn is still answered, and Enter or Tab pressed while the
// accounts for what was typed are still coming picks the first of them once they come.
function listRenderer(listing: { failed: boolean }) {
  return () => {
    listsMade += 1;
    const id = `mention-list-${String(listsMade)}`;
    let latest: SuggestionProps<Account, Picked>;
    let accounts: Account[] = [];
    let highlighted: number | undefined;
    // What was typed when Enter or Tab was pressed before its accounts came, if it still waits.
    let pickWhenListed: string | undefined;
    let list: ReactRenderer<unknown, Shown>;
    let unmount: () => void;
    const pick = (account: Account) => {
      latest.command({ id: account.id, label: account.name });
    };
    const shown = (): Shown => ({
      id,
      accounts,
      highlighted,
      loading: latest.loading,
      failed: listing.failed && !latest.loading,
      onPoint: (index) => {
        highlighted = index;
        draw();
      },
      onPick: pick,
    });
    // The message's editor names the list and the account highlighted, for screen readers.
    const draw = () => {
      list.updateProps(shown());
      const editing = latest.editor.view.dom;
      editing.setAttribute("aria-controls", id);
      if (highlighted === undefined) {
        editing.removeAttribute("aria-activedescendant");
      } else {
        editing.setAttribute(
          "aria-activedescendant",
          optionId(id, highlighted),
        );
      }
    };
    const take = (props: SuggestionProps<Account, Picked>) => {
      latest = props;
      // Typing on drops a pick still waiting, so it never lands on other words.
      if (pickWhenListed !== props.query) pickWhenListed = undefined;
      if (props.loading || props.items === accounts) return;
      accounts = props.items;
      highlighted = props.query === "" ? undefined : 0;
      const first = accounts[0];
      if (pickWhenListed !== undefined && first !== undefined) {
        // Picked once the editor has finished drawing what was typed.
        queueMicrotask(() => {
          pick(first);
        });
      }
      pickWhenListed = undefined;
    };
    return {
      onStart: (props: SuggestionProps<Account, Picked>) => {
        take(props);
        list = new ReactRenderer(MentionList, {
          props: shown(),
          editor: props.editor,
          className: String(classes.layer),
        });
        unmount = props.mount(list.element);
        draw();
      },
      onUpdate: (props: SuggestionProps<Account, Picked>) => {
        take(props);
        draw();
      },
      onKeyDown: ({ event }: SuggestionKeyDownProps) => {
        const step = steps[event.key];
        if (step !== undefined) {
          if (accounts.length === 0) return false;
          const from = highlighted ?? (step > 0 ? -1 : accounts.length);
          highlighted = (from + step + accounts.length) % accounts.length;
          draw();
          return true;
        }
        if (event.key !== "Enter" && event.key !== "Tab") return false;
        if (latest.loading && latest.query !== "") {
          pickWhenListed = latest.query;
          return true;
        }
        const account =
          highlighted === undefined ? undefined : accounts.at(highlighted);
        if (account === undefined) return false;
        pick(account);
        return true;
      },
      onExit: () => {
        pickWhenListed = undefined;
        unmount();
        list.destroy();
        latest.editor.view.dom.removeAttribute("aria-controls");
        latest.editor.view.dom.removeAttribute("aria-activedescendant");
      },
    };
  };
}

const accountsFor = async (
  subject: Subject,
  typed: string,
  signal: AbortSignal,
) =>
  (
    await getJson(
      `/api/discussions/${subject.kind}/${encodeURIComponent(subject.id)}/mentionable?q=${encodeURIComponent(typed.slice(0, mentionLimits.typed))}`,
      mentionableSchema,
      signal,
    )
  ).accounts;

// Letters, digits and the marks of an email address, after which an @ is part of an address, not a
// mention. Words in scripts written without spaces may come straight before one.
const addressBefore = /[\w.%+-]$/u;

// Waits this long after the last letter typed before asking for the accounts, in milliseconds.
const typingPause = 100;

// The editor's mentions of accounts in the discussion about the subject, each shown by the account's
// current name, never the words it was written with. A full-width ＠, which some input methods type,
// mentions too.
export function mentionExtension(subject: Subject) {
  const listing = { failed: false };
  const items = async ({
    query,
    signal,
  }: {
    query: string;
    signal: AbortSignal;
  }) => {
    try {
      const accounts = await accountsFor(subject, query, signal);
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
    debounce: typingPause,
    items,
    render: listRenderer(listing),
    // As the extension's own, but the mention and the space after it keep the marks being typed, such
    // as bold, so the words after it keep them too.
    command: ({ editor, range, props }) => {
      const { state } = editor;
      const marks = (
        state.storedMarks ?? state.doc.resolve(range.to).marks()
      ).map(
        (mark) => mark.toJSON() as NonNullable<JSONContent["marks"]>[number],
      );
      if (state.selection.$to.nodeAfter?.text?.startsWith(" ") === true) {
        range.to += 1;
      }
      editor
        .chain()
        .focus()
        .insertContentAt(range, [
          {
            type: Mention.name,
            attrs: { ...props, mentionSuggestionChar: char },
            marks,
          },
          { type: "text", text: " ", marks },
        ])
        .run();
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
