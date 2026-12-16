// SPDX-License-Identifier: Apache-2.0

// The list a character typed in the editor opens, such as @ for accounts or # for records.

import { Paper, Text } from "@mantine/core";
import type { Range } from "@tiptap/core";
import { type Editor, type JSONContent, ReactRenderer } from "@tiptap/react";
import type {
  SuggestionKeyDownProps,
  SuggestionProps,
} from "@tiptap/suggestion";
import type { ReactNode } from "react";
import comboboxClasses from "./combobox.module.css";
import { wholeInView } from "./focus.ts";
import classes from "./suggestion-list.module.css";

// What a list offers, and how each of its options is drawn and picked.
export interface Offering<Item, Picked> {
  // The list's name, read aloud, such as Accounts.
  name: string;
  failed: string;
  idOf: (item: Item) => string;
  wordsOf: (item: Item) => ReactNode;
  pickedAs: (item: Item) => Picked;
  // Whether it offers only once something is typed after the character, so the character alone
  // shows nothing.
  offersOnlyTyped: boolean;
  // What Enter or Tab, pressed before the options came, picks once they come.
  pickedUnseen: (items: readonly Item[], typed: string) => Item | undefined;
}

// What the list draws: the options last listed, kept while the next are found, so the list doesn't
// empty on every letter typed.
interface Shown<Item> {
  id: string;
  offering: Offering<Item, unknown>;
  items: Item[];
  highlighted: number | undefined;
  untyped: boolean;
  loading: boolean;
  failed: boolean;
  onPoint: (index: number) => void;
  onPick: (item: Item) => void;
}

const optionId = (list: string, index: number) => `${list}-${String(index)}`;

function SuggestionList<Item>({
  id,
  offering,
  items,
  highlighted,
  untyped,
  loading,
  failed,
  onPoint,
  onPick,
}: Shown<Item>) {
  if (
    items.length === 0 &&
    !failed &&
    (loading || (untyped && offering.offersOnlyTyped))
  ) {
    return null;
  }
  return (
    <Paper shadow="md" withBorder p={4} className={classes.list}>
      {failed || items.length === 0 ? (
        <Text size="sm" c="dimmed" px="sm" py={6}>
          {failed ? offering.failed : "No matches"}
        </Text>
      ) : (
        <div id={id} role="listbox" aria-label={offering.name}>
          {items.map((item, index) => (
            <div
              key={offering.idOf(item)}
              id={optionId(id, index)}
              role="option"
              aria-selected={index === highlighted}
              data-combobox-selected={index === highlighted || undefined}
              className={[comboboxClasses.option, classes.option].join(" ")}
              // Only as the pointer moves, not as the list opens or scrolls under it.
              onPointerMove={() => {
                if (index !== highlighted) onPoint(index);
              }}
              // Keeps the cursor in the words as the option is picked.
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => {
                onPick(item);
              }}
            >
              {offering.wordsOf(item)}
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
// key pressed before the list is drawn is still answered, and Enter or Tab pressed while the options
// for what was typed are still coming picks the first of them once they come.
export function suggestionList<Item, Picked>(
  offering: Offering<Item, Picked>,
  listing: { failed: boolean },
) {
  return () => {
    listsMade += 1;
    const id = `suggestion-list-${String(listsMade)}`;
    let latest: SuggestionProps<Item, Picked>;
    let items: Item[] = [];
    let highlighted: number | undefined;
    // What was typed when Enter or Tab was pressed before its options came, if it still waits.
    let pickWhenListed: string | undefined;
    let list: ReactRenderer<unknown, Shown<Item>>;
    let unmount: () => void;
    const pick = (item: Item) => {
      latest.command(offering.pickedAs(item));
    };
    const shown = (): Shown<Item> => ({
      id,
      offering,
      items,
      highlighted,
      untyped: latest.query === "",
      loading: latest.loading,
      failed: listing.failed && !latest.loading,
      onPoint: (index) => {
        highlighted = index;
        draw();
      },
      onPick: pick,
    });
    // The editor names the list and the option highlighted, for screen readers.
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
    const take = (props: SuggestionProps<Item, Picked>) => {
      latest = props;
      // Typing on drops a pick still waiting, so it never lands on other words.
      if (pickWhenListed !== props.query) pickWhenListed = undefined;
      if (props.loading || props.items === items) return;
      items = props.items;
      highlighted = props.query === "" ? undefined : 0;
      const unseen =
        pickWhenListed === undefined
          ? undefined
          : offering.pickedUnseen(items, pickWhenListed);
      if (unseen !== undefined) {
        // Picked once the editor has finished drawing what was typed.
        queueMicrotask(() => {
          pick(unseen);
        });
      }
      pickWhenListed = undefined;
    };
    return {
      onStart: (props: SuggestionProps<Item, Picked>) => {
        take(props);
        list = new ReactRenderer(SuggestionList<Item>, {
          props: shown(),
          editor: props.editor,
          className: String(classes.layer),
        });
        unmount = props.mount(list.element);
        draw();
      },
      onUpdate: (props: SuggestionProps<Item, Picked>) => {
        take(props);
        draw();
      },
      onKeyDown: ({ event }: SuggestionKeyDownProps) => {
        const step = steps[event.key];
        if (step !== undefined) {
          if (items.length === 0) return false;
          const from = highlighted ?? (step > 0 ? -1 : items.length);
          highlighted = (from + step + items.length) % items.length;
          draw();
          wholeInView(document.getElementById(optionId(id, highlighted)));
          return true;
        }
        if (event.key !== "Enter" && event.key !== "Tab") return false;
        if (latest.loading && latest.query !== "") {
          pickWhenListed = latest.query;
          return true;
        }
        const item =
          highlighted === undefined ? undefined : items.at(highlighted);
        if (item === undefined) return false;
        pick(item);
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

type Mark = NonNullable<JSONContent["marks"]>[number];

// Puts what was picked in place of the character and what was typed after it, followed by a space,
// both keeping the marks being typed, such as bold, so the words after them keep them too.
export function insertPicked(
  editor: Editor,
  range: Range,
  picked: (marks: Mark[]) => JSONContent,
): void {
  const { state } = editor;
  const marks = (state.storedMarks ?? state.doc.resolve(range.to).marks()).map(
    (mark) => mark.toJSON() as Mark,
  );
  const to =
    state.selection.$to.nodeAfter?.text?.startsWith(" ") === true
      ? range.to + 1
      : range.to;
  editor
    .chain()
    .focus()
    .insertContentAt({ from: range.from, to }, [
      picked(marks),
      { type: "text", text: " ", marks },
    ])
    .run();
}
