// SPDX-License-Identifier: Apache-2.0

// Mentioning an account in a message: typing @ lists the accounts that read the discussion, by name
// with their role under it, narrowed as more is typed, and the one picked goes into the message as a
// mention. Nothing is highlighted until something is typed, as in every picker, so Enter after a
// lone @ starts a new line.

import {
  type Mentionable,
  mentionableSchema,
  mentionLimits,
} from "@fathom/shared";
import { Paper, Text } from "@mantine/core";
import Mention from "@tiptap/extension-mention";
import { ReactRenderer } from "@tiptap/react";
import type {
  SuggestionKeyDownProps,
  SuggestionProps,
} from "@tiptap/suggestion";
import { type Ref, useImperativeHandle, useState } from "react";
import { getJson } from "./api.ts";
import { OptionWords } from "./choice-picker.tsx";
import comboboxClasses from "./combobox.module.css";
import nameClasses from "./mention-name.module.css";
import classes from "./mention-picker.module.css";
import type { Subject } from "./mention-names.ts";

type Account = Mentionable["accounts"][number];

type Picked = { id: string; label: string };

type ListProps = SuggestionProps<Account, Picked>;

interface ListKeys {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

function MentionList({
  items,
  query,
  loading,
  command,
  ref,
}: ListProps & { ref?: Ref<ListKeys> }) {
  const first = query === "" ? undefined : 0;
  // The option the keyboard or pointer is on, kept with the list it belongs to, so a new list starts
  // from its own first match.
  const [chosen, setChosen] = useState<{
    on: number | undefined;
    of: Account[];
  }>({ on: first, of: items });
  const highlighted = chosen.of === items ? chosen.on : first;
  const highlight = (on: number) => {
    setChosen({ on, of: items });
  };
  const pick = (account: Account) => {
    command({ id: account.id, label: account.name });
  };
  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      const step = steps[event.key];
      if (step !== undefined && items.length > 0) {
        const from = highlighted ?? (step > 0 ? -1 : items.length);
        highlight((from + step + items.length) % items.length);
        return true;
      }
      const account =
        highlighted === undefined ? undefined : items.at(highlighted);
      if (
        (event.key === "Enter" || event.key === "Tab") &&
        account !== undefined
      ) {
        pick(account);
        return true;
      }
      return false;
    },
  }));
  return (
    <Paper shadow="md" withBorder p={4} className={classes.list}>
      {items.length === 0 ? (
        !loading && (
          <Text size="sm" c="dimmed" px="sm" py={6}>
            No matches
          </Text>
        )
      ) : (
        <div role="listbox" aria-label="Accounts">
          {items.map((account, index) => (
            <div
              key={account.id}
              role="option"
              aria-selected={index === highlighted}
              data-combobox-selected={index === highlighted || undefined}
              className={[comboboxClasses.option, classes.option].join(" ")}
              onPointerEnter={() => {
                highlight(index);
              }}
              // Keeps the cursor in the message as the account is picked.
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => {
                pick(account);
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

const accountsFor = async (subject: Subject, typed: string) =>
  (
    await getJson(
      `/api/discussions/${subject.kind}/${encodeURIComponent(subject.id)}/mentionable?q=${encodeURIComponent(typed.slice(0, mentionLimits.typed))}`,
      mentionableSchema,
    )
  ).accounts;

// The editor's mentions of accounts in the discussion about the subject.
export const mentionExtension = (subject: Subject) =>
  Mention.configure({
    HTMLAttributes: { class: nameClasses.mention },
    suggestion: {
      char: "@",
      // A list that can't load is no list, and the @ stays as typed.
      items: async ({ query }) =>
        accountsFor(subject, query).catch(() => [] as Account[]),
      render: () => {
        // Made as the list opens, before any key or update reaches it.
        let list: ReactRenderer<ListKeys, ListProps>;
        let unmount: () => void;
        return {
          onStart: (props: ListProps) => {
            list = new ReactRenderer(MentionList, {
              props,
              editor: props.editor,
            });
            unmount = props.mount(list.element);
          },
          onUpdate: (props: ListProps) => {
            list.updateProps(props);
          },
          // The editor draws the list as it is made, so its keys are there from the first.
          onKeyDown: ({ event }: SuggestionKeyDownProps) =>
            (list.ref as ListKeys).onKeyDown(event),
          onExit: () => {
            unmount();
            list.destroy();
          },
        };
      },
    },
  });
