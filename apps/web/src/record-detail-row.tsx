// SPDX-License-Identifier: Apache-2.0

// A value in its row of a record's details, under its label: changed in place for those who may,
// with a draft's live value under it, its warning after it, and a link to another record that shows
// it instead.

import type { Tier, Link as WebLink } from "@fathom/shared";
import { ActionIcon, Anchor, Group, Menu, Stack, Text } from "@mantine/core";
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
} from "react";
import { cellKinds, chosenColour, colouredChoices } from "./cell-kinds.tsx";
import { ColouredName } from "./colour-swatch.tsx";
import { Icon } from "./icons.tsx";
import { Tipped } from "./table-tips.tsx";
import { LinkCell } from "./link-field.tsx";
import { FoldedNote } from "./folded-note.tsx";
import { OpenBesideButton } from "./row-controls.tsx";
import {
  changeId,
  type Editing,
  labelId,
  problemId,
} from "./record-editing.tsx";
import classes from "./record-details.module.css";
import { recordTableClasses } from "./page-styles.ts";
import { roundedUpTo } from "@fathom/shared";
import {
  holdsMadeName,
  isEmpty,
  neverEmpty,
  shownInView,
} from "./grid-columns.tsx";
import {
  type Renaming,
  renamedValue,
  renamedWas,
  withLiveNames,
} from "./grid-drafts.ts";
import { type Column, type GridDraft, type ShowOn } from "./record-table.ts";
import {
  DraftedItem,
  EmptyLive,
  EmptySide,
  FilledIn,
  MarkedItem,
  MarkRow,
  useBesideLive,
  marksIn,
  useDraftView,
} from "./status-mark.tsx";
import { type DraftLike, type Was, wasWords } from "./draft-marks.ts";
import { OptionalLabel } from "./optional-label.tsx";
import {
  type CellValue,
  type ColumnUnit,
  unitAmountWords,
  type View,
} from "./table-view.ts";

type DetailColumn = Pick<
  Column<never>,
  | "key"
  | "label"
  | "kind"
  | "multiple"
  | "choices"
  | "required"
  | "emptyLabel"
  | "choiceColour"
  | "choiceFilledIn"
> & { optional?: boolean };

// A row of text that is no table's column, such as a form's field drawn as a row.
export const textRow = (
  key: string,
  label: string,
  { optional = false }: { optional?: boolean } = {},
): DetailColumn => ({
  key,
  label,
  optional,
  kind: "text",
  multiple: false,
  choices: [],
  required: false,
});

// A value as it was before a draft changed it, for its draft's tip, in the words the details give
// it, such as 640 hours, where those are one line; none for a note or a link, whose words a tip
// cannot hold.
function liveWords(column: DetailColumn, value: unknown): Was | undefined {
  if (column.kind === "note" || column.kind === "link") return undefined;
  const kind = cellKinds[column.kind];
  const held = value as Parameters<typeof kind.inWords>[1];
  const detail = kind.inDetail(column, held);
  return wasWords(
    typeof detail === "string" ? detail : kind.inWords(column, held),
  );
}

// The drafts renaming choices, by choice, whatever the view, which mark the values in a record's
// details holding them, as they mark a table's cells; given by the table beside the details, or by
// a panel that reads the lists itself.
export const ChoiceRenamings = createContext<ReadonlyMap<string, Renaming>>(
  new Map(),
);

// A value, or, when empty, None or the column's own word for it, dimmed; where a draft empties the
// value, or fills it, nothing, so its dot alone shows it, as a table's cell does, read as empty where
// only what is live shows.
function Value({
  column,
  value,
  drafted = false,
  plainEmpty = false,
  onOpenNote,
}: {
  column: DetailColumn;
  value: unknown;
  drafted?: boolean;
  // Whether an empty value's words are plain, as where they name what it stands for, such as a team's
  // colour.
  plainEmpty?: boolean;
  // Opens a note in its own panel, for Show more under a folded note.
  onOpenNote?: (() => void) | undefined;
}) {
  const kind = cellKinds[column.kind];
  const onlyLive = useDraftView() === "live";
  const none = drafted ? (
    <>
      <EmptySide />
      {onlyLive && <EmptyLive />}
    </>
  ) : (
    <Text {...(plainEmpty ? {} : { c: "dimmed" })}>
      {column.emptyLabel ?? "None"}
    </Text>
  );
  if (column.kind === "note") {
    return value === "" ? (
      none
    ) : (
      <FoldedNote
        name={column.label}
        note={value as string}
        onOpen={onOpenNote}
      />
    );
  }
  if (column.kind === "link") {
    return value === null ? (
      none
    ) : (
      <LinkCell link={value as WebLink} inTable={false} />
    );
  }
  const coloured = colouredChoices(column, value as CellValue);
  if (coloured !== undefined) {
    return coloured.length === 0 ? (
      none
    ) : (
      <Stack gap={2}>
        {coloured.map(({ id, name, colour }) => (
          <Text key={id} inherit>
            <ColouredName colour={colour}>{name}</ColouredName>
          </Text>
        ))}
      </Stack>
    );
  }
  const words = kind.inWords(
    column,
    value as Parameters<typeof kind.inWords>[1],
  );
  if (words === "") return none;
  return (
    // Inherits the row's weight, so a value a draft changes is semibold, as in its table's cell.
    <Text inherit>
      {holdsMadeName(column, value) ? <FilledIn>{words}</FilledIn> : words}
    </Text>
  );
}

// A value with a unit in words, the unit spelled out, as a panel has room to, such as 1 person-week,
// one or several as the amount is shown, rounded up to the column's places, if any.
function spelledOut(
  column: DetailColumn & Pick<Column<never>, "places">,
  unit: ColumnUnit,
  value: string,
): string {
  const shown = cellKinds[column.kind].inWords(
    { ...column, unit: undefined },
    value,
  );
  const amount =
    column.places === undefined
      ? Number(value)
      : roundedUpTo(Number(value), column.places);
  return unitAmountWords(shown, amount, unit);
}

// Where a row's amount is read from: a column's value, or what stands in for an empty one.
type AmountRead = (column: Column<never>, record: object) => string;
const valueRead: AmountRead = (column, record) =>
  column.value(record as never) as string;
export const standInRead: AmountRead = (column, record) =>
  column.standIn?.(record as never) ?? "";

// For a column that offers units, a record's value as its row shows it, with the units spelled out:
// in the unit the table shows, when that is another and the value is more than 0, followed by the
// value in the column's first unit, as kept, such as 2.5 person-days (20 hours).
export function inUnitsWords(
  column: Column<never>,
  view: Pick<View, "units" | "places">,
  record: object,
  read: AmountRead = valueRead,
): string | undefined {
  const { units } = column;
  if (units === undefined) return undefined;
  const value = read(column, record);
  if (value === "") return undefined;
  const kept = spelledOut(column, units.offered[0], value);
  const shown = shownInView(column, units, view);
  const shownValue = read(shown.column, record);
  return shown.unit.key === units.offered[0].key || Number(shownValue) <= 0
    ? kept
    : `${spelledOut(shown.column, shown.unit, shownValue)} (${kept})`;
}

// What a column's stand-in comes from, with its amount in the unit given, such as Features: 222.5
// person-days, and a tip naming its parts, in one form wherever it is said, so the table and the
// details never word it apart.
export interface StandInSource {
  words: string;
  tip: string;
}
export function standInSource(
  column: Column<never>,
  unit: ColumnUnit,
  record: object,
): StandInSource | undefined {
  const from = column.standInFrom;
  const value = standInRead(column, record);
  if (from === undefined || value === "") return undefined;
  return {
    words: `${from.label}: ${spelledOut(column, unit, value)}`,
    tip: from.tip(record as never),
  };
}

// A stand-in's source in words, its parts in its tip.
export const StandInWords = ({ source }: { source: StandInSource }) => (
  <Tipped tip={source.tip}>{source.words}</Tipped>
);

// A column's stand-in source in the unit the table shows.
export function standInInView(
  column: Column<never>,
  view: Pick<View, "units" | "places">,
  record: object,
): StandInSource | undefined {
  const { units } = column;
  if (units === undefined) return undefined;
  const shown = shownInView(column, units, view);
  return standInSource(shown.column, shown.unit, record);
}

// What a row's change button is, named Change and the row's label, for a row's own control, such as a
// menu, that changes its value.
export const changeButton = (label: string) =>
  ({
    variant: "subtle",
    color: "gray",
    size: "sm",
    className: classes.change,
    "aria-label": `Change ${label}`,
    children: <Icon name="edit" />,
  }) as const;

// A row's click handler that opens its editor from a click anywhere on it, but not on a link or a
// control in it, as the button beside it does; a click in its own menu, drawn elsewhere, still
// reaches it, and is left. None for a row with no editor to open.
export const opensOnClick = (start: (() => void) | undefined) =>
  start === undefined
    ? undefined
    : (event: MouseEvent) => {
        const target = event.target as HTMLElement;
        if (
          event.currentTarget.contains(target) &&
          target.closest("a, button") === null
        ) {
          start();
        }
      };

export function Row({
  column,
  value,
  colour,
  emptyColour = null,
  changed,
  editing,
  children,
  action,
  showOn,
  marked,
  elsewhere,
  facts,
  warning,
  dataClass,
  beneath,
}: {
  column: DetailColumn;
  value: CellValue;
  // The value's colour, such as its team's, drawn as the colour's square before it.
  colour?: string | null;
  // The colour an empty value stands for, such as the team's a new record takes.
  emptyColour?: string | null;
  // What a draft changes here, whatever the Draft view, which decides how it shows: the live value,
  // shown under the drafted one beside live where given, the draft to mark it with, if any, and the
  // day or month the change takes effect from, where that needs saying.
  changed?:
    | {
        live?: CellValue;
        // The published draft's value and that draft, where the user's private change over it gives
        // another value. It shows between the drafted value and the live one, only with the live one.
        waiting?: { value: CellValue; draft: DraftLike } | undefined;
        // The live value's colour, where it has one, for its square under the drafted value.
        liveColour?: string | null;
        draft?: DraftLike | undefined;
        from?: string | undefined;
        // A warning about the live value, such as a manager who has left.
        warning?: { words: string; spoken?: string } | undefined;
        // Facts about the live value, in boxes after it, as the drafted value's are after it.
        liveFacts?: ReactNode;
        // What the live value shows in place of its value in words, where the row's children draw
        // the drafted value their own way, such as a pattern in the code font or an amount with its
        // unit spelled out.
        liveContent?: ReactNode;
        // The draft's change in words, where the value doesn't say what the draft does.
        named?: string | undefined;
        // What Fathom fills in for an empty live value, such as a proposal's features' total as
        // they are live, which shows in its place.
        liveFilledIn?: StandInSource | undefined;
      }
    | undefined;
  editing?: Editing | undefined;
  children?: ReactNode;
  // A control of its own at the row's right, after the change button if there is one, such as a menu.
  action?: ReactNode;
  // The page the row's name opens, showing the records the row lists, filtered to the record.
  showOn?: ShowOn | undefined;
  // The draft marking the value whatever the view, of its record or another record, which a draft
  // renaming a choice it holds gives way to where the view marks it.
  marked?: GridDraft | undefined;
  // The draft of another record that changes the value itself.
  elsewhere?: Renaming | undefined;
  // Facts about the value, such as a planned hire's Start being expected, in boxes after it.
  facts?: ReactNode;
  // A warning about the value, after it, as its cell shows it, such as a manager's end date while
  // people would still report to them after it.
  warning?: { words: string; spoken?: string } | undefined;
  // The class the value is kept in, where it isn't its record's, marked before its label.
  dataClass?: Tier | undefined;
  // A line in grey under the value, with a tip, such as what a typed value stands in place of, shown
  // only where there's no Live line, so the details never say it twice.
  beneath?: StandInSource | undefined;
}) {
  const renamings = useContext(ChoiceRenamings);
  const show = useDraftView();
  // A value no draft the view marks changes is marked by a draft renaming a choice it holds, by the
  // same rule as its cell.
  const renamed = marksIn(changed?.draft, show)
    ? undefined
    : renamedValue(renamings, column, value, marked, show, elsewhere);
  const draft = renamed?.draft ?? changed?.draft;
  // A value reads as drafted wherever the view marks its draft, as its cell does.
  const drafted = marksIn(draft, show);
  const besideLive = useBesideLive();
  const liveUnder =
    besideLive && changed?.live !== undefined
      ? { ...changed, live: changed.live }
      : undefined;
  // An empty live value is Live's dot alone, unless a warning or a value filled in stands in its
  // place.
  const liveEmpty =
    liveUnder !== undefined &&
    liveUnder.warning === undefined &&
    liveUnder.liveFilledIn === undefined &&
    !neverEmpty(column) &&
    isEmpty(liveUnder.live);
  const start = editing?.open === true ? undefined : editing?.onStart;
  const openAsked = useEffectEvent(() => {
    editing?.onAsked?.();
  });
  const asked = editing?.askedBy;
  useEffect(() => {
    if (asked !== undefined) openAsked();
  }, [asked]);
  const onClick = opensOnClick(start);
  const checkbox = editing !== undefined && editing.onStart === undefined;
  const scope = editing?.scope;
  const label =
    showOn === undefined ? (
      column.optional === true ? (
        <OptionalLabel label={column.label} />
      ) : (
        column.label
      )
    ) : (
      <Anchor
        component="button"
        type="button"
        ta="start"
        fz="inherit"
        lh="inherit"
        aria-label={`${column.label}, show on ${showOn.page}`}
        onClick={showOn.onShow}
      >
        {column.label}
      </Anchor>
    );
  return (
    <div
      className={[
        classes.row,
        onClick === undefined ? "" : classes.editable,
      ].join(" ")}
      data-field={editing?.open === true || undefined}
      onClick={onClick}
      onPointerEnter={editing?.onNear}
      onFocus={editing?.onNear}
    >
      <dt id={labelId(column, scope)} className={classes.label}>
        {dataClass === undefined ? (
          label
        ) : (
          <MarkRow>
            <DraftedItem dataClass={dataClass}>{label}</DraftedItem>
          </MarkRow>
        )}
      </dt>
      <dd className={classes.value}>
        {editing?.open === true ? (
          editing.editor
        ) : (
          <Group
            gap={6}
            wrap="nowrap"
            justify="space-between"
            align="flex-start"
          >
            <MarkRow
              className={
                besideLive && drafted
                  ? recordTableClasses.changedValue
                  : undefined
              }
            >
              <DraftedItem
                draft={draft}
                facts={facts}
                from={changed?.from}
                by={renamed?.by}
                named={renamed === undefined ? changed?.named : undefined}
                was={
                  renamed === undefined
                    ? changed?.live === undefined
                      ? undefined
                      : liveWords(
                          withLiveNames(column, renamings),
                          changed.live,
                        )
                    : renamedWas(column, value, renamings, renamed)
                }
                emptied={
                  changed?.live !== undefined &&
                  children === undefined &&
                  !neverEmpty(column) &&
                  isEmpty(value)
                }
              >
                {checkbox ? (
                  editing.editor
                ) : (
                  <ColouredName
                    colour={
                      children === undefined && isEmpty(value)
                        ? emptyColour
                        : (colour ?? chosenColour(column, value))
                    }
                  >
                    <MarkedItem
                      tone={warning === undefined ? undefined : "warning"}
                      words={warning?.words}
                      spoken={warning?.spoken}
                      empty={children === undefined && isEmpty(value)}
                    >
                      {/* A warning stands in an empty value's place, as in its cell. */}
                      {children ??
                        (warning !== undefined && isEmpty(value) ? undefined : (
                          <Value
                            column={column}
                            value={value}
                            drafted={drafted}
                            plainEmpty={emptyColour !== null}
                            onOpenNote={start}
                          />
                        ))}
                    </MarkedItem>
                  </ColouredName>
                )}
              </DraftedItem>
            </MarkRow>
            {(start !== undefined || Boolean(action)) && (
              <Group gap={4} wrap="nowrap">
                {start !== undefined &&
                  (cellKinds[column.kind].inPanel === true ? (
                    // A value opened in its own panel, such as a note, is read there first.
                    <OpenBesideButton
                      id={changeId(column, scope)}
                      className={classes.change}
                      label={`Open ${column.label}`}
                      onOpen={start}
                    />
                  ) : (
                    <ActionIcon
                      id={changeId(column, scope)}
                      {...changeButton(column.label)}
                      onClick={start}
                    />
                  ))}
                {action}
              </Group>
            )}
          </Group>
        )}
        {editing?.problem !== undefined && (
          <Text id={problemId(column, scope)} c="red" size="xs" mt={4}>
            {editing.problem}
          </Text>
        )}
        {liveUnder?.waiting !== undefined && (
          <MarkRow
            className={[classes.waiting, recordTableClasses.changedValue].join(
              " ",
            )}
          >
            <DraftedItem
              draft={liveUnder.waiting.draft}
              was={liveWords(withLiveNames(column, renamings), liveUnder.live)}
            >
              <Value
                column={withLiveNames(column, renamings)}
                value={liveUnder.waiting.value}
                drafted
              />
            </DraftedItem>
          </MarkRow>
        )}
        {liveUnder !== undefined && (
          <MarkRow className={classes.live}>
            <MarkedItem tone="live">
              <MarkedItem
                tone={liveUnder.warning === undefined ? undefined : "warning"}
                words={liveUnder.warning?.words}
                spoken={liveUnder.warning?.spoken}
              >
                <ColouredName
                  colour={
                    isEmpty(liveUnder.live)
                      ? null
                      : (liveUnder.liveColour ??
                        chosenColour(column, liveUnder.live))
                  }
                >
                  {liveEmpty ? (
                    <EmptySide />
                  ) : liveUnder.liveFilledIn !== undefined ? (
                    <FilledIn>
                      <StandInWords source={liveUnder.liveFilledIn} />
                    </FilledIn>
                  ) : (
                    (liveUnder.liveContent ?? (
                      <Value
                        column={withLiveNames(column, renamings)}
                        value={liveUnder.live}
                        drafted
                      />
                    ))
                  )}
                </ColouredName>
              </MarkedItem>
              {liveUnder.liveFacts}
            </MarkedItem>
            {liveEmpty && <EmptyLive />}
          </MarkRow>
        )}
        {beneath !== undefined && liveUnder === undefined && (
          <Text c="dimmed" size="sm">
            <StandInWords source={beneath} />
          </Text>
        )}
      </dd>
    </div>
  );
}

// A record's menu item showing the records it lists on their own page, where it has any.
export function ShowOnItem({ showOn }: { showOn: ShowOn | undefined }) {
  return showOn === undefined ? null : (
    <Menu.Item onClick={showOn.onShow}>Show on {showOn.page}</Menu.Item>
  );
}
