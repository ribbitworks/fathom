// SPDX-License-Identifier: Apache-2.0

// The Metrics panel beside a table: its rows counted, shared out and added up by one column's
// groups or two crossed.

import {
  CheckIcon,
  SegmentedControl,
  Select,
  Table,
  Text,
} from "@mantine/core";
import { type ReactNode, useState } from "react";
import { inSentence } from "./draft-marks.ts";
import { hiddenRowWords } from "./hidden-rows.ts";
import { RecordName } from "./record-details.tsx";
import {
  type DraftLike,
  liveWords,
  rejectedChangeWords,
  waitingWords,
} from "./draft-marks.ts";
import { MarkedFigure, MarkedItem, type Tone } from "./status-mark.tsx";
import classes from "./metrics.module.css";
import { numberShown } from "./cell-kinds.tsx";
import { exportHeading } from "./exports.ts";
import {
  type Counts,
  countRows,
  type FigureMove,
  figureMoves,
  type Group,
  groupsFor,
  metricsPanelId,
  metricsTitleId,
  share,
} from "./metrics.ts";
import { count } from "./numbers.ts";
import { SidePanelFrame, useNarrow } from "./side-panel.tsx";
import { Tipped } from "./table-tips.tsx";
import type { TableColumn } from "./table-view.ts";

// Some rows and the columns to read them by.
export interface CountedRows<Row> {
  rows: readonly Row[];
  columns: readonly TableColumn<Row>[];
}

// The rows counted, as the Draft menu shows them, and the same rows as `countedRecords` gives them
// to tell what moves each figure: while drafts show, as published, as waiting and live; live only,
// as the drafts will make them, with and without the user's own unpublished changes.
export interface CountedDrafts<Row> {
  rows: readonly Row[];
  drafted?: { published: CountedRows<Row>; waiting: CountedRows<Row> };
  live?: CountedRows<Row> | undefined;
  toCome?: { coming: CountedRows<Row>; published: CountedRows<Row> };
  besideLive: boolean;
}

const aChange: DraftLike = { action: "changed", state: "waiting" };
const yours: DraftLike = { ...aChange, unpublished: true };
// The dot of what moves a figure, as a value's dot shows that draft in each view, and its words.
const figureMarks: Record<FigureMove, { tone: Tone; words: string }> = {
  unpublished: { tone: "private", words: waitingWords(yours) },
  rejected: { tone: "rejected", words: rejectedChangeWords },
  waiting: { tone: "draft", words: waitingWords(aChange) },
  live: { tone: "live", words: waitingWords(aChange) },
  liveUnpublished: { tone: "live", words: waitingWords(yours) },
};

type FigureMark = { tone: Tone; tip: string } | undefined;

function markOf(moves: readonly FigureMove[]): FigureMark {
  // The keys are the union's own.
  // eslint-disable-next-line security/detect-object-injection
  const marks = moves.map((move) => figureMarks[move]);
  const [first] = marks;
  if (first === undefined) return undefined;
  const words = marks.map((mark) => mark.words).join(" ");
  return {
    tone: first.tone,
    tip: first.tone === "live" ? liveWords(words) : words,
  };
}

// One dot, the first kind's, and a tip naming every kind that moves the figure, each made once, as
// the few lists of kinds are shared by every figure drawn.
const marksMade = new Map<string, FigureMark>();
function figureMark(moves: readonly FigureMove[]): FigureMark {
  const key = moves.join(" ");
  if (!marksMade.has(key)) marksMade.set(key, markOf(moves));
  return marksMade.get(key);
}

// A figure, after the dot of what moves it, if anything, and semibold where drafts show beside live,
// as a value a draft changes is, with the live one under it, after Live's green dot, when it differs
// or drafts move it, so a figure drafts leave as it is lines up with those beside it.
function Figure({
  now,
  moves,
  live,
  besideLive,
}: {
  now: string;
  moves: readonly FigureMove[];
  live: string | undefined;
  besideLive: boolean;
}) {
  const beside = besideLive && moves.length > 0;
  return (
    <>
      <MarkedFigure mark={figureMark(moves)}>
        <span className={beside ? classes.moved : undefined}>{now}</span>
      </MarkedFigure>
      {live !== undefined && (live !== now || beside) && (
        <Text component="span" fz="xs" c="dimmed" className={classes.live}>
          <MarkedItem tone="live">{live}</MarkedItem>
        </Text>
      )}
    </>
  );
}

// A column's name ending in an s, but not in ss, is, or us, is taken as plural; Fathom keeps no
// plural for a column's name, so another reads as its choices.
const isPlural = (name: string) => /(?<![siu])s$/u.test(name);

function GroupName({ group }: { group: Group }) {
  return group.record === undefined ? (
    group.label
  ) : (
    <RecordName record={group.record} />
  );
}

// A dimmed line under the counts, saying what they leave out or count twice.
function MetricsNote({ children }: { children: ReactNode }) {
  return (
    <Text fz="xs" c="dimmed" mt="xs">
      {children}
    </Text>
  );
}

function CountsInEach({
  one,
  column,
}: {
  one: string;
  column: { label: string; kind: string };
}) {
  const named = inSentence(column.label);
  const things = column.kind === "record" ? "records" : "choices";
  return (
    <MetricsNote>
      A {one} in several {isPlural(column.label) ? named : `${named} ${things}`}{" "}
      counts in each.
    </MetricsNote>
  );
}

type Measure = "count" | "share" | "sum";

// What a column added up is called in the panel, as in an export: its name, and its unit's code,
// such as Effort (PD).
const addedLabel = exportHeading;

// A total or an average as the column shows its numbers.
const amountShown = (column: TableColumn<never>, amount: number) =>
  column.sum?.shown?.(amount) ?? numberShown(column, amount);

export function MetricsPanel<Row>({
  one,
  noun,
  countKinds,
  hiddenRows,
  rows,
  live,
  drafted,
  toCome,
  besideLive,
  offered,
  breakdown,
  onBreakdown,
  summable,
  sum,
  onSum,
  onClose,
}: {
  // What the rows are, one and several, such as "person" and "people".
  one: string;
  noun: string;
  // For rows of several kinds, how many of each a count holds, such as "150 people and 6 planned
  // hires".
  countKinds?: ((rows: readonly Row[]) => string) | undefined;
  // How many rows the role can't see, which no figure counts.
  hiddenRows?: number | undefined;
  // The columns rows may be broken down by.
  offered: readonly TableColumn<Row>[];
  breakdown: readonly string[];
  onBreakdown: (keys: string[]) => void;
  // The number columns that may be added up, and the key of the one that is, or empty for none.
  summable: readonly TableColumn<Row>[];
  sum: string;
  onSum: (key: string) => void;
  onClose: () => void;
} & CountedDrafts<Row>) {
  const narrow = useNarrow();
  const [measure, setMeasure] = useState<Measure>("count");
  const notCounted = hiddenRowWords(hiddenRows)?.notCounted;
  const by = breakdown.flatMap((key) =>
    offered.filter((column) => column.key === key),
  );
  const liveBy = by.flatMap((column) =>
    (live?.columns ?? []).filter(({ key }) => key === column.key),
  );
  const added = summable.find((column) => column.key === sum);
  const liveAdded = live?.columns.find((column) => column.key === added?.key);
  const counts = countRows(rows, by, added);
  // A column without a live copy, such as one only drafted to be added, has no live figures.
  const liveCounts =
    live && liveBy.length === by.length
      ? countRows(live.rows, liveBy, liveAdded)
      : undefined;
  const countsOf = ({ rows: counted }: CountedRows<Row>) =>
    countRows(counted, by, added);
  const draftedCounts = drafted && {
    published: countsOf(drafted.published),
    waiting: countsOf(drafted.waiting),
  };
  const toComeCounts = toCome && {
    coming: countsOf(toCome.coming),
    published: countsOf(toCome.published),
  };
  const shownLive = besideLive ? liveCounts : undefined;
  const rowsLabel = (counted: readonly Row[]) =>
    countKinds?.(counted) ??
    `${count(counted.length)} ${counted.length === 1 ? one : noun}`;
  const capitalNoun =
    countKinds === undefined
      ? noun.charAt(0).toUpperCase() + noun.slice(1)
      : "Count";

  // The groups of one of the columns broken down by, at its place among them.
  const groupsAt = (column: TableColumn<Row>, index: number): Group[] =>
    groupsFor(
      column,
      (group) => {
        const pick = by.map((_, at) => (at === index ? group : undefined));
        return counts.of(pick) > 0 || (shownLive?.of(pick) ?? 0) > 0;
      },
      new Set([...counts.seen(index), ...(shownLive?.seen(index) ?? [])]),
    );

  // A total or an average shown, blank where no row has an amount, as an empty cell is.
  const amount = (summed: number | undefined) =>
    added === undefined || summed === undefined
      ? ""
      : amountShown(added, summed);

  // A live share is of the live rows. A total adds the amounts of the rows that have one, an average
  // is of those rows, and None counts the rest, blank when there are none.
  const figure = (
    pick: (string | undefined)[],
    measured: Measure | "average" | "none",
  ) => {
    const format = (of: Counts) => {
      const { total, valued } = of.summed(pick);
      switch (measured) {
        case "count":
          return count(of.of(pick));
        case "share":
          return share(of.of(pick), of.rows);
        case "sum":
          return amount(valued === 0 ? undefined : total);
        case "average":
          return amount(valued === 0 ? undefined : total / valued);
        case "none": {
          const missing = of.of(pick) - valued;
          return missing === 0 ? "" : count(missing);
        }
      }
    };
    const now = format(counts);
    const moves = figureMoves(
      toComeCounts
        ? {
            now,
            coming: format(toComeCounts.coming),
            comingPublished: format(toComeCounts.published),
          }
        : draftedCounts
          ? {
              now,
              published: format(draftedCounts.published),
              waiting: format(draftedCounts.waiting),
              live: liveCounts && format(liveCounts),
            }
          : { now },
    );
    return (
      <Figure
        now={now}
        moves={moves}
        live={shownLive && format(shownLive)}
        besideLive={besideLive}
      />
    );
  };
  const allLabel = "All";
  const measures: readonly (Measure | "average" | "none")[] =
    added === undefined
      ? ["count", "share"]
      : ["count", "share", "sum", "average", "none"];
  // A group's row of figures, or the whole's, under its name.
  const figuresRow = (group: string | undefined, label: ReactNode) => (
    <>
      <Table.Th scope="row" className={classes.groupName}>
        {label}
      </Table.Th>
      {measures.map((measured) => (
        <Table.Td key={measured} className={classes.number}>
          {figure([group], measured)}
        </Table.Td>
      ))}
    </>
  );

  const [first, second] = by;
  const picker = ({
    label,
    none,
    picked,
    choices,
    onPick,
    choiceLabel = ({ label: name }) => name,
  }: {
    label: string;
    none: string;
    picked: TableColumn<Row> | undefined;
    choices: typeof offered;
    onPick: (key: string | undefined) => void;
    choiceLabel?: (column: TableColumn<Row>) => string;
  }) => {
    const shown = picked === undefined ? none : choiceLabel(picked);
    return (
      // A drop-down list that opens on Enter, and cuts a long name short rather than widening the
      // panel, as the browser's own list does neither.
      <Select
        label={label}
        size="sm"
        title={shown}
        styles={{ input: { textOverflow: "ellipsis" } }}
        data={[
          { value: "", label: none },
          ...choices.map((column) => ({
            value: column.key,
            label: choiceLabel(column),
          })),
        ]}
        value={picked?.key ?? ""}
        onChange={(value) => {
          onPick(value || undefined);
        }}
        renderOption={({ option, checked }) => (
          <span className={classes.choice}>
            {checked === true && <CheckIcon className={classes.tick} />}
            <Tipped tip={option.label} className={classes.choiceName}>
              {option.label}
            </Tipped>
          </span>
        )}
      />
    );
  };

  let body;
  if (first === undefined) {
    body = undefined;
  } else if (second === undefined) {
    body = (
      <>
        <div className={classes.wide}>
          <Table className={classes.figures} tabularNums>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{first.label}</Table.Th>
                <Table.Th className={classes.number}>{capitalNoun}</Table.Th>
                <Table.Th className={classes.number}>Share</Table.Th>
                {added !== undefined && (
                  <>
                    <Table.Th className={classes.number}>
                      <Tipped
                        tip={addedLabel(added)}
                        className={classes.measuredName}
                      >
                        {addedLabel(added)}
                      </Tipped>
                    </Table.Th>
                    <Table.Th className={classes.number}>Average</Table.Th>
                    <Table.Th className={classes.number}>None</Table.Th>
                  </>
                )}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {groupsAt(first, 0).map((group) => (
                <Table.Tr key={group.id}>
                  {figuresRow(group.id, <GroupName group={group} />)}
                </Table.Tr>
              ))}
            </Table.Tbody>
            <Table.Tfoot>
              <Table.Tr>{figuresRow(undefined, allLabel)}</Table.Tr>
            </Table.Tfoot>
          </Table>
        </div>
        {first.multiple && <CountsInEach one={one} column={first} />}
      </>
    );
  } else {
    const columnsGroups = groupsAt(second, 1);
    body = (
      <>
        <SegmentedControl
          size="xs"
          mb="sm"
          aria-label="Show figures as"
          value={measure === "sum" && added === undefined ? "count" : measure}
          onChange={(value) => {
            setMeasure(value as Measure);
          }}
          data={[
            { value: "count", label: "Count" },
            { value: "share", label: "Share" },
            ...(added === undefined
              ? []
              : [{ value: "sum", label: addedLabel(added) }]),
          ]}
        />
        <div className={classes.wide}>
          <Table className={classes.figures} tabularNums>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>
                  {first.label} by {second.label}
                </Table.Th>
                {columnsGroups.map((group) => (
                  <Table.Th key={group.id} className={classes.number}>
                    <GroupName group={group} />
                  </Table.Th>
                ))}
                <Table.Th className={classes.number}>All</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {[...groupsAt(first, 0), undefined].map((row) => (
                <Table.Tr key={row?.id ?? "all"}>
                  <Table.Th scope="row" className={classes.groupName}>
                    {row === undefined ? "All" : <GroupName group={row} />}
                  </Table.Th>
                  {[...columnsGroups, undefined].map((column) => (
                    <Table.Td
                      key={column?.id ?? "all"}
                      className={classes.number}
                    >
                      {figure(
                        [row?.id, column?.id],
                        measure === "sum" && added === undefined
                          ? "count"
                          : measure,
                      )}
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </div>
        {(first.multiple || second.multiple) && (
          <CountsInEach one={one} column={first.multiple ? first : second} />
        )}
      </>
    );
  }

  return (
    <SidePanelFrame
      id={metricsPanelId}
      titleId={metricsTitleId}
      title="Metrics"
      narrow={narrow}
      close={{ label: "Close metrics", onClose }}
    >
      {/* The bar above the table announces how many rows are shown as they change. */}
      <Text fz="sm" c="dimmed" mb="sm">
        {rowsLabel(rows)}
        {besideLive && " with drafts"}
        {besideLive &&
          live !== undefined &&
          live.rows.length !== rows.length &&
          `, ${count(live.rows.length)} live`}
      </Text>
      <div className={classes.pickers}>
        {picker({
          label: "Break down by",
          none: "Choose a column",
          picked: first,
          choices: offered,
          onPick: (key) => {
            onBreakdown(
              key === undefined
                ? []
                : [key, ...by.slice(1).map((column) => column.key)].filter(
                    (picked, at, keys) => keys.indexOf(picked) === at,
                  ),
            );
          },
        })}
        {first !== undefined &&
          picker({
            label: "and by",
            none: "Nothing more",
            picked: second,
            choices: offered.filter((column) => column.key !== first.key),
            onPick: (key) => {
              onBreakdown(key === undefined ? [first.key] : [first.key, key]);
            },
          })}
        {first !== undefined &&
          summable.length > 0 &&
          picker({
            label: "Measure",
            none: "Nothing",
            picked: added,
            choices: summable,
            onPick: (key) => {
              onSum(key ?? "");
            },
            choiceLabel: addedLabel,
          })}
      </div>
      {body}
      {notCounted !== undefined && <MetricsNote>{notCounted}</MetricsNote>}
    </SidePanelFrame>
  );
}
