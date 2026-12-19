// SPDX-License-Identifier: Apache-2.0

// The allocations grid: who is allocated to what, month by month, with each month's total against
// the time available.

import { joiner } from "./exports.ts";
import {
  type Allocation,
  allocatedTotal,
  type Capacity,
  allocationsSchema,
  byName,
  loadMark,
  type LoadMark,
  monthCapacity,
  type Show,
  summedCapacity,
  type TeamMonths,
  wholeMonth,
} from "@fathom/shared";
import { VisuallyHidden } from "@mantine/core";
import { queryOptions } from "@tanstack/react-query";
import type { ReactNode } from "react";
import styles from "./allocation-lines.module.css";
import { allocatedToGrouping } from "./allocation-groups.ts";
import {
  allocatableIn,
  type AllocatedWork,
  type AllocationLine,
  type AllocationRow,
  type DraftedWork,
  type LinedRow,
  holdsMonth,
  type OutsideWords,
  outsideWords,
  percentageOn,
  recordSide,
  type Side,
  sideOf,
  totalsSide,
} from "./allocation-rows.ts";
import { getJson } from "./api.ts";
import { unitWords } from "./effort.ts";
import { plainButtonClass } from "./mantine-classes.ts";
import { share } from "./metrics.ts";
import { decimal } from "./numbers.ts";
import type { CellChange } from "./cell-kinds.tsx";
import { recordTableClasses } from "./page-styles.ts";
import type { RecordTable, RowGrouping, RowTotals } from "./record-table.ts";
import { rankOfNone } from "./row-groups.ts";
import { draftedWorkPhrase } from "./allocation-draft-words.ts";
import { allocatedHours, countedOver, WorkFacts } from "./allocated-work.tsx";
import { ColouredName } from "./colour-swatch.tsx";
import { opensFromCell } from "./grid-clicks.ts";
import { formatMonth } from "./day-formats.ts";
import { besideLive } from "./draft-marks.ts";
import {
  changedPartClass,
  DraftedPartItem,
  MarkedItem,
  partLineClass,
  viewedDraft,
} from "./status-mark.tsx";
import { DraftedValue, LiveValue } from "./drafted-value.tsx";
import { tipAttribute } from "./table-tips.tsx";
import { monthGridTable, monthGroupings, peopleRows } from "./team-months.tsx";

export const allocationsQuery = queryOptions({
  queryKey: ["allocations"],
  queryFn: () => getJson("/api/allocations", allocationsSchema),
});

const marks: Record<LoadMark, { words: string }> = {
  over: { words: "Over" },
  under: { words: "Under" },
};

const totalWords = (total: number) => `Total ${String(total)}%`;

// How far a month is from a whole month, such as +25% or −90%, with a minus sign rather than a hyphen.
const offWholeMonth = (total: number) =>
  total > wholeMonth
    ? `+${String(total - wholeMonth)}%`
    : `\u2212${String(wholeMonth - total)}%`;

export function monthTotal(
  lines: readonly AllocationLine[],
  side: Side,
): number {
  return allocatedTotal(
    lines.map((line) => ({
      meaning: line.meaning,
      percentage: percentageOn(line, side),
    })),
  );
}

// A month's total, and its mark as its cell shows it, from the current month on. A month outside
// someone's employment is never marked, since its lines don't count.
function monthMark({
  lines,
  month,
  currentMonth,
  allocatable,
  employed,
  side,
}: {
  lines: readonly AllocationLine[];
  month: string;
  currentMonth: string;
  allocatable: boolean;
  employed: boolean;
  side: Side;
}): { total: number; mark: LoadMark | undefined } {
  const total = monthTotal(lines, side);
  return {
    total,
    mark: employed
      ? loadMark({ total, month, currentMonth, allocatable })
      : undefined,
  };
}

// The marks a record's own row shows in the months given, from the current month on.
export function marksFrom(
  row: AllocationRow,
  months: readonly string[],
  currentMonth: string,
  show: Show,
): ReadonlySet<LoadMark> {
  const side = recordSide(show);
  return new Set(
    months.flatMap((month) => {
      if (!holdsMonth(row, month)) return [];
      const { mark } = monthMark({
        lines: row.allocated.get(month) ?? [],
        month,
        currentMonth,
        allocatable: allocatableIn(row, month),
        employed: !row.outside.has(month),
        side,
      });
      return mark === undefined ? [] : [mark];
    }),
  );
}

// When a month outside a row's time is, such as "last month Jan 2027", for a line's tip and read
// aloud after its warning.
const outsideWhen = ({ words, month }: OutsideWords) =>
  `${words === "Not started" ? "first" : "last"} month ${formatMonth(month)}`;

// A month outside a row's time in full, such as "Left: last month Jan 2027".
export const outsideTipWords = (outside: OutsideWords) =>
  `${outside.words}: ${outsideWhen(outside)}`;

export function AllocationLines({
  lines,
  month,
  currentMonth,
  allocatable,
  employed = true,
  show,
  side,
  outside,
  onOpen,
  foot,
}: {
  // Whether the month is in someone's employment; a month outside it holds lines that don't count.
  employed?: boolean;
  // The last line in place of a person's load, such as a work's Short or Over against its team size.
  foot?: ReactNode;
  // For a month outside someone's employment: Left or Not started, and the month it's after or
  // before, which each line warns of.
  outside?: OutsideWords | undefined;
  // Opens a line's allocation's details, for those who allocate, given how to put focus back on the
  // cell; a Live row's lines open nothing.
  onOpen?:
    | ((workId: string, focusBack: () => void, keepsFocus: boolean) => void)
    | undefined;
  lines: readonly AllocationLine[];
  month: string;
  currentMonth: string;
  allocatable: boolean;
  show: Show;
  side: Side;
}) {
  const { total, mark } = monthMark({
    lines,
    month,
    currentMonth,
    allocatable,
    employed,
    side,
  });
  // A work's foot stands in place of a person's load. The key is one of the union's own.
  const marked =
    // eslint-disable-next-line security/detect-object-injection
    mark === undefined || foot !== undefined ? undefined : marks[mark];
  if (lines.length === 0 && marked === undefined && foot === undefined)
    return null;
  return (
    <div className={styles.lines}>
      {lines.map(
        ({
          key,
          name,
          tip,
          rename,
          meaning,
          colour,
          percentage,
          drafted,
          draft,
          shownLive,
          inLiveRow,
        }) => {
          // A Live row shows the work as it is, so only the drafted row warns of it.
          const warns = inLiveRow === true ? undefined : outside;
          // What the box after the name says: a warning, or that the work is possible, so the month
          // doesn't count it, except on a work's own row, which is all that work.
          const boxed =
            warns !== undefined
              ? {
                  tone: "warning" as const,
                  words: warns.words,
                  spoken: outsideWhen(warns),
                }
              : meaning === "possible" && foot === undefined
                ? {
                    tone: "planned" as const,
                    words: "Possible",
                    spoken: "not counted",
                  }
                : undefined;
          const coloured = <ColouredName colour={colour}>{name}</ColouredName>;
          // Most lines have no draft, and a grid draws hundreds, so only one that has is wrapped in
          // its marks.
          const named =
            draft === undefined && rename === undefined ? (
              coloured
            ) : (
              <DraftedPartItem draft={draft} part={drafted} live={shownLive}>
                {inLiveRow === true ? (
                  <LiveValue draft={rename} fields={["name"]}>
                    {coloured}
                  </LiveValue>
                ) : (
                  <DraftedValue draft={rename} fields={["name"]} named="Name">
                    {coloured}
                  </DraftedValue>
                )}
              </DraftedPartItem>
            );
          const opens = onOpen !== undefined && inLiveRow !== true;
          const nameNode = opens ? (
            <button
              type="button"
              // Reached from the row's menu by keyboard; a click on it opens it, by its cell. It
              // holds the draft's mark too, so the name and its mark stay on one line.
              tabIndex={-1}
              className={[plainButtonClass, styles.opens, partLineClass].join(
                " ",
              )}
              aria-label={`Show details of ${name}`}
              onClick={(event) => {
                const cell = event.currentTarget.closest("td");
                // The arrows move from the cell.
                cell?.focus();
                opensFromCell(event, (keepsFocus) => {
                  onOpen(
                    key,
                    () => {
                      cell?.focus();
                    },
                    keepsFocus,
                  );
                });
              }}
            >
              {named}
            </button>
          ) : (
            named
          );
          return (
            <div
              key={key}
              className={[
                styles.line,
                drafted === "removed" && shownLive !== true
                  ? recordTableClasses.struck
                  : "",
                inLiveRow === true ? "" : changedPartClass(drafted, show),
              ].join(" ")}
              {...{
                [tipAttribute]:
                  warns === undefined
                    ? tip
                    : `${tip}. ${outsideTipWords(warns)}`,
              }}
            >
              <span
                className={[
                  styles.name,
                  // Each part that cuts the line short gives its dot room to hang back.
                  partLineClass,
                  warns === undefined ? "" : styles.warned,
                  inLiveRow !== true &&
                  besideLive(show) &&
                  viewedDraft(rename, show).draft !== undefined
                    ? recordTableClasses.changedValue
                    : "",
                ].join(" ")}
              >
                {boxed === undefined ? (
                  nameNode
                ) : (
                  // The name is cut short before its box, which always shows.
                  <MarkedItem
                    tone={boxed.tone}
                    words={boxed.words}
                    spoken={boxed.spoken}
                  >
                    <span
                      className={[styles.warnedName, partLineClass].join(" ")}
                    >
                      {nameNode}
                    </span>
                  </MarkedItem>
                )}
              </span>
              <span>{percentage}%</span>
            </div>
          );
        },
      )}
      {foot}
      {/* Only a month off a whole month has a last line, so a whole month reads alike with one feature
          or several. */}
      {marked !== undefined && (
        <div
          className={[styles.line, styles.total, styles.marked].join(" ")}
          {...(total === 0 ? {} : { [tipAttribute]: totalWords(total) })}
        >
          {total === 0 ? (
            <span>Not allocated</span>
          ) : (
            <>
              <span>{marked.words}</span>
              <span>{offWholeMonth(total)}</span>
              <VisuallyHidden>, {totalWords(total)}</VisuallyHidden>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// The hours some lines deliver in their month, at their percentages on the side given.
export const monthHoursOf = (
  lines: readonly AllocationLine[],
  side: Side,
): number =>
  lines.reduce(
    (total, line) =>
      total + (percentageOn(line, side) * line.monthHours) / wholeMonth,
    0,
  );

// Grouped by the feature or activity each row is for, by name, then those allocated to nothing.
// Work the reader can't read is one group of its kind, named only by its kind, as its filter's
// choice is.
function groupedByWork(
  works: readonly AllocatedWork[],
  factsOf: (work: AllocatedWork) => ReactNode,
): RowGrouping<AllocationRow> {
  const groups = new Map(
    [...works]
      .sort((first, second) =>
        byName({ name: first.tip }, { name: second.tip }),
      )
      .map((work, rank) => [
        work.id,
        work.unseen === true
          ? { key: work.choice, label: work.name, rank }
          : {
              key: work.id,
              label: work.tip,
              rank,
              colour: work.colour,
              facts: factsOf(work),
            },
      ]),
  );
  return {
    key: allocatedToGrouping,
    label: "Allocated to",
    holds: "names",
    of: ({ work }) => [
      (work === undefined ? undefined : groups.get(work)) ?? {
        key: "not-allocated",
        label: "Not allocated",
        rank: rankOfNone,
      },
    ],
  };
}

// A month's lines in an export: each with its share, less those a draft takes off, which the cell
// strikes through.
export const linesInFile = (row: LinedRow, month: string): string =>
  row.allocated
    .get(month)
    ?.filter(
      ({ drafted, shownLive }) => drafted !== "removed" || shownLive === true,
    )
    .map(({ name, percentage }) => `${name} ${String(percentage)}%`)
    .join(joiner) ?? "";

// Each allocation a row's draft changes, in the words the Drafts page says it in, asked only of a
// drafted row, which has its drafted work.
export const draftedWorkFields = (row: LinedRow) =>
  (row.draftedWork as readonly DraftedWork[]).map((drafted) => ({
    key: drafted.key,
    field: { field: drafted.key, oldValue: null, newValue: null },
    phrase: draftedWorkPhrase(drafted),
  }));

export function allocationMonthsTable({
  teamMonths,
  works,
  allocations,
  managers,
  currentMonth,
  show,
  byWork,
  offersWork,
  bufferPercent,
  monthHours,
  onLine,
}: {
  // Opens an allocation's details from a click on its line, for those who allocate.
  onLine?:
    | ((
        row: AllocationRow,
        workId: string,
        focusBack: () => void,
        keepsFocus: boolean,
      ) => void)
    | undefined;
  teamMonths: TeamMonths;
  works: readonly AllocatedWork[];
  allocations: readonly Allocation[];
  // The planning settings' Default buffer, which Remaining includes, for a reader sent it.
  bufferPercent?: number | undefined;
  // The hours a whole month gives, which the people allocated to a work are worked out from.
  monthHours?: number | undefined;
  // Whether the rows are grouped by what each is allocated to, whose totals are hours.
  byWork: boolean;
  // Whether it may be, for a reader who sees the planning settings, since its hours tell them.
  offersWork: boolean;
  // The managers to group by, for roles that may group by manager.
  managers: readonly { id: string; name: string }[] | undefined;
  currentMonth: string;
  show: Show;
}): RecordTable<AllocationRow, CellChange, CellChange> {
  const choiceOf = new Map(works.map(({ id, choice }) => [id, choice]));
  return {
    ...monthGridTable<AllocationRow>({
      rows: peopleRows,
      months: teamMonths.months,
      currentMonth,
      label: "Allocations by month",
      // Offered by their tips, as activities may share a name; work the reader can't read is one
      // choice of its kind, since they can't tell it apart.
      choices: works.map(({ id, tip }) => ({ id, name: tip })),
      // Every value a month holds names work the allocations list.
      choiceOf: (id) => choiceOf.get(id) as string,
      filter: {
        button: "Allocations",
        label: "Allocated to",
        none: "Not allocated",
      },
      content: (row, month) =>
        holdsMonth(row, month) && (
          <AllocationLines
            onOpen={
              onLine &&
              ((workId, focusBack, keepsFocus) => {
                onLine(row, workId, focusBack, keepsFocus);
              })
            }
            lines={row.allocated.get(month) ?? []}
            month={month}
            currentMonth={currentMonth}
            // A row for one feature holds part of someone's month, so their load isn't marked on it.
            allocatable={!byWork && allocatableIn(row, month)}
            employed={!row.outside.has(month)}
            show={show}
            side={sideOf(row)}
            outside={outsideWords(row, teamMonths.months, month)}
          />
        ),
      inFile: linesInFile,
      readOnly: () => true,
      groupings: [
        ...monthGroupings<AllocationRow>(managers, teamMonths),
        ...(offersWork
          ? [
              groupedByWork(works, (work) => (
                <WorkFacts
                  work={work}
                  allocated={
                    work.effort === undefined
                      ? 0
                      : allocatedHours(
                          allocations,
                          work.id,
                          countedOver(work.effort, show, currentMonth),
                          show,
                        )
                  }
                  show={show}
                  bufferPercent={bufferPercent}
                  monthHours={monthHours}
                />
              )),
            ]
          : []),
      ],
    }),
    draftFields: draftedWorkFields,
    totals: byWork ? workTotals(show) : capacityTotals(show),
  };
}

const rowCapacity = (row: AllocationRow, month: string, show: Show) =>
  monthCapacity({
    total: monthTotal(row.allocated.get(month) ?? [], totalsSide(show)),
    allocatable: allocatableIn(row, month),
  });

// A month's capacity over some rows, counting each person's month once, though they have a row
// under each of several groups.
export function capacityOf(
  rows: readonly AllocationRow[],
  month: string,
  show: Show,
): Capacity {
  const once = new Map(
    rows
      .filter((row) => allocatableIn(row, month))
      .map((row) => [row.personId, rowCapacity(row, month, show)]),
  );
  return summedCapacity([...once.values()]);
}

// A month's total in one number, starting where the lines it sums do.
export function MonthTotal({ children }: { children: string }) {
  return <div className={styles.start}>{children}</div>;
}

const personMonths = unitWords["person-months"];

// A month's capacity, with the unit in its tip and read aloud, since the heading names it by its
// code alone.
export function CapacityTotal({ allocated, available }: Capacity) {
  if (available === 0) return null;
  const [of, from] = [allocated / wholeMonth, available / wholeMonth];
  const unit = from === 1 ? personMonths.one : personMonths.name;
  const shared = share(allocated, available);
  return (
    <div
      className={styles.lines}
      {...{
        [tipAttribute]: `${decimal(of)} of ${decimal(from)} ${unit} allocated: ${shared}`,
      }}
    >
      <span>
        {decimal(of)} of {decimal(from)}
        <VisuallyHidden> {unit} allocated</VisuallyHidden>
      </span>
      <span>{shared}</span>
    </div>
  );
}

// Under each feature, the hours its allocations give it each month, and those of every feature.
function workTotals(show: Show): RowTotals<AllocationRow> {
  return {
    label: "Allocated",
    overall: "Allocated, all work",
    cell: (rows, month) => (
      <MonthTotal>
        {`${decimal(
          rows.reduce(
            // Rows under what someone is allocated to hold every month.
            (total, row) =>
              total +
              monthHoursOf(row.allocated.get(month) ?? [], totalsSide(show)),
            0,
          ),
        )} h`}
      </MonthTotal>
    ),
  };
}

function capacityTotals(show: Show): RowTotals<AllocationRow> {
  return {
    label: `Total, ${personMonths.name}`,
    overall: `Organization, ${personMonths.name}`,
    cell: (rows, month) => <CapacityTotal {...capacityOf(rows, month, show)} />,
  };
}
