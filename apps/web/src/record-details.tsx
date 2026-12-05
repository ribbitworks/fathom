// SPDX-License-Identifier: Apache-2.0

// A record's details in a side panel, on any page: a value in its row under its label, changed in
// place for those who may, with a draft's live value under it, and a link to another record that
// shows it instead.

import type { RecordKeyOf, Link as WebLink } from "@fathom/shared";
import { ActionIcon, Anchor, Group, Menu, Stack, Text } from "@mantine/core";
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { cellKinds, chosenColour, colouredChoices } from "./cell-kinds.tsx";
import { ColouredName } from "./colour-swatch.tsx";
import { Icon } from "./icons.tsx";
import { LinkCell } from "./link-field.tsx";
import { FoldedNote } from "./folded-note.tsx";
import type { Identified } from "./identified.ts";
import { focusSoon } from "./focus.ts";
import { usePanelMenu } from "./panel-menu.tsx";
import { RecordKey } from "./record-key.tsx";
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
import { isEmpty, neverEmpty, shownInView } from "./grid-columns.tsx";
import {
  cellDraftOf,
  type Renaming,
  renamedValue,
  renamedWas,
  withLiveNames,
} from "./grid-drafts.ts";
import {
  type Column,
  colourOf,
  type GridDraft,
  type GridRecord,
  type ShowOn,
} from "./record-table.ts";
import { SidePanelFrame, sidePanelScroll } from "./side-panel.tsx";
import {
  DraftedItem,
  EmptyLive,
  EmptySide,
  MarkedItem,
  MarkRow,
  useBesideLive,
  marksIn,
  useDraftView,
} from "./status-mark.tsx";
import { DraftedValue } from "./drafted-value.tsx";
import { type DraftLike, type Was, wasWords } from "./draft-marks.ts";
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
>;

// A row of text that is no table's column, such as a form's field drawn as a row.
export const textRow = (key: string, label: string): DetailColumn => ({
  key,
  label,
  kind: "text",
  multiple: false,
  choices: [],
  required: false,
});

// A value as it was before a draft changed it, for its draft's tip; none for a note or a link,
// whose words a tip cannot hold.
function liveWords(column: DetailColumn, value: unknown): Was | undefined {
  if (column.kind === "note" || column.kind === "link") return undefined;
  const kind = cellKinds[column.kind];
  return wasWords(
    kind.inWords(column, value as Parameters<typeof kind.inWords>[1]),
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
    <Text inherit>{words}</Text>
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

// For a column that offers units, a record's value as its row shows it, with the units spelled out:
// in the unit the table shows, when that is another and the value is more than 0, followed by the
// value in the column's first unit, as kept, such as 2.5 person-days (20 hours).
export function inUnitsWords(
  column: Column<never>,
  view: Pick<View, "units" | "places">,
  record: object,
): string | undefined {
  const { units } = column;
  if (units === undefined) return undefined;
  const value = column.value(record as never) as string;
  if (value === "") return undefined;
  const kept = spelledOut(column, units.offered[0], value);
  const shown = shownInView(column, units, view);
  const shownValue = shown.column.value(record as never) as string;
  return shown.unit.key === units.offered[0].key || Number(shownValue) <= 0
    ? kept
    : `${spelledOut(shown.column, shown.unit, shownValue)} (${kept})`;
}

// A record's details beside its table: its name as the panel's heading, marked with the draft of the
// record as a whole and its facts, and with its name's draft, then the ⋯ of the
// record's menu, where the table beside offers one; focus goes to the name as each record opens.
// Its sections scroll under the heading.
export function RecordPanel({
  id,
  titleId,
  recordId,
  title,
  narrow,
  draft,
  nameDraft,
  facts,
  subtitle,
  colour = null,
  onClose,
  children,
}: {
  id: string;
  titleId: string;
  recordId: string;
  title: string;
  // The record's colour, as a square before its name, as its table's row shows it.
  colour?: string | null;
  // The line under the title, such as the record's key.
  subtitle?: ReactNode;
  narrow: boolean;
  draft?: DraftLike | undefined;
  // The record's draft, whatever the view, which marks its name where it changes it.
  nameDraft?: Parameters<typeof DraftedValue>[0]["draft"];
  facts?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    focusSoon(titleId);
  }, [recordId, titleId]);
  // The box that scrolls stays for the next record, such as one a link opens.
  const scrolls = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    (scrolls.current as HTMLDivElement).scrollTop = 0;
  }, [recordId]);
  const menu = usePanelMenu(recordId, title);
  return (
    <SidePanelFrame
      id={id}
      titleId={titleId}
      narrow={narrow}
      title={title}
      actions={menu}
      marked={(heading) => (
        <DraftedItem draft={draft} facts={facts}>
          <DraftedValue draft={nameDraft} fields={["name"]} named="Name">
            <ColouredName colour={colour}>{heading}</ColouredName>
          </DraftedValue>
        </DraftedItem>
      )}
      subtitle={subtitle}
      close={{ label: "Close details", onClose }}
    >
      <div ref={scrolls} className={sidePanelScroll}>
        <DetailSections>{children}</DetailSections>
      </div>
    </SidePanelFrame>
  );
}

// The buttons at a details panel's foot, after its sections, for its main actions, side by side.
export function PanelButtons({ children }: { children: ReactNode }) {
  return (
    <Group gap="xs" align="flex-start">
      {children}
    </Group>
  );
}

// A details panel's sections, one under another with room between, as every panel spaces them.
export function DetailSections({ children }: { children: ReactNode }) {
  return <Stack gap="lg">{children}</Stack>;
}

// A headed section of a record's details: a list of its rows, or another body, such as a small
// table.
export function RecordSection({
  id,
  title,
  children,
  body,
}: {
  id: string;
  title: string;
} & (
  | { children: ReactNode; body?: undefined }
  | { body: ReactNode; children?: undefined }
)) {
  return (
    <section aria-labelledby={id}>
      <h3 className={classes.heading} id={id}>
        {title}
      </h3>
      {body ?? <dl className={classes.list}>{children}</dl>}
    </section>
  );
}

export function RecordLink({
  name,
  onShow,
}: {
  name: ReactNode;
  onShow: () => void;
}) {
  // A button doesn't inherit its row's weight.
  return (
    <Anchor
      component="button"
      type="button"
      ta="start"
      fw="inherit"
      onClick={onShow}
    >
      {name}
    </Anchor>
  );
}

// A record named in a details panel, by its link, which shows its details.
export interface RecordLinkItem {
  id: string;
  name: ReactNode;
  onShow: () => void;
  // Marks drawn around the link, such as its record's draft.
  around?: ((link: ReactNode) => ReactNode) | undefined;
}

// Links to records, one to a line, as a details panel lists several records.
export function RecordLinkList({
  links,
}: {
  links: readonly RecordLinkItem[];
}) {
  return (
    <Stack gap={0} align="flex-start">
      {links.map(({ id, name, onShow, around }) => {
        const link = <RecordLink name={name} onShow={onShow} />;
        return (
          <span key={id}>{around === undefined ? link : around(link)}</span>
        );
      })}
    </Stack>
  );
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
        // The live value's colour, where it has one, for its square under the drafted value.
        liveColour?: string | null;
        draft?: DraftLike | undefined;
        from?: string | undefined;
        // A warning about the live value, such as a manager who has left.
        warning?: { words: string; spoken?: string } | undefined;
        // Facts about the live value, in boxes after it, as the drafted value's are after it.
        liveFacts?: ReactNode;
        // What the live value shows in place of its value in words, where the row's children draw
        // the drafted value their own way, such as a pattern in the code font.
        liveContent?: ReactNode;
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
  // An empty live value is Live's dot alone, unless a warning stands in its place.
  const liveEmpty =
    liveUnder !== undefined &&
    liveUnder.warning === undefined &&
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
  return (
    <div
      className={[
        classes.row,
        onClick === undefined ? "" : classes.editable,
      ].join(" ")}
      data-field={editing?.open === true || undefined}
      onClick={onClick}
    >
      <dt id={labelId(column, scope)} className={classes.label}>
        {showOn === undefined ? (
          column.label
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
                    {children ?? (
                      <Value
                        column={column}
                        value={value}
                        drafted={drafted}
                        plainEmpty={emptyColour !== null}
                        onOpenNote={start}
                      />
                    )}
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
          <Text id={problemId(column, scope)} c="red" size="sm" mt={4}>
            {editing.problem}
          </Text>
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

// A record's details from its table's columns, in the table's order, each a row with the column's
// label, the record's value, its colour and its draft's marks, and a pencil where it can be changed:
// the record as the Draft view shows it, its draft whatever the view, which marks each value it
// changes, and the record as it is live, for a changed value's colour under it.
export function ColumnRows<Rec extends GridRecord, Change>({
  columns,
  shown,
  draft,
  live,
  changeOf,
  actionOf = () => undefined,
}: {
  columns: readonly Column<Rec, Change>[];
  shown: Rec;
  draft: NonNullable<Rec["draft"]> | undefined;
  live: Rec;
  // What opens a change to a column's value, such as a dialog, where it may be changed.
  changeOf: (column: Column<Rec, Change>) => (() => void) | undefined;
  // A control of its own for a value with no pencil, such as a menu of ways to change it.
  actionOf?: (column: Column<Rec, Change>) => ReactNode;
}) {
  return (
    <>
      {columns.map((column) => {
        const value = column.value(shown);
        const change = changeOf(column);
        return (
          <Row
            key={column.key}
            column={column}
            value={value}
            colour={colourOf(column, shown)}
            showOn={column.showOn?.(shown)}
            // A record a draft adds has no live value, so none of its values is changed.
            changed={
              draft !== undefined &&
              draft.action !== "created" &&
              draft.changed.includes(column.key)
                ? {
                    live: column.live(draft),
                    liveColour: colourOf(column, live),
                    liveFacts: column.facts?.(live),
                    // A value another record's draft changes is marked by that draft.
                    draft: cellDraftOf(shown.cellDrafts, column) ?? draft,
                  }
                : undefined
            }
            marked={cellDraftOf(shown.cellDrafts, column) ?? draft}
            elsewhere={column.changedElsewhere?.(shown)}
            facts={column.facts?.(shown)}
            action={
              change === undefined ? (
                actionOf(column)
              ) : (
                <ActionIcon {...changeButton(column.label)} onClick={change} />
              )
            }
          >
            {column.details?.(shown) ??
              (isEmpty(value) ? undefined : column.content?.(shown))}
          </Row>
        );
      })}
    </>
  );
}

const noChange = () => undefined;

// The details of a record with no drafts that is changed only in its dialogs, never in its panel:
// its key, the table's columns under Details, then any sections of its own.
export function LiveRecordPanel<Rec extends GridRecord & { name: string }>({
  id,
  record,
  columns,
  recordKey,
  facts,
  narrow,
  onClose,
  children,
}: {
  id: string;
  record: Rec;
  columns: readonly Column<Rec, never>[];
  recordKey: RecordKeyOf | undefined;
  // Facts after its name, such as This account.
  facts?: ReactNode;
  narrow: boolean;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <RecordPanel
      id={id}
      titleId={`${id}-title`}
      recordId={record.id}
      title={record.name}
      subtitle={recordKey && <RecordKey record={recordKey} />}
      facts={facts}
      narrow={narrow}
      onClose={onClose}
    >
      <RecordSection id={`${id}-details`} title="Details">
        <ColumnRows
          columns={columns}
          shown={record}
          draft={undefined}
          live={record}
          changeOf={noChange}
        />
      </RecordSection>
      {children}
    </RecordPanel>
  );
}

export function RecordName({ record }: { record: Identified }) {
  return (
    <>
      {record.externalId != null && (
        <>
          <Text span inherit c="dimmed">
            {record.externalId}
          </Text>{" "}
        </>
      )}
      {record.name}
    </>
  );
}

// The records a column names, each a link following it, as every record's details draw them.
export function RecordLinks({
  column,
  ids,
  onShow,
}: {
  column: Pick<Column<never, never>, "choices" | "named">;
  ids: readonly string[];
  onShow: (id: string) => void;
}) {
  const named = column.choices.filter(({ id }) => ids.includes(id));
  return (
    <RecordLinkList
      links={named.map(({ id, label }) => ({
        id,
        name: (
          <RecordName
            record={
              column.named?.find((record) => record.id === id) ?? {
                id,
                name: label,
              }
            }
          />
        ),
        onShow: () => {
          onShow(id);
        },
      }))}
    />
  );
}
