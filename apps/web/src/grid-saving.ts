// SPDX-License-Identifier: Apache-2.0

// Saving a cell's value, checked against its column and the record's other values, and adding the
// records typed or pasted into new rows.

import { capitalized, draftsAtOnce, roomLeft } from "@fathom/shared";
import { pastedCells } from "./pasted-cells.ts";
import type { ClipboardEvent } from "react";
import {
  clearedWords,
  columnsOn,
  emptyValue,
  isEmpty,
  keptForKind,
  kindOf,
  neverEmpty,
  onRow,
  readOnlyInCell,
} from "./grid-columns.tsx";
import type { Refusal } from "./api.ts";
import { sameValue } from "./drafts.ts";
import { pendingId } from "./grid-drafts.ts";
import type { LayoutGrid } from "./grid-layout.ts";
import {
  type Cell,
  cellAround,
  cellIdOf,
  type NewRow,
  type Row,
  type UnreadValue,
} from "./grid-places.ts";
import type {
  AnyColumn,
  Column,
  GridRecord,
  RecordTable,
  RowProblem,
} from "./record-table.ts";
import { type CellValue, standInOf } from "./table-view.ts";

// The most rows saved together, as the server adds at once.
const pasteLimit = draftsAtOnce;

// What putting a new value in a record's column comes to: nothing, when it is the value already
// there; what is wrong, with the value itself or with the record's values taken together, beside
// the others'; or the change that saves it.
export function valueChange<Rec extends GridRecord, Change>(
  recordProblem: RecordTable<Rec, Change, unknown>["recordProblem"],
  column: Column<Rec, Change>,
  kind: string,
  before: Record<string, CellValue>,
  value: CellValue,
  others: () => Record<string, CellValue>[],
): { change: Change } | { problem: RowProblem } | undefined {
  if (JSON.stringify(before[column.key]) === JSON.stringify(value)) {
    return undefined;
  }
  const problem = firstProblem(
    columnsOn([column], kind),
    () => value,
    () =>
      recordProblem(
        { ...before, [column.key]: value },
        others,
        column.key,
        before,
      ),
  );
  return problem === undefined ? { change: column.change(value) } : { problem };
}

// Whether a value is missing from a column that needs one, naming what one of its choices is called
// where its label isn't, such as Manager needed for Reports to.
const neededProblem = (column: AnyColumn, value: CellValue) =>
  column.required && isEmpty(value)
    ? `${column.choiceNoun === undefined ? column.label : capitalized(column.choiceNoun)} needed`
    : undefined;

// What is wrong with a value besides its being needed, such as a date that is not one.
const kindProblem = (column: AnyColumn, value: CellValue) =>
  kindOf(column).problem(column, value);

// What is wrong with a record's values, and in which column, when one: first any value its column
// cannot take, then the record taken whole, such as an Employee ID someone else has, and last any
// value still needed, so that a value that is wrong is named before one only missing.
function firstProblem(
  columns: readonly AnyColumn[],
  valueIn: (column: AnyColumn) => CellValue,
  whole: () => RowProblem | undefined,
): (RowProblem & { needed?: boolean }) | undefined {
  const inColumns = (check: typeof neededProblem, needed: boolean) => {
    for (const column of columns) {
      const message = check(column, valueIn(column));
      if (message !== undefined) {
        return { message, column: column.key, ...(needed ? { needed } : {}) };
      }
    }
    return undefined;
  };
  return (
    inColumns(kindProblem, false) ?? whole() ?? inColumns(neededProblem, true)
  );
}

// Everything wrong with a new record's values, as adding its row checks them, each in its column,
// or, for values taken together that name none, in the first: a value its column will not take or
// still needs, and the values taken together beside the other records', unless their column
// already names a problem.
export function newRecordProblems<Rec extends GridRecord, Change>(
  columns: readonly Column<Rec, Change>[],
  kind: string,
  values: Readonly<Record<string, CellValue>>,
  recordProblem: RecordTable<Rec, Change, unknown>["recordProblem"],
  others: () => Record<string, CellValue>[],
): (RowProblem & { column: string })[] {
  const offeredColumns = columnsOn(columns, kind);
  const inColumns = offeredColumns.flatMap(
    (column): (RowProblem & { column: string })[] => {
      const value = values[column.key] ?? emptyValue(column);
      const message =
        kindProblem(column, value) ?? neededProblem(column, value);
      return message === undefined ? [] : [{ message, column: column.key }];
    },
  );
  const whole = recordProblem({ ...values }, others);
  if (whole === undefined) return inColumns;
  const column = whole.column ?? (offeredColumns[0] as Column<Rec, Change>).key;
  return inColumns.some((problem) => problem.column === column)
    ? inColumns
    : [{ message: whole.message, column }, ...inColumns];
}

// A new row's problem while it has pasted values that couldn't be read: the first of them.
const stillUnread = (
  unread: readonly UnreadValue[],
): Pick<NewRow, "problem" | "problemAt" | "unread"> => {
  const [first] = unread;
  return first === undefined
    ? {}
    : { problem: first.message, problemAt: first.column, unread };
};

// The new rows pasted text makes, from the given column across: one for each row, with each cell's
// text matched to the column's choices by name, or taken as a web link's address, and any problem
// found.
export function pastedRows(
  text: string,
  columns: readonly AnyColumn[],
  from: number,
  firstKey: number,
  kind = "",
): NewRow[] {
  return pastedCells(text)
    .filter((cells) => cells.some((cell) => cell.trim() !== ""))
    .map((cells, index) => {
      const values: Record<string, CellValue> = {};
      const unread: UnreadValue[] = [];
      for (const [offset, cell] of cells.entries()) {
        const column = columns[from + offset];
        const content = cell.trim();
        if (
          column === undefined ||
          readOnlyInCell(column, kind) ||
          content === ""
        ) {
          continue;
        }
        // A pasted row has no record yet.
        const read = kindOf(column).pasted(
          onRow<never, AnyColumn>(column, undefined, kind, values),
          content,
        );
        if ("problem" in read)
          unread.push({ message: read.problem, column: column.key });
        else values[column.key] = read.value;
      }
      return {
        key: firstKey + index,
        values,
        ...stillUnread(unread),
      };
    });
}

export function gridSaving<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    LayoutGrid<Rec, Change, Request>,
    | "table"
    | "actions"
    | "allColumns"
    | "columns"
    | "records"
    | "defaultKind"
    | "rowKind"
    | "setAdded"
    | "setShownAs"
    | "stableId"
    | "newRows"
    | "setNewRows"
    | "nextKey"
    | "setNextKey"
    | "setProblem"
    | "setMenuFor"
    | "rowKey"
    | "at"
    | "editing"
    | "writingInPanel"
    | "setEditing"
    | "focusNew"
    | "latestNewRows"
  >,
) {
  const {
    table,
    actions,
    allColumns,
    columns,
    records,
    defaultKind,
    rowKind,
    setAdded,
    setShownAs,
    stableId,
    newRows,
    setNewRows,
    nextKey,
    setNextKey,
    setProblem,
    setMenuFor,
    rowKey,
    at,
    editing,
    writingInPanel,
    setEditing,
    focusNew,
  } = grid;
  // A new row's value in a column: what is put in it, or what the column shows on a new row of its
  // kind.
  const newValue = (newRow: NewRow, column: Column<Rec, Change>): CellValue =>
    newRow.values[column.key] ??
    column.newRowValue?.(newRow.kind ?? defaultKind) ??
    emptyValue(column);
  const valueAt = (row: Row<Rec>, column: Column<Rec, Change>) =>
    row.newRow ? newValue(row.newRow, column) : column.value(row.record);
  // An empty row's starting values stay hidden until something is typed in it, so it is not taken
  // for a record.
  const shownAt = (row: Row<Rec>, column: Column<Rec, Change>) =>
    row.newRow && emptyNewRow(row.newRow)
      ? emptyValue(column)
      : valueAt(row, column);
  // What an empty cell of a record shows in grey, if anything.
  const standInAt = (row: Row<Rec>, column: Column<Rec, Change>) =>
    row.newRow ? undefined : emptyStandInOf(column, row.record);

  // Each record's values, by column.
  const valuesOf = (record: Rec): Record<string, CellValue> =>
    Object.fromEntries(
      allColumns.map((column) => [column.key, column.value(record)]),
    );

  // Every record's and new row's values, by the record's stable identifier or the new row's key,
  // records first, read once for a save or for adding rows, and only when a record's problem needs
  // them; the new rows are those shown, or those being added, such as rows just pasted.
  const everyRowsValues = (rows: readonly NewRow[] = newRows) => {
    let read: [string, Record<string, CellValue>][] | undefined;
    return () => {
      read ??= [
        ...records.map((record): [string, Record<string, CellValue>] => [
          stableId(record),
          valuesOf(record),
        ]),
        ...rows.map((newRow): [string, Record<string, CellValue>] => [
          `new-${String(newRow.key)}`,
          newRow.values,
        ]),
      ];
      return read;
    };
  };

  // The values of every record and new row but the one named by its key among them.
  const otherValues =
    (rowsValues: () => [string, Record<string, CellValue>][], except: string) =>
    () =>
      rowsValues().flatMap(([key, values]) => (key === except ? [] : [values]));

  // The values of every record and of the new rows before the one named by its key, so of two new
  // rows that clash, such as two with one ID, the second is the one refused.
  const valuesBefore =
    (rowsValues: () => [string, Record<string, CellValue>][], key: string) =>
    () => {
      const all = rowsValues();
      return all
        .slice(
          0,
          all.findIndex(([at]) => at === key),
        )
        .map(([, values]) => values);
    };

  // What is wrong so far with a new row's values, named by its row's key, besides what it still
  // needs, such as an Employee ID someone else has. An empty row has nothing wrong yet.
  const wrongSoFar = (
    values: Record<string, CellValue>,
    key: string,
    kind: string,
    rows: readonly NewRow[],
  ): RowProblem | undefined => {
    if (Object.values(values).every(isEmpty)) return undefined;
    const found = firstProblem(
      columnsOn(allColumns, kind),
      (column) => values[column.key] ?? emptyValue(column),
      () =>
        table.recordProblem(values, valuesBefore(everyRowsValues(rows), key)),
    );
    return found?.needed === true ? undefined : found;
  };

  // A record's cell whose new value was refused shows the value it had again, so the row is as it
  // was and has no problem to name.
  const putBack = () => {
    setProblem(undefined);
  };

  // Saves a cell's new value: on a record, at once; on a new row, into the row. Returns whether it
  // would do, showing the problem on the row when it would not.
  const save = (cell: Cell, value: CellValue): boolean => {
    const { row, column } = at(cell);
    return saveTo(row, column, value);
  };

  // A new row with a value put in a column, of the kind its values then make it, naming what is still
  // wrong with it.
  const withValue = (
    newRow: NewRow,
    column: Column<Rec, Change>,
    value: CellValue,
    rows: readonly NewRow[],
  ): NewRow => {
    const given: NewRow = {
      key: newRow.key,
      ...kindKept(newRow),
      values: { ...newRow.values, [column.key]: value },
    };
    const changed = changingKind(given);
    const { made } = changed;
    const kind = made.kind ?? defaultKind;
    // What the row's change of kind cleared is said first, until another value is given.
    const cleared =
      changed.cleared ??
      (sameValue(newRow.values[column.key], value)
        ? newRow.cleared
        : undefined);
    const soFar =
      cleared === undefined
        ? wrongSoFar(made.values, rowKey({ newRow }), kind, rows)
        : { message: cleared };
    return {
      ...made,
      ...(soFar ? { soFar } : {}),
      ...(cleared === undefined ? {} : { cleared }),
      ...stillUnread(
        (newRow.unread ?? []).filter((one) => one.column !== column.key),
      ),
    };
  };

  // Puts a value in a new row's cell, from its editor or from outside it, such as a record just added
  // from its picker, keeping what was entered in the row since.
  const fillNewRow = (
    key: number,
    column: Column<Rec, Change>,
    value: CellValue,
  ) => {
    setNewRows((current) =>
      current.map((newRow) =>
        newRow.key === key ? withValue(newRow, column, value, current) : newRow,
      ),
    );
  };

  const saveTo = (
    row: Row<Rec>,
    column: Column<Rec, Change>,
    value: CellValue,
  ): boolean => {
    const key = rowKey(row);
    if (row.newRow) {
      fillNewRow(row.newRow.key, column, value);
      setProblem(undefined);
      return true;
    }
    const made = valueChange(
      table.recordProblem,
      column,
      rowKind(row),
      valuesOf(row.record),
      value,
      otherValues(everyRowsValues(), stableId(row.record)),
    );
    if (made !== undefined && "problem" in made) {
      setProblem({
        row: key,
        column: made.problem.column ?? column.key,
        message: made.problem.message,
      });
      return false;
    }
    // A value left as it was can't be refused, so no earlier refusal stays shown.
    setProblem(undefined);
    if (made !== undefined) actions.update(row.record, made.change);
    return true;
  };

  // A new row holding nothing, not even a pasted value it couldn't read.
  const emptyNewRow = (newRow: NewRow) =>
    Object.values(newRow.values).every(isEmpty) &&
    (newRow.unread ?? []).length === 0;

  // A new row's kind, kept when the row is made again with new values.
  const kindKept = (newRow: NewRow) =>
    newRow.kind === undefined ? {} : { kind: newRow.kind };

  // A new row of the kind its values make it, when they decide one, without the values that kind
  // does not have; with what that cleared, in words, or none when it kept every value.
  const changingKind = (newRow: NewRow): { made: NewRow; cleared?: string } => {
    const kinds = table.newRowKinds;
    const kind = kinds?.of(newRow.values);
    if (
      kind === undefined ||
      kinds === undefined ||
      kind === (newRow.kind ?? defaultKind)
    ) {
      return { made: newRow };
    }
    const { values, lost } = keptForKind(allColumns, newRow.values, kind);
    const made: NewRow = { ...newRow, kind, values };
    if (kind === defaultKind) delete made.kind;
    if (lost.length === 0) return { made };
    return {
      made,
      cleared: clearedWords(
        kinds.noun(kind),
        lost.map(({ label }) => label),
      ),
    };
  };
  const followingKind = (newRow: NewRow): NewRow => changingKind(newRow).made;

  // A new row with something in it can be cleared, so it is no longer added.
  const clearable = (newRow: NewRow) => !emptyNewRow(newRow);

  const freeKey = () => Math.max(nextKey, ...newRows.map(({ key }) => key + 1));
  // Takes away a new row and what it holds, leaving an empty one at the end, and puts focus on the
  // row after it.
  const clearNewRow = (newRow: NewRow) => {
    const kept = newRows.filter(({ key }) => key !== newRow.key);
    const last = kept.at(-1);
    const free = freeKey();
    const next =
      last === undefined || !emptyNewRow(last)
        ? [...kept, { key: free, values: {} }]
        : kept;
    setNewRows(next);
    if (next.length > kept.length) setNextKey(free + 1);
    setProblem(undefined);
    setMenuFor(undefined);
    setEditing(undefined);
    // New rows end with an empty one, which a row that can be cleared is always before.
    const after = next.find(({ key }) => key > newRow.key) as NewRow;
    focusNew(after.key);
  };

  // Takes away every new row and what it holds, leaving one empty row, without moving focus.
  const discardNewRows = () => {
    const free = freeKey();
    setNewRows([{ key: free, values: {} }]);
    setNextKey(free + 1);
    setProblem(undefined);
    setMenuFor(undefined);
    setEditing(undefined);
  };

  // Adds the records in the new rows, all together, once every one of them will do; otherwise shows
  // each row's problem and puts focus on the first.
  const submitNewRows = (current: NewRow[] = newRows) => {
    const filled = current.filter((newRow) => !emptyNewRow(newRow));
    if (filled.length === 0) return;
    // Keys for the rows made next, after every key in use, since rows just pasted may already have
    // taken the next ones.
    const free = Math.max(nextKey, ...current.map(({ key }) => key + 1));
    const cap = table.recordsAtMost;
    const room =
      cap === undefined ? Infinity : roomLeft(cap.most, records.length);
    // Rows past the cap are refused together, under the first, so none is added. The refusal is the
    // grid's, not the row's, so it goes once anything changes, and is worked out again on the next try.
    // There is a row filled in, as checked above.
    const first = filled[0] as NewRow;
    if (cap !== undefined && filled.length > room) {
      setNewRows([...filled, { key: free, values: {} }]);
      setNextKey(free + 1);
      setProblem({
        row: `new-${String(first.key)}`,
        message: cap.refusal(room),
      });
      focusNew(first.key);
      return;
    }
    const rowsValues = everyRowsValues(filled);
    const checked = filled.map((newRow): NewRow => {
      if (newRow.problem !== undefined) return newRow;
      const found = firstProblem(
        columnsOn(allColumns, newRow.kind ?? defaultKind),
        // The columns given are the table's own.
        (column) => newValue(newRow, column as Column<Rec, Change>),
        () =>
          table.recordProblem(
            newRow.values,
            valuesBefore(rowsValues, `new-${String(newRow.key)}`),
          ),
      );
      if (found === undefined) return newRow;
      return {
        ...newRow,
        // What its change of kind cleared stays said, before what keeps it from being added.
        problem:
          newRow.cleared === undefined
            ? found.message
            : `${newRow.cleared} ${found.message}`,
        ...(found.column === undefined ? {} : { problemAt: found.column }),
      };
    });
    const withProblem = checked.find((newRow) => newRow.problem);
    if (withProblem) {
      setNewRows([...checked, { key: free, values: {} }]);
      setNextKey(free + 1);
      focusNew(withProblem.key);
      return;
    }
    const pending = filled.map((newRow) => {
      const kind = newRow.kind ?? defaultKind;
      return {
        id: pendingId(),
        request: table.request(
          columnsOn(allColumns, kind)
            .filter(({ readOnly }) => readOnly !== true)
            .map((column) => column.change(newValue(newRow, column))),
          kind,
        ),
      };
    });
    setAdded(
      (current) => new Set([...current, ...pending.map(({ id }) => id)]),
    );
    actions.add(
      pending,
      (ids) => {
        setShownAs(
          (current) =>
            new Map([
              ...current,
              ...pending.map(
                ({ id }, index) => [String(ids.at(index)), id] as const,
              ),
            ]),
        );
      },
      // What was entered comes back above any new rows typed in since.
      () => {
        setNewRows((current) => [...filled, ...current]);
      },
      (refusal) => refuseRows(filled, refusal),
    );
    setNewRows([{ key: free, values: {} }]);
    setNextKey(free + 2);
    setProblem(undefined);
    focusNew(free);
  };
  // Marks each new row the server refused with why, in its column where the row has it, and puts
  // focus on the first, saying whether the refusal named any rows. The server names rows where
  // several were sent; one sent alone is the one refused.
  const refuseRows = (
    sent: readonly NewRow[],
    { reason, field: about, rows }: Refusal,
  ): boolean => {
    const named =
      rows ?? (sent.length === 1 ? [{ row: 0, reason, field: about }] : []);
    const refused = new Map(
      sent.flatMap((newRow, index) => {
        const one = named.find(({ row }) => row === index);
        if (one === undefined) return [];
        const { reason: why, field } = one;
        const shown = columnsOn(allColumns, newRow.kind ?? defaultKind).some(
          ({ key }) => key === field,
        );
        return [
          [
            newRow.key,
            {
              problem: why,
              ...(shown && field !== undefined ? { problemAt: field } : {}),
            },
          ],
        ];
      }),
    );
    const first = sent.find(({ key }) => refused.has(key));
    if (first === undefined) return false;
    setNewRows((current) =>
      current.map((newRow) => ({ ...newRow, ...refused.get(newRow.key) })),
    );
    focusNew(first.key);
    return true;
  };

  // Pasting rows into a new row adds a record for each, from the cell pasted into across.
  const onPaste = (event: ClipboardEvent, cell: Cell) => {
    const { row } = at(cell);
    const pasted = event.clipboardData.getData("text/plain");
    if (
      !row.newRow ||
      editing !== undefined ||
      writingInPanel ||
      pasted.trim() === ""
    ) {
      return;
    }
    event.preventDefault();
    const made = pastedRows(
      pasted,
      columns,
      cell.column,
      nextKey,
      rowKind(row),
    ).map((newRow) => followingKind({ ...newRow, ...kindKept(row.newRow) }));
    // Adding them takes the next keys past these rows.
    const kept = newRows.filter(
      (newRow) => newRow.key !== row.newRow.key && !emptyNewRow(newRow),
    );
    if (kept.length + made.length > pasteLimit) {
      setProblem({
        row: rowKey(row),
        message: `Up to ${String(pasteLimit)} rows at once`,
      });
      return;
    }
    submitNewRows([...kept, ...made]);
  };
  // Where records have no drafts, a new row filled in is added once focus leaves it, by Tab past its
  // end, another row or anything else on the page, as every value there saves at once. It waits for
  // the cell being left to put its value in the row, and for focus to land: in the row's menu,
  // drawn outside the row, the row is still in use.
  const leaveNewRow = (key: string) => {
    setTimeout(() => {
      const now = document.activeElement;
      if (now?.closest('[role="menu"]')) return;
      const cell = now === null ? null : cellAround(now);
      if (cell?.id.startsWith(cellIdOf({ row: key, column: "" })) === true) {
        return;
      }
      submitNewRows(grid.latestNewRows.current);
    }, 0);
  };

  return {
    newValue,
    valueAt,
    shownAt,
    standInAt,
    putBack,
    save,
    saveTo,
    withValue,
    fillNewRow,
    emptyNewRow,
    kindKept,
    followingKind,
    clearable,
    clearNewRow,
    discardNewRows,
    submitNewRows,
    leaveNewRow,
    onPaste,
  };
}

export type SavingGrid<Rec extends GridRecord, Change, Request> = LayoutGrid<
  Rec,
  Change,
  Request
> &
  ReturnType<typeof gridSaving<Rec, Change, Request>>;

// What an empty cell shows in grey for a version of a record, if anything.
export const emptyStandInOf = <Rec extends GridRecord, Change>(
  column: Column<Rec, Change>,
  record: Rec,
) =>
  neverEmpty(column) || !isEmpty(column.value(record))
    ? undefined
    : standInOf(column, record);
