// SPDX-License-Identifier: Apache-2.0

// Picking one or several choices from a list that drops down under a cell or a panel's value, with
// a word for none first and a New option last where offered.

import { searchWords } from "@fathom/shared";
import { CheckIcon, Combobox, Group, Text, useCombobox } from "@mantine/core";
import { usePrevious } from "@mantine/hooks";
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { ColouredName } from "./colour-swatch.tsx";
import comboboxClasses from "./combobox.module.css";
import { FilledIn } from "./status-mark.tsx";
import { composingWord } from "./composing.ts";
import { caretToEnd, focusAsDrawn } from "./editor-focus.ts";
import { matchingOptions } from "./matching-options.ts";
import { cellEditorClasses, pageClasses } from "./page-styles.ts";

// How editing a cell ended: Enter, Tab or Shift+Tab, or leaving the cell.
export type Finish = "enter" | "next" | "previous" | "leave";

export interface Option {
  value: string;
  label: string;
  description?: string | undefined;
  // Its colour, such as a team's, drawn as a square before its name.
  colour?: string | null | undefined;
  // Why it can't be picked now, shown in place of its description; it is offered turned off.
  turnedOff?: string | undefined;
  // Whether its name is one Fathom fills in, such as a planned hire's made from its position and ID.
  filledIn?: boolean | undefined;
}

const descriptionOpacity = 0.75;

// The widest the list grows to fit its choices, in pixels, unless its cell is wider.
const widestList = 320;

// Sizes the list to its cell, as the list's floating position is worked out.
export function fitList({
  rects,
  elements,
}: {
  rects: { reference: { width: number } };
  elements: { floating: HTMLElement };
}): void {
  const cell = rects.reference.width;
  Object.assign(elements.floating.style, {
    minWidth: `${String(cell)}px`,
    maxWidth: `${String(Math.max(cell, widestList))}px`,
  });
}

const listWidths: NonNullable<ComponentProps<typeof Combobox>["middlewares"]> =
  { size: { apply: fitList } };

// A choice's name, with its description, if any, on a smaller line under it, as every list of
// choices shows them.
export function OptionWords({
  option,
  name,
}: {
  option: Pick<
    Option,
    "label" | "description" | "colour" | "turnedOff" | "filledIn"
  >;
  // The option's label as drawn, where it carries marks, such as a draft's dot.
  name?: ReactNode;
}) {
  const label = (
    <ColouredName colour={option.colour ?? null}>
      {name ??
        (option.filledIn === true ? (
          <FilledIn>{option.label}</FilledIn>
        ) : (
          option.label
        ))}
    </ColouredName>
  );
  const description = option.turnedOff ?? option.description;
  return description === undefined ? (
    <span>{label}</span>
  ) : (
    <div>
      <span>{label}</span>
      {/* The option's own colour, faded, so it reads on a highlighted option's fill too; a reason
          it's turned off, already dimmed, at full strength. */}
      <Text
        size="xs"
        c="inherit"
        opacity={option.turnedOff === undefined ? descriptionOpacity : 1}
      >
        {description}
      </Text>
    </div>
  );
}

// What the choice of none is known by among the options, which no choice's identifier is.
const noneValue = "";

// What the New option is known by among the options, which no choice's identifier is either.
const addingValue = "\u0000new";

// A picker's New option: the kind of record it adds, such as customer, and what opens its form.
export interface Adding {
  one: string;
  onNew: (typed: string) => void;
}

export const addingLabel = (one: string, typed: string): string =>
  typed === "" ? `New ${one}` : `New ${one} “${typed}”`;

// An option's words after its tick, ticked where it is picked, as a Select ticks its choice. The tick
// is hidden, not left out, on an option not picked, so every option's words start in line.
function Ticked({
  ticked,
  children,
}: {
  ticked: boolean;
  children: ReactNode;
}) {
  return (
    <Group gap="xs" wrap="nowrap">
      <CheckIcon
        size={12}
        aria-hidden
        visibility={ticked ? "visible" : "hidden"}
        className={comboboxClasses.tick}
      />
      {children}
    </Group>
  );
}

// Keys typed fast reach a cell until its editor has focus, adding to what was typed to open it; the
// editor takes them while nothing has been typed into it since.
export function useTypedBeforeFocus(
  typed: string,
  shown: string,
  show: (text: string) => void,
) {
  const before = usePrevious(typed);
  if (before !== undefined && typed !== before && shown === before) show(typed);
}

export function ChoicePicker({
  id,
  label,
  options,
  none,
  multiple,
  initial,
  typed,
  invalid = false,
  describedBy,
  problem,
  adding,
  onDone,
  onCancel,
}: {
  id: string;
  label: string;
  // Whether the value was refused, and what names why, when it is shown.
  invalid?: boolean;
  describedBy?: string | undefined;
  // Why the value was refused, at the head of the open list, which covers the line under the field.
  problem?: string | undefined;
  options: Option[];
  // The word for no choice, such as None, for a value that takes one choice and need not have one.
  none?: string | undefined;
  multiple: boolean;
  initial: string[];
  // What was typed to start editing, which narrows the choices straight away.
  typed: string;
  // For a picker that may add the record it names: its New option.
  adding?: Adding | undefined;
  onDone: (values: string[], finish: Finish) => void;
  onCancel: () => void;
}) {
  const store = useCombobox({ opened: true });
  // A refused choice of one, opened again, stays in the box as chosen, in red, finding it in the list.
  const refusedLabel =
    invalid && !multiple
      ? options.find((option) => option.value === initial[0])?.label
      : undefined;
  const [search, setSearch] = useState(typed || (refusedLabel ?? ""));
  const shownRefused = refusedLabel !== undefined && search === refusedLabel;
  useTypedBeforeFocus(typed, search, setSearch);
  const [picked, setPicked] = useState(initial);
  // The choice just ticked or unticked, kept in view as the list shows every choice again.
  const [lastToggled, setLastToggled] = useState<string>();
  const wanted = searchWords(search);
  const noneShown = none !== undefined && !multiple && wanted.length === 0;
  const matching = matchingOptions(options, search, (option) => option);
  const shown = [
    ...(noneShown ? [{ value: noneValue, label: none }] : []),
    ...matching,
    ...(adding === undefined
      ? []
      : [
          { value: addingValue, label: addingLabel(adding.one, search.trim()) },
        ]),
  ];

  const turnedOff = (value: string) =>
    options.some(
      (option) => option.value === value && option.turnedOff !== undefined,
    );

  // The list is drawn in a portal a moment after the picker, so a picker opened with words already
  // typed highlights its first match only once the list is there.
  const [list, setList] = useState<HTMLDivElement | null>(null);

  // Where the highlight goes, so Enter or Tab picks it: the first choice that matches what is typed,
  // or a refused choice shown again itself, where it may be picked, never another choice whose name
  // holds its words. With nothing typed, as after a choice is picked where several can be, nothing
  // is, so Enter finishes.
  const nothingTyped = wanted.length === 0;
  const refusedAt = shown.findIndex(
    ({ value }) => value === initial[0] && !turnedOff(value),
  );
  let expectedAt = 0;
  if (nothingTyped || shown.length === 0) expectedAt = -1;
  else if (shownRefused) expectedAt = refusedAt;
  useEffect(() => {
    if (expectedAt === -1) {
      store.resetSelectedOption();
    } else {
      store.selectOption(expectedAt);
    }
  }, [search, store, expectedAt, list]);

  const toggled = (value: string) =>
    picked.includes(value)
      ? picked.filter((other) => other !== value)
      : options
          .map((option) => option.value)
          .filter((other) => other === value || picked.includes(other));

  const pick = (value: string) => {
    if (turnedOff(value)) return;
    if (value === addingValue) {
      // What was picked so far is kept, as leaving the cell keeps it, before the form opens. Only a
      // picker that may add offers New.
      onDone(picked, "leave");
      (adding as Adding).onNew(search.trim());
      return;
    }
    if (!multiple) {
      onDone(value === noneValue ? [] : [value], "enter");
      return;
    }
    store.resetSelectedOption();
    setPicked(toggled(value));
    setSearch("");
    setLastToggled(value);
  };

  const listed = shown.filter(({ value }) => value !== addingValue);
  const lastToggledAt = listed.findIndex(({ value }) => value === lastToggled);
  useEffect(() => {
    if (lastToggledAt === -1 || list === null) return;
    const options = [...list.querySelectorAll("[data-combobox-option]")];
    options.at(lastToggledAt)?.scrollIntoView({ block: "nearest" });
  }, [list, lastToggledAt]);

  // Keys typed fast may finish before the list is drawn and highlighted; they take what will be.
  const highlighted = () => {
    const at = store.getSelectedOptionIndex();
    return shown[at === -1 ? expectedAt : at]?.value;
  };
  const chosen = (value: string) =>
    value === noneValue ? picked.length === 0 : picked.includes(value);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (composingWord(event)) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      // The combobox moves on after this, so the arrows go from the value held, or from none, to the
      // choice next to it.
      const heldAt = shown.findIndex(
        ({ value }) => value === (picked[0] ?? noneValue),
      );
      if (!multiple && heldAt !== -1 && store.getSelectedOptionIndex() === -1) {
        store.selectOption(heldAt);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    } else if (event.key === "Tab") {
      event.preventDefault();
      // Tab picks a choice, never New, which opens a form.
      const value = search.trim() === "" ? undefined : highlighted();
      let values = picked;
      if (value !== undefined && value !== addingValue && !turnedOff(value)) {
        values = multiple ? toggled(value) : [value];
      }
      onDone(values, event.shiftKey ? "previous" : "next");
    } else if (event.key === "Enter") {
      // Enter picks what is highlighted, or what will be before the list is drawn, clearing the
      // highlight so the combobox picks nothing again; with nothing to pick, it finishes, as in other
      // cells. A turned-off choice stays highlighted, and the combobox's pick of it is ignored.
      event.preventDefault();
      const value = highlighted();
      if (value === undefined) {
        onDone(picked, "enter");
      } else if (!turnedOff(value)) {
        store.resetSelectedOption();
        pick(value);
      }
    }
  };

  const labels = options
    .filter((option) => picked.includes(option.value))
    .map((option) => option.label)
    .join(", ");

  return (
    // The cell sits in the table's scrolling area; the choices stay shown with it however it scrolls.
    <Combobox
      store={store}
      onOptionSubmit={pick}
      withinPortal
      hideDetached={false}
      width="max-content"
      position="bottom-start"
      middlewares={listWidths}
    >
      <Combobox.Target>
        <input
          id={id}
          className={[
            pageClasses.editedInPlace,
            cellEditorClasses.recordEditor,
            cellEditorClasses.pickerEditor,
            invalid ? cellEditorClasses.recordEditorInvalid : "",
            shownRefused ? comboboxClasses.refused : "",
          ].join(" ")}
          aria-label={label}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          value={search}
          placeholder={labels}
          autoComplete="off"
          // Focus comes as the picker is drawn, so keys typed straight after it opens land here, in
          // order, rather than on the cell.
          ref={focusAsDrawn}
          onFocus={caretToEnd}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            setLastToggled(undefined);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            onDone(picked, "leave");
          }}
        />
      </Combobox.Target>
      <Combobox.Dropdown>
        {problem !== undefined && (
          <Combobox.Header>
            <Text size="sm" c="red" aria-hidden>
              {problem}
            </Text>
          </Combobox.Header>
        )}
        <Combobox.Options ref={setList} className={pageClasses.choiceOptions}>
          {listed.map((option) => (
            <Combobox.Option
              key={option.value}
              value={option.value}
              className={
                option.value === noneValue
                  ? comboboxClasses.none
                  : turnedOff(option.value)
                    ? comboboxClasses.turnedOff
                    : undefined
              }
              active={chosen(option.value)}
              aria-selected={chosen(option.value)}
              // Not disabled, which the arrow keys skip, so a screen reader reaches it and hears why.
              aria-disabled={turnedOff(option.value) || undefined}
            >
              <Ticked ticked={chosen(option.value)}>
                <OptionWords option={option} />
              </Ticked>
            </Combobox.Option>
          ))}
          {matching.length === 0 && !noneShown && adding === undefined && (
            <Combobox.Empty>No matches</Combobox.Empty>
          )}
          {adding !== undefined && (
            <Combobox.Option
              value={addingValue}
              className={comboboxClasses.adding}
            >
              <Ticked ticked={false}>
                <span className={comboboxClasses.addingWords}>
                  {addingLabel(adding.one, search.trim())}
                </span>
              </Ticked>
            </Combobox.Option>
          )}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
