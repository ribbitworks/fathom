// SPDX-License-Identifier: Apache-2.0

// A month's cell on Capacity edited in place, on People and Features alike: its lines, each change
// saved from that month on as its allocation's draft, all in one change set.

import {
  type Allocation,
  type AllocationChange,
  pastMonthsRefusal,
} from "@fathom/shared";
import type { ReactNode } from "react";
import {
  type LinedRow,
  madePercentage,
  percentageOn,
  sideOf,
} from "./allocation-rows.ts";
import { holderOf } from "./allocation-draft-words.ts";
import type { EditorProps } from "./cell-kinds.tsx";
import { formatMonth } from "./day-formats.ts";
import {
  type LineChange,
  type LineChoice,
  type MonthLine,
  MonthLinesEditor,
} from "./month-lines-editor.tsx";
import type { MonthRow } from "./team-months.tsx";

// The lines a month's editor starts with: each the month holds, as drafted, leaving out work a
// draft takes off.
export const editableLines = (
  row: Pick<LinedRow, "allocated">,
  month: string,
): MonthLine[] =>
  (row.allocated.get(month) ?? [])
    .filter((line) => percentageOn(line, "drafted") > 0)
    .map(({ key, name, colour, percentage }) => ({
      key,
      name,
      colour,
      percentage,
    }));

// Who or what a change is for, as the allocation names it.
export type ChangeSubject = Omit<
  AllocationChange,
  "percentage" | "from" | "to"
>;

export interface MonthEdits<Row, Choice extends LineChoice = LineChoice> {
  // The row's name, as the editor's title and its pencil say it.
  name: (row: Row) => string;
  // Whether the row's month may change, besides the month being past and the row drawn as drafted.
  allows: (row: Row) => boolean;
  // Why the row's month can only have its lines ended, where the server refuses any other change.
  endsOnly?: (row: Row) => string | undefined;
  lines: (row: Row) => MonthLine[];
  // What the empty line finds, read as the editor opens, so the grid isn't drawn again for it.
  useChoices: (row: Row) => readonly Choice[];
  // The allocation a line names, from the row, the line's key and the choices it may be one of.
  subject: (row: Row, key: string, choices: readonly Choice[]) => ChangeSubject;
  save: (changes: readonly AllocationChange[], failure: string) => void;
  // What the empty line adds, as its placeholder says it.
  adds: string;
}

function MonthEditor<Row, Choice extends LineChoice>({
  row,
  month,
  title,
  edits,
  props,
  under,
}: {
  row: Row;
  month: string;
  title: string;
  edits: MonthEdits<Row, Choice>;
  props: EditorProps;
  under: ReactNode;
}) {
  const choices = edits.useChoices(row);
  return (
    <MonthLinesEditor
      id={props.id}
      title={title}
      adds={edits.adds}
      lines={edits.lines(row)}
      choices={choices}
      typed={props.typed}
      endsOnly={edits.endsOnly?.(row)}
      under={under}
      onCancel={props.onCancel}
      onDone={(changes: LineChange[], how) => {
        if (changes.length > 0) {
          edits.save(
            changes.map(({ key, percentage }) => ({
              ...edits.subject(row, key, choices),
              percentage: percentage as AllocationChange["percentage"],
              from: month,
            })),
            `Fathom could not change the allocations of ${edits.name(row)} in ${formatMonth(month)}.`,
          );
        }
        // The value is left as it was, so the grid moves on without saving anything itself.
        props.onDone(props.value, how);
      }}
    />
  );
}

// A month column's editor: offered from the current month on, under a Draft view that shows drafts,
// on a row drawn as drafted.
export function monthEdits<Row extends LinedRow, Choice extends LineChoice>(
  month: string,
  currentMonth: string,
  drafts: boolean,
  edits: MonthEdits<Row, Choice>,
  // What the cell shows, kept under its editor.
  content?: (row: Row) => ReactNode,
) {
  const title = (row: Row) => `${edits.name(row)}, ${formatMonth(month)}`;
  return {
    label: (row: Row) => `Change ${title(row)}`,
    offered: (row: Row) =>
      drafts &&
      month >= currentMonth &&
      sideOf(row) === "drafted" &&
      edits.allows(row),
    editor: (row: Row, props: EditorProps): ReactNode => (
      <MonthEditor
        row={row}
        month={month}
        title={title(row)}
        edits={edits}
        props={props}
        under={content?.(row)}
      />
    ),
  };
}

// A month column for those who allocate: read only before the current month, with its
// editor from then on.
export function withMonthEdits<
  Row extends LinedRow,
  Choice extends LineChoice,
  Col extends {
    content?: ((row: Row) => ReactNode) | undefined;
  },
>(
  column: Col,
  month: string,
  currentMonth: string,
  drafts: boolean,
  edits: MonthEdits<Row, Choice>,
) {
  const past = month < currentMonth;
  return {
    ...column,
    readOnlyIn: () => (past ? pastMonthsRefusal : undefined),
    edits: monthEdits(month, currentMonth, drafts, edits, column.content),
  };
}

// Each holder's share of a month, as drafted, as a choice's description says it.
export function monthTotals(
  allocations: readonly Allocation[],
  month: string,
): ReadonlyMap<string, number> {
  const totals = new Map<string, number>();
  for (const allocation of allocations) {
    const holder = holderOf(allocation);
    const share = madePercentage(allocation, month);
    if (share !== null) totals.set(holder, (totals.get(holder) ?? 0) + share);
  }
  return totals;
}

// The people and planned hires the empty line of a work's month finds: each employed that month,
// with their month's total, and a planned hire not yet expected turned off.
export function holderChoices(
  holders: readonly Pick<
    MonthRow,
    "personId" | "name" | "madeName" | "plannedHire" | "expected" | "outside"
  >[],
  totals: ReadonlyMap<string, number>,
  month: string,
): LineChoice[] {
  const named = formatMonth(month);
  return holders.flatMap((holder): LineChoice[] => {
    const label = holder.madeName ?? holder.name;
    const group = holder.plannedHire === true ? "Planned hires" : "People";
    if (holder.expected !== undefined && month < holder.expected) {
      return [
        {
          value: holder.personId,
          label,
          group,
          filledIn: holder.madeName !== undefined,
          turnedOff: `Expected ${formatMonth(holder.expected)}`,
        },
      ];
    }
    if (holder.outside.has(month)) return [];
    const total = totals.get(holder.personId);
    return [
      {
        value: holder.personId,
        label,
        group,
        filledIn: holder.madeName !== undefined,
        description:
          total === undefined
            ? `Not allocated in ${named}`
            : `${String(total)}% allocated in ${named}`,
      },
    ];
  });
}
