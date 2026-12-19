// SPDX-License-Identifier: Apache-2.0

// One month's allocation lines edited in place, over their cell: a share typed on a line, a line
// ended with Delete, and a line added from the empty line's choices; or lines only ended, in a month
// or for a holder that takes no others.

import { allocationPercentages, byKey } from "@fathom/shared";
import { Popover, VisuallyHidden } from "@mantine/core";
import {
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { ColouredName } from "./colour-swatch.tsx";
import comboboxClasses from "./combobox.module.css";
import {
  type Finish,
  type Option,
  OptionWords,
  useTypedBeforeFocus,
} from "./choice-picker.tsx";
import { composingWord } from "./composing.ts";
import { focusAsDrawn } from "./editor-focus.ts";
import { matchingGroups } from "./matching-options.ts";
import styles from "./month-lines-editor.module.css";

// A line as the month has it: what it names, and its share.
export interface MonthLine {
  key: string;
  name: string;
  colour?: string | null | undefined;
  percentage: number;
  // Why the line can only be ended, where the server refuses any other share for it.
  endsOnly?: string | undefined;
}

// A choice for the empty line, under its heading, such as Features or People.
export interface LineChoice extends Option {
  group: string;
  // Found by its name alone, as a person is, whose description only gives the month's share, which
  // every person's has.
  namedOnly?: true;
}

// A line changed in the editor: its new share, or none where it ends from the month.
export interface LineChange {
  key: string;
  percentage: number | null;
}

export interface Edited {
  key: string;
  name: string;
  colour?: string | null | undefined;
  endsOnly?: string | undefined;
  // As the month had it; none for a line added here.
  before: number | null;
  // None for a line ended here.
  percentage: number | null;
}

// A share added from the empty line starts whole, digits typed on it changing it.
const addedShare = 100;

// Digits typed within this long of each other make one share, such as 1, 0, 0 for 100%.
const digitsPause = 1000;

// The share whose digits start with those typed: 5 for 50%, 2 for 25%, 1 for 10%, and 100 for 100%.
export function shareTyped(digits: string): number | undefined {
  return allocationPercentages.find((share) =>
    String(share).startsWith(digits),
  );
}

// The changes the lines make: each share changed, each line ended, and each line added and kept.
export function lineChanges(lines: readonly Edited[]): LineChange[] {
  return lines
    .filter(
      ({ before, percentage }) =>
        before !== percentage && !(before === null && percentage === null),
    )
    .map(({ key, percentage }) => ({ key, percentage }));
}

// The editor flips above its cell, or moves along, to stay on screen, and is held to the height
// left, scrolling inside itself.
const editorPlacing: NonNullable<
  ComponentProps<typeof Popover>["middlewares"]
> = {
  flip: true,
  shift: true,
  size: {
    apply: ({ availableHeight, elements }) => {
      elements.floating.style.maxHeight = `${String(availableHeight)}px`;
    },
  },
};

const keepFocus = (event: MouseEvent) => {
  event.preventDefault();
};

export function MonthLinesEditor({
  id,
  title,
  adds,
  lines,
  choices,
  typed: opened,
  endsOnly,
  under,
  onDone,
  onCancel,
}: {
  id: string;
  // What the month is, such as Offline Sync, Jan 2027.
  title: string;
  // The empty line's placeholder, such as Add work.
  adds: string;
  lines: readonly MonthLine[];
  // What the empty line may add, those the month already has left out.
  choices: readonly LineChoice[];
  // What was typed to open the editor: digits are the first line's share, else the empty line's
  // search.
  typed: string;
  // Why the lines can only be ended, said in the empty line's place; undefined where they can also
  // be added and their shares changed.
  endsOnly?: string | undefined;
  // What the cell shows, kept under the editor so its row keeps its height.
  under?: ReactNode;
  onDone: (changes: LineChange[], finish: Finish) => void;
  onCancel: () => void;
}) {
  const typed = endsOnly === undefined ? opened : "";
  const typesShare = (text: string) =>
    lines.length > 0 && /^\d+$/u.test(text) && shareTyped(text) !== undefined;
  // Why the first line, which digits typed to open the editor change, can only be ended.
  const firstEndsOnly = lines[0]?.endsOnly;
  const startsShare = (text: string) =>
    typesShare(text) && firstEndsOnly === undefined;
  // Why a share typed to open the editor changes nothing, on a first line that can only be ended.
  const heldWhy = typesShare(typed) ? firstEndsOnly : undefined;
  const shareHeld = heldWhy !== undefined;
  // Digits typed to open the editor, which digits typed next carry on.
  const [opening, setOpening] = useState(startsShare(typed) ? typed : "");
  const [edited, setEdited] = useState<Edited[]>(() =>
    lines.map((line, index) => ({
      ...line,
      before: line.percentage,
      percentage:
        (index === 0 && opening !== "" ? shareTyped(opening) : undefined) ??
        line.percentage,
    })),
  );
  const [search, setSearch] = useState(
    opening === "" && !shareHeld ? typed : "",
  );
  // The line the keyboard is on; the empty line is last.
  const [at, setAt] = useState(
    typed === "" || opening !== "" || shareHeld ? 0 : lines.length,
  );
  const [choiceAt, setChoiceAt] = useState(0);
  // What a screen reader is told once a line changes, such as Checkout 50%.
  const [said, setSaid] = useState(heldWhy ?? "");
  const digits = useRef({ typed: "", at: 0 });
  const done = useRef(false);
  const emptyAt = edited.length;
  const lastAt = endsOnly === undefined ? emptyAt : emptyAt - 1;
  const onEmpty = at === emptyAt;
  // The empty line, past the last line edited, holds no reason of its own.
  const endsOnlyAt = endsOnly ?? edited.at(at)?.endsOnly;
  const named = new Set(edited.map(({ key }) => key));
  const groups =
    search.trim() === ""
      ? []
      : matchingGroups<LineChoice, { group: string; items: LineChoice[] }>(
          [
            ...byKey(
              choices.filter(({ value }) => !named.has(value)),
              ({ group }) => group,
            ),
          ].map(([group, items]) => ({ group, items })),
          search,
          (choice) => (choice.namedOnly ? { label: choice.label } : choice),
        );
  const matching = groups.flatMap(({ items }) => items);
  const highlighted = onEmpty ? matching.at(choiceAt) : undefined;
  const lineId = (index: number) => `${id}-line-${String(index)}`;
  const choiceId = (index: number) => `${id}-choice-${String(index)}`;

  const moveTo = (index: number) => {
    digits.current = { typed: "", at: 0 };
    setOpening("");
    setAt(index);
  };
  const share = (index: number, percentage: number | null) => {
    const line = edited.at(index) as Edited;
    setEdited((before) =>
      before.map((each, other) =>
        other === index ? { ...each, percentage } : each,
      ),
    );
    setSaid(
      `${line.name} ${percentage === null ? "ends" : `${String(percentage)}%`}`,
    );
  };
  // Digits typed to open the editor are carried on only within the pause digits allow.
  useEffect(() => {
    const expiry = setTimeout(() => {
      setOpening("");
    }, digitsPause);
    return () => {
      clearTimeout(expiry);
    };
  }, []);
  // Keys typed into the cell before the editor took focus reach it here.
  useTypedBeforeFocus(typed, opening === "" ? search : opening, (text) => {
    if (startsShare(text)) {
      setOpening(text);
      share(0, shareTyped(text) as number);
    } else if (typesShare(text) && firstEndsOnly !== undefined) {
      // Called as the editor draws, and the share it holds back changes nothing shown, so it says
      // why once.
      if (said !== firstEndsOnly) setSaid(firstEndsOnly);
    } else {
      setSearch(text);
    }
  });

  const finish = (finished: Finish) => {
    if (done.current) return;
    done.current = true;
    onDone(lineChanges(edited), finished);
  };
  const add = (choice: LineChoice) => {
    if (choice.turnedOff !== undefined) return;
    setEdited((before) => [
      ...before,
      {
        key: choice.value,
        name: choice.label,
        colour: choice.colour,
        before: null,
        percentage: addedShare,
      },
    ]);
    setSaid(`${choice.label} ${String(addedShare)}%`);
    moveTo(emptyAt);
    setSearch("");
    setChoiceAt(0);
  };
  // Delete ends a line from the month, or brings it back; a line added here is taken away.
  const end = (index: number) => {
    const line = edited.at(index) as Edited;
    if (line.before === null) {
      setEdited((before) => before.filter((_, other) => other !== index));
      setSaid(`${line.name} taken away`);
      setAt(Math.min(index, emptyAt - 1));
      return;
    }
    share(index, line.percentage === null ? line.before : null);
  };
  const typeDigit = (digit: string, time: number) => {
    const carried =
      digits.current.typed !== "" && time - digits.current.at < digitsPause
        ? digits.current.typed
        : opening;
    const wanted = carried + digit;
    const found = shareTyped(wanted) ?? shareTyped(digit);
    digits.current = {
      typed: shareTyped(wanted) === undefined ? digit : wanted,
      at: time,
    };
    setOpening("");
    if (found !== undefined) share(at, found);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (composingWord(event)) return;
    const { key } = event;
    if (key === "Escape") {
      event.preventDefault();
      done.current = true;
      onCancel();
    } else if (key === "ArrowDown") {
      event.preventDefault();
      if (!onEmpty) moveTo(Math.min(at + 1, lastAt));
      else
        setChoiceAt(Math.max(0, Math.min(choiceAt + 1, matching.length - 1)));
    } else if (key === "ArrowUp") {
      event.preventDefault();
      if (onEmpty && choiceAt > 0) setChoiceAt(choiceAt - 1);
      else if (at > 0) moveTo(at - 1);
    } else if (key === "Enter" || key === "Tab") {
      event.preventDefault();
      if (highlighted !== undefined) add(highlighted);
      else if (key === "Enter") finish("enter");
      else finish(event.shiftKey ? "previous" : "next");
    } else if (!onEmpty && (key === "Delete" || key === "Backspace")) {
      event.preventDefault();
      end(at);
    } else if (!onEmpty && /^\d$/u.test(key)) {
      event.preventDefault();
      if (endsOnlyAt === undefined) typeDigit(key, event.timeStamp);
      else setSaid(endsOnlyAt);
    } else if (!onEmpty && key === " ") {
      event.preventDefault();
    }
  };

  const activeId = onEmpty
    ? highlighted === undefined
      ? undefined
      : choiceId(choiceAt)
    : lineId(at);
  const linesId = `${id}-lines`;
  const listId = `${id}-choices`;
  // The line or choice the keyboard is on stays in view as its list scrolls.
  useEffect(() => {
    if (activeId !== undefined)
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);
  // Each choice with its place among all of them, which the keyboard counts through.
  const placed = groups.reduce<
    { group: string; items: { choice: LineChoice; choiceIndex: number }[] }[]
  >((before, { group, items }) => {
    const from = before.reduce((count, one) => count + one.items.length, 0);
    return [
      ...before,
      {
        group,
        items: items.map((choice, itemAt) => ({
          choice,
          choiceIndex: from + itemAt,
        })),
      },
    ];
  }, []);

  return (
    <>
      <Popover
        opened
        position="bottom-start"
        offset={{ mainAxis: 0 }}
        withinPortal
        hideDetached={false}
        returnFocus={false}
        trapFocus={false}
        closeOnEscape={false}
        closeOnClickOutside={false}
        width="target"
        middlewares={editorPlacing}
      >
        {/* The editor hangs from the cell's top edge, over its lines. */}
        <Popover.Target>
          <div className={styles.anchor} />
        </Popover.Target>
        <Popover.Dropdown
          className={styles.editor}
          onMouseDown={keepFocus}
          aria-labelledby={`${id}-title`}
          role="group"
        >
          <div className={styles.title} id={`${id}-title`}>
            {title}
          </div>
          <div
            role="listbox"
            id={linesId}
            aria-label="Allocations"
            className={[styles.list, styles.lines].join(" ")}
          >
            {edited.map((line, lineAt) => (
              <div
                key={line.key}
                id={lineId(lineAt)}
                role="option"
                aria-selected={lineAt === at}
                className={[
                  styles.line,
                  lineAt === at ? comboboxClasses.option : "",
                ].join(" ")}
                data-combobox-selected={lineAt === at || undefined}
                data-ended={line.percentage === null || undefined}
                onClick={() => {
                  moveTo(lineAt);
                }}
              >
                <span className={styles.name}>
                  <ColouredName colour={line.colour ?? null}>
                    {line.name}
                  </ColouredName>
                </span>
                <span className={styles.share}>
                  {line.percentage === null
                    ? "Ends"
                    : `${String(line.percentage)}%`}
                </span>
              </div>
            ))}
          </div>
          <input
            id={id}
            className={styles.empty}
            data-at={onEmpty || undefined}
            role="combobox"
            aria-label={`${endsOnly === undefined ? "Add to" : "Change"} ${title}`}
            readOnly={endsOnly !== undefined}
            placeholder={endsOnlyAt ?? adds}
            aria-expanded={matching.length > 0}
            aria-controls={`${linesId} ${listId}`}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            value={search}
            ref={focusAsDrawn}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              setChoiceAt(0);
              moveTo(emptyAt);
            }}
            onClick={() => {
              if (endsOnly === undefined) moveTo(emptyAt);
            }}
            onKeyDown={onKeyDown}
            onBlur={() => {
              finish("leave");
            }}
          />
          <div
            id={listId}
            role="listbox"
            aria-label="Choices"
            className={styles.list}
          >
            {placed.map(({ group, items }) => (
              <div key={group} role="group" aria-label={group}>
                <div className={styles.heading} aria-hidden>
                  {group}
                </div>
                {items.map(({ choice, choiceIndex }) => {
                  const isAt = onEmpty && choiceIndex === choiceAt;
                  const off = choice.turnedOff !== undefined;
                  return (
                    <div
                      key={choice.value}
                      id={choiceId(choiceIndex)}
                      role="option"
                      aria-selected={isAt}
                      aria-disabled={off || undefined}
                      className={[
                        styles.choice,
                        comboboxClasses.option,
                        off ? comboboxClasses.turnedOff : "",
                      ].join(" ")}
                      data-combobox-selected={isAt || undefined}
                      onClick={() => {
                        add(choice);
                      }}
                    >
                      <OptionWords option={choice} />
                    </div>
                  );
                })}
              </div>
            ))}
            {search.trim() !== "" && matching.length === 0 && (
              <div className={styles.none}>No matches</div>
            )}
          </div>
          <VisuallyHidden role="status">{said}</VisuallyHidden>
        </Popover.Dropdown>
      </Popover>
      {under}
    </>
  );
}
