// SPDX-License-Identifier: Apache-2.0

// A table's filters: a column's, beside its header, and one across the table from its button above
// it, with the form that sets either by words, numbers, dates or choices.

import {
  Button,
  Checkbox,
  CloseButton,
  Popover,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  VisuallyHidden,
} from "@mantine/core";
import {
  folded,
  numberProblem,
  numberProblemWords,
  typedNumber,
} from "@fathom/shared";
import {
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { DayInput } from "./day-input.tsx";
import { Icon } from "./icons.tsx";
import {
  type ColumnChoice,
  type Filter,
  isActive,
  type View,
} from "./table-view.ts";
import { recordTableClasses } from "./page-styles.ts";
import { ClearableInput } from "./clearable-input.tsx";
import { LengthRange } from "./length-bound.tsx";
import { noDate, noDuration, notEmptyLabels } from "./filter-words.tsx";
import { ColouredName } from "./colour-swatch.tsx";
import { decimal } from "./numbers.ts";
import {
  type ChangeView,
  type AnyColumn,
  withPart,
  withFilter,
} from "./table-view-changes.ts";

// Lists of more choices than this can be narrowed by typing.
const narrowFrom = 8;

// A filter across the whole table, opened from its button in the bar above it, which is marked
// while it filters, and which focus goes back to when it closes.
export function BarFilterButton({
  button,
  column,
  view,
  onView,
}: {
  button: string;
  column: AnyColumn;
  view: View;
  onView: ChangeView;
}) {
  const [opened, setOpened] = useState(false);
  const target = useRef<HTMLButtonElement>(null);
  const marked = isActive(view.filters[column.key]);
  return (
    <FilterPopover
      column={column}
      view={view}
      onView={onView}
      opened={opened}
      onClose={() => {
        setOpened(false);
        target.current?.focus();
      }}
    >
      <Button
        ref={target}
        variant="default"
        leftSection={<Icon name="filter" />}
        aria-label={`${button}${marked ? ", filtered" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={opened}
        onClick={() => {
          setOpened((open) => !open);
        }}
      >
        {button}
        {marked && (
          <span aria-hidden="true" className={recordTableClasses.changedMark}>
            •
          </span>
        )}
      </Button>
    </FilterPopover>
  );
}

// A column's filter, in a popover beside its header. Each change shows at once; the first while it
// is open adds to the address's history, and the rest replace it, so Back undoes the whole edit.
export function FilterPopover({
  column,
  view,
  onView,
  opened,
  onClose,
  children,
}: {
  column: AnyColumn;
  view: View;
  onView: ChangeView;
  opened: boolean;
  onClose: () => void;
  // What the popover sits beside.
  children: ReactNode;
}) {
  const changed = useRef(false);
  const titleId = useId();

  const filter = view.filters[column.key] ?? {};
  const change = (next: Filter) => {
    onView(withFilter(view, column.key, next), changed.current);
    changed.current = true;
  };
  return (
    <Popover
      opened={opened}
      onOpen={() => {
        changed.current = false;
      }}
      // Escape and clicks outside close it.
      onDismiss={onClose}
      position="bottom-start"
      withinPortal
      hideDetached={false}
      trapFocus
      // It closes at once, so the next column's menu can open straight after.
      transitionProps={{ duration: 0 }}
    >
      <Popover.Target>
        <div className={recordTableClasses.filterTarget}>{children}</div>
      </Popover.Target>
      <Popover.Dropdown aria-labelledby={titleId} role="dialog">
        <VisuallyHidden id={titleId}>Filter {column.label}</VisuallyHidden>
        <FilterForm column={column} filter={filter} onChange={change} />
      </Popover.Dropdown>
    </Popover>
  );
}

function FilterForm({
  column,
  filter,
  onChange,
}: {
  column: AnyColumn;
  filter: Filter;
  onChange: (filter: Filter) => void;
}) {
  // Empty and Not empty together would show every row, so ticking one unticks the other.
  const emptyBox = (label: string, part: "empty" | "notEmpty") => (
    <Checkbox
      label={label}
      checked={(part === "empty" ? filter.empty : filter.notEmpty) === true}
      onChange={(event) => {
        onChange(
          withPart(
            withPart(
              filter,
              part === "empty" ? "notEmpty" : "empty",
              undefined,
            ),
            part,
            event.currentTarget.checked || undefined,
          ),
        );
      }}
    />
  );
  // A required column's value is never empty, so it offers neither Empty nor Not empty, nor does a
  // column whose blank means no.
  const empty = (label: string) =>
    column.required !== true &&
    column.blankMeansNo !== true && (
      <>
        {emptyBox(label, "empty")}
        {emptyBox(notEmptyLabels[column.kind], "notEmpty")}
      </>
    );
  const emptyLabel = column.emptyLabel ?? "Empty";
  switch (column.kind) {
    case "choice":
    case "record":
      return (
        <ChoiceFilter
          column={column}
          filter={filter}
          onChange={onChange}
          empty={empty(emptyLabel)}
        />
      );
    case "flag":
      return (
        <ChoiceFilter
          column={column}
          filter={filter}
          onChange={onChange}
          empty={emptyBox(emptyLabel, "empty")}
        />
      );
    case "date":
      return (
        <Stack gap="xs">
          <DayInput
            label="From"
            size="sm"
            required={false}
            value={filter.from}
            autoFocus
            onChange={(from) => {
              onChange(withPart(filter, "from", from));
            }}
          />
          <DayInput
            label="To"
            size="sm"
            required={false}
            value={filter.to}
            {...(filter.from !== undefined &&
            filter.to !== undefined &&
            filter.to < filter.from
              ? { problem: "Before From" }
              : {})}
            onChange={(to) => {
              onChange(withPart(filter, "to", to));
            }}
          />
          {empty(noDate)}
        </Stack>
      );
    case "duration":
      return (
        <Stack gap="xs">
          <LengthRange
            column={column}
            bounds={{
              atLeast: filter.atLeast,
              atMost: filter.atMost,
              atLeastUnit: filter.atLeastUnit,
              atMostUnit: filter.atMostUnit,
            }}
            onBounds={({ atLeast, atMost, atLeastUnit, atMostUnit }) => {
              const least = withPart(
                withPart(filter, "atLeast", atLeast),
                "atLeastUnit",
                atLeastUnit,
              );
              const most = withPart(
                withPart(least, "atMost", atMost),
                "atMostUnit",
                atMostUnit,
              );
              onChange(most);
            }}
          />
          {empty(noDuration)}
        </Stack>
      );
    case "number":
      return (
        <Stack gap="xs">
          <NumberBound
            label="At least"
            initial={filter.atLeast}
            autoFocus
            onChange={(atLeast) => {
              onChange(withPart(filter, "atLeast", atLeast));
            }}
          />
          <NumberBound
            label="At most"
            initial={filter.atMost}
            {...(filter.atLeast !== undefined &&
            filter.atMost !== undefined &&
            filter.atMost < filter.atLeast
              ? { problem: `Type ${decimal(filter.atLeast)} or more` }
              : {})}
            onChange={(atMost) => {
              onChange(withPart(filter, "atMost", atMost));
            }}
          />
          {empty("No number")}
        </Stack>
      );
    case "text":
    case "month":
    case "link":
    case "note":
    case "files":
      return (
        <Stack gap="xs">
          <TextInput
            label="Contains"
            size="sm"
            data-autofocus
            autoComplete="off"
            value={filter.contains ?? ""}
            onChange={(event) => {
              const contains = event.currentTarget.value;
              onChange(withPart(filter, "contains", contains || undefined));
            }}
          />
          {empty("Empty")}
        </Stack>
      );
  }
}

// A sign or point alone: a number part way through being typed, not yet wrong.
const unfinishedNumber = /^-?\.?$/;

// One end of a number filter, kept as typed, so a number part way through being typed stays.
function NumberBound({
  label,
  initial,
  problem,
  autoFocus = false,
  onChange,
}: {
  label: string;
  initial: number | undefined;
  problem?: string;
  autoFocus?: boolean;
  onChange: (value: number | undefined) => void;
}) {
  const [typed, setTyped] = useState(
    initial === undefined ? "" : String(initial),
  );
  const typedProblem = unfinishedNumber.test(typed.trim())
    ? undefined
    : numberProblem(typed);
  const change = (next: string) => {
    setTyped(next);
    onChange(typedNumber(next));
  };
  return (
    <ClearableInput
      label={label}
      size="sm"
      inputMode="decimal"
      autoComplete="off"
      {...(autoFocus ? { "data-autofocus": true } : {})}
      clearLabel={`Clear ${label}`}
      onClear={() => {
        change("");
      }}
      value={typed}
      error={
        typedProblem === undefined ? problem : numberProblemWords(typedProblem)
      }
      onChange={(event) => {
        change(event.currentTarget.value);
      }}
    />
  );
}

// The width something has as it first draws, kept after, so a list narrowed by typing stays put
// rather than its edge following its longest choice.
function useOpenedWidth() {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState<number>();
  useLayoutEffect(() => {
    if (element === null) return undefined;
    const keep = () => {
      const drawn = element.getBoundingClientRect().width;
      if (drawn > 0) setWidth(drawn);
      return drawn > 0;
    };
    if (keep()) return undefined;
    // Not laid out yet, so measured once it is.
    const laidOut = new ResizeObserver(() => {
      if (keep()) laidOut.disconnect();
    });
    laidOut.observe(element);
    return () => {
      laidOut.disconnect();
    };
  }, [element]);
  return {
    ref: setElement,
    style: width === undefined ? undefined : { width },
  };
}

// The choices to show, offered ones first, then retired ones under their own heading.
function ChoiceFilter({
  column,
  filter,
  onChange,
  empty,
}: {
  column: AnyColumn;
  filter: Filter;
  onChange: (filter: Filter) => void;
  empty: ReactNode;
}) {
  const [narrow, setNarrow] = useState("");
  const retiredId = useId();
  const { ref: openedRef, style: openedStyle } = useOpenedWidth();
  const picked = filter.any ?? [];
  const shown = column.choices.filter((choice) =>
    folded(choice.label).includes(folded(narrow.trim())),
  );
  const toggle = (choiceId: string, on: boolean) => {
    const any = on
      ? column.choices
          .map((choice) => choice.id)
          .filter((other) => other === choiceId || picked.includes(other))
      : picked.filter((other) => other !== choiceId);
    onChange(withPart(filter, "any", any.length === 0 ? undefined : any));
  };
  const many = column.choices.length > narrowFrom;
  const offered = shown.filter((choice) => choice.retired !== true);
  const retired = shown.filter((choice) => choice.retired === true);
  const box = (choice: ColumnChoice, first: boolean) => (
    <Checkbox
      key={choice.id}
      label={
        <ColouredName colour={column.choiceColour?.(choice.id) ?? null}>
          {choice.label}
        </ColouredName>
      }
      {...(!many && first ? { "data-autofocus": true } : {})}
      checked={picked.includes(choice.id)}
      onChange={(event) => {
        toggle(choice.id, event.currentTarget.checked);
      }}
    />
  );
  return (
    <Stack
      gap="xs"
      className={recordTableClasses.choiceFilter}
      ref={openedRef}
      style={openedStyle}
    >
      {many && (
        <TextInput
          aria-label={`Narrow ${column.label}${column.kind === "record" ? "" : " choices"}`}
          size="sm"
          data-autofocus
          autoComplete="off"
          leftSection={<Icon name="search" />}
          value={narrow}
          rightSection={
            narrow !== "" && (
              <CloseButton
                size="sm"
                aria-label="Clear"
                onClick={() => {
                  setNarrow("");
                }}
              />
            )
          }
          onChange={(event) => {
            setNarrow(event.currentTarget.value);
          }}
        />
      )}
      <ScrollArea.Autosize mah={280} type="auto">
        <Stack gap={6}>
          {offered.map((choice, index) => box(choice, index === 0))}
          {empty}
          {retired.length > 0 && (
            <Stack gap={6} role="group" aria-labelledby={retiredId}>
              <Text id={retiredId} fz="xs" fw={600} c="dimmed" mt={4}>
                {column.retiredLabel ?? "Retired"}
              </Text>
              {retired.map((choice) => box(choice, false))}
            </Stack>
          )}
        </Stack>
      </ScrollArea.Autosize>
    </Stack>
  );
}
