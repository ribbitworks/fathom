// SPDX-License-Identifier: Apache-2.0

// Editing the shared table's cells like a spreadsheet's, from the keyboard and the pointer, with the
// editor of the cell being edited.

import {
  type ComponentProps,
  Fragment,
  type KeyboardEvent,
  useState,
} from "react";
import type { Typing } from "@fathom/shared";
import { type EditorProps, startingText } from "./cell-kinds.tsx";
import type { Finish } from "./choice-picker.tsx";
import { composingWord } from "./composing.ts";
import { focusOnOpening } from "./details-focus.ts";
import { caretToEnd } from "./editor-focus.ts";
import { focusSoon, wholeInView } from "./focus.ts";
import { focusNoteSoon } from "./note-editor.tsx";
import { focusRecordCell } from "./grid-row.tsx";
import { sameValue } from "./drafts.ts";
import { isPending } from "./grid-drafts.ts";
import { emptyValue, kindOf, readOnlyInCell } from "./grid-columns.tsx";
import type { Cell, Row } from "./grid-places.ts";
import { cellEditorClasses, pageClasses } from "./page-styles.ts";
import { addingFor, type Column, type GridRecord } from "./record-table.ts";
import { opensMenu } from "./row-controls.tsx";
import type { MenuGrid } from "./row-menus.tsx";
import { type CellValue, fieldLabel } from "./table-view.ts";
import { typeIn } from "./type-in.ts";

const savingKeys = new Set(["Enter", "Tab"]);

export function gridEditing<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    MenuGrid<Rec, Change, Request>,
    | "table"
    | "leavingNote"
    | "selected"
    | "closeSelected"
    | "ticks"
    | "columns"
    | "locked"
    | "rowKind"
    | "shownIds"
    | "newRows"
    | "setPanelOpen"
    | "typed"
    | "editing"
    | "openedWith"
    | "setOpenedWith"
    | "problem"
    | "setProblem"
    | "setMenuFor"
    | "rows"
    | "rowKey"
    | "cellId"
    | "at"
    | "inPanel"
    | "writingInPanel"
    | "setActive"
    | "setEditing"
    | "moveTo"
    | "valueAt"
    | "shownAt"
    | "putBack"
    | "save"
    | "fillNewRow"
    | "withValue"
    | "emptyNewRow"
    | "submitNewRows"
    | "openRowMenu"
    | "withDrafts"
  >,
) {
  const {
    table,
    leavingNote,
    selected,
    closeSelected,
    ticks,
    columns,
    locked,
    rowKind,
    shownIds,
    newRows,
    setPanelOpen,
    typed,
    editing,
    openedWith,
    setOpenedWith,
    problem,
    setProblem,
    setMenuFor,
    rows,
    rowKey,
    cellId,
    at,
    inPanel: panelOpened,
    writingInPanel,
    setActive,
    setEditing,
    moveTo,
    valueAt,
    shownAt,
    putBack,
    save,
    fillNewRow,
    withValue,
    emptyNewRow,
    submitNewRows,
    withDrafts,
    openRowMenu,
  } = grid;
  // Whether a cell's value may not change, as in a record nobody may change yet, or a column whose
  // values follow from another's or that its kind of row does not have.
  const readOnlyAt = (cell: Cell) => {
    const { row, column } = at(cell);
    return (
      Boolean(row.record && locked(row.record)) ||
      readOnlyInCell(column, rowKind(row)) ||
      (row.record !== undefined &&
        column.readOnlyIn?.(row.record) !== undefined)
    );
  };

  // Whether two clicks, Enter or typing change a cell's value, or open what changes it.
  const editable = (cell: Cell) => {
    const { row, column } = at(cell);
    const own = column.opens ?? column.edits;
    return own === undefined
      ? !readOnlyAt(cell)
      : row.record !== undefined && own.offered(row.record);
  };

  const opensEditor = (cell: Cell) => {
    const { toggled, inPanel } = kindOf(at(cell).column);
    return toggled === undefined && (!readOnlyAt(cell) || inPanel === true);
  };

  // The cell Tab goes to across a new row: the next one it can be given a value in, so typing goes
  // on across the row; a cell that opens a form has nothing to open until the record is added.
  const tabStop = (cell: Cell, step: 1 | -1): Cell | undefined => {
    for (
      let column = cell.column + step;
      column >= 0 && column < columns.length;
      column += step
    ) {
      const next = { ...cell, column };
      if (!readOnlyAt(next) && at(next).column.opens === undefined) {
        return next;
      }
    }
    return undefined;
  };

  // Tab opens only a cell typed in place, never a side panel, which would take Tab off the row.
  const typedInPlace = (cell: Cell) =>
    opensEditor(cell) && kindOf(at(cell).column).inPanel !== true;

  // Starts editing a cell, or, for a kind edited in one step, such as a checkbox, saves the value
  // editing gives, unless what started it was typing.
  const startEdit = (
    cell: Cell,
    typedFirst?: string,
    // The click that started it: one shows a value kept in the side panel and leaves focus in the
    // cell, and two make it ready to write.
    clicks?: "one" | "two",
  ) => {
    const writes = clicks === "two";
    // A cell already being edited keeps what is typed, such as when its editor is double-clicked.
    if (editing?.row === cell.row && editing.column === cell.column) {
      if (writes) setPanelOpen((open) => open && { ...open, writes });
      return;
    }
    const { row, column } = at(cell);
    // A cell that opens a form beside the table opens it, from Enter, F2 or two
    // clicks, never from typing, which the keys' handling keeps from here.
    if (column.opens !== undefined) {
      if (row.record !== undefined && column.opens.offered(row.record)) {
        const { opens } = column;
        const { record } = row;
        leavingNote(record.id, () => {
          opens.open(record);
        });
      }
      return;
    }
    const { toggled, inPanel: opensPanel, asTyped } = kindOf(column);
    if (column.edits === undefined) {
      if (readOnlyAt(cell) && opensPanel !== true) return;
    } else if (row.record === undefined || !column.edits.offered(row.record)) {
      return;
    }
    // Typing does nothing in a cell edited in the side panel, as in a checkbox.
    if (writingInPanel || (opensPanel === true && typedFirst !== undefined))
      return;
    const value = valueAt(row, column);
    setActive(cell);
    if (toggled !== undefined) {
      if (typedFirst === undefined) save(cell, toggled(shownAt(row, column)));
      return;
    }
    setEditing(cell);
    setPanelOpen(
      opensPanel === true
        ? { row, column, readOnly: readOnlyAt(cell), writes }
        : undefined,
    );
    setMenuFor(undefined);
    const opening =
      typeof value === "string" ? startingText(column, value) : "";
    const given = typedFirst ?? opening;
    const starting = asTyped?.({ text: given, cursor: null }).text ?? given;
    setOpenedWith((before) => ({
      text: opening,
      value,
      edit: (before?.edit ?? 0) + 1,
    }));
    typed.current = starting;
    // The editor takes focus without scrolling, so its cell is brought wholly into view here.
    wholeInView(document.getElementById(cellId(cell.row, cell.column)));
    if (clicks !== "one") {
      const editorId = `${cellId(cell.row, cell.column)}-editor`;
      if (opensPanel === true) focusNoteSoon(editorId);
      else focusSoon(editorId);
    }
  };

  const stopEdit = (then: Cell) => {
    setEditing(undefined);
    moveTo(then.row, then.column);
  };
  // Saves the cell being edited and goes on as the key that finished it asks: Enter adds a new row's
  // record or, on a record, moves down; Tab moves across, in a new row on to its next stop, editing
  // it where it is typed in; and leaving the cell stays put. A refused value keeps the cell open,
  // with the problem named; once the cell is left, the cell shows its own value again.
  const finish = (cell: Cell, given: CellValue, how: Finish) => {
    // Text left as the editor opened with it keeps the value, which may hold more than it showed.
    const value =
      openedWith !== undefined && given === openedWith.text
        ? openedWith.value
        : given;
    const { row, column } = at(cell);
    // A starting value only shows once something is typed in the row, so a cell passed through
    // unchanged, as a list looked at, would start a row nobody filled in.
    const untouched =
      how !== "enter" &&
      row.newRow !== undefined &&
      emptyNewRow(row.newRow) &&
      sameValue(value, valueAt(row, column));
    if (!untouched && !save(cell, value)) {
      // Only a record's value is refused, since a new row keeps what is typed until it is added.
      if (how === "leave") {
        setEditing(undefined);
        putBack();
      }
      return;
    }
    // Where records have no drafts, Tab past a new row's last cell adds it, as Enter does, since
    // every value there saves at once.
    const addsRow =
      !untouched &&
      (how === "enter" ||
        (how === "next" && !withDrafts && tabStop(cell, 1) === undefined));
    if (addsRow && row.newRow) {
      setEditing(undefined);
      submitNewRows(
        newRows.map((newRow) =>
          newRow.key === row.newRow.key
            ? withValue(newRow, column, value, newRows)
            : newRow,
        ),
      );
      return;
    }
    if (how === "enter") {
      stopEdit({ ...cell, row: cell.row + 1 });
      return;
    }
    if (how === "leave") {
      setEditing(undefined);
      return;
    }
    const step = how === "next" ? 1 : -1;
    if (row.newRow) {
      const next = tabStop(cell, step);
      if (next !== undefined && typedInPlace(next)) {
        startEdit(next);
      } else {
        stopEdit(next ?? cell);
      }
      return;
    }
    const across = { ...cell, column: cell.column + step };
    stopEdit(
      across.column >= 0 && across.column < columns.length ? across : cell,
    );
  };

  const onEditorKey = (event: KeyboardEvent, cell: Cell) => {
    if (composingWord(event)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setProblem(undefined);
      stopEdit(cell);
    } else if (event.key === "Enter") {
      event.preventDefault();
      finish(cell, typed.current, "enter");
    } else if (event.key === "Tab") {
      event.preventDefault();
      finish(cell, typed.current, event.shiftKey ? "previous" : "next");
    }
  };

  const onCellKey = (event: KeyboardEvent, cell: Cell) => {
    if (event.target !== event.currentTarget) return;
    const { row, column } = at(cell);
    const typedHere =
      editing?.row === cell.row &&
      editing.column === cell.column &&
      kindOf(column).inPanel !== true;
    // Keys typed fast reach the cell until its editor has focus. Only a kind whose typing is its
    // value, not a search its own editor reads, can be saved from here.
    const finishesHere =
      event.key === "Escape" ||
      (savingKeys.has(event.key) &&
        kindOf(column).Editor === undefined &&
        column.edits === undefined);
    if (typedHere && finishesHere) {
      onEditorKey(event, cell);
      return;
    }
    const plain = !event.altKey && !event.metaKey && !event.ctrlKey;
    const moves: Record<string, Cell> = {
      ArrowUp: { ...cell, row: cell.row - 1 },
      ArrowDown: { ...cell, row: cell.row + 1 },
      ArrowLeft: { ...cell, column: cell.column - 1 },
      ArrowRight: { ...cell, column: cell.column + 1 },
      Home: { ...cell, column: 0 },
      End: { ...cell, column: columns.length - 1 },
    };
    // Ctrl+Home and Ctrl+End, or Cmd with the same keys, go to the table's first and last cells.
    const corners: Record<string, Cell> = {
      Home: { row: 0, column: 0 },
      End: { row: rows.length - 1, column: columns.length - 1 },
    };
    const jump =
      (event.ctrlKey || event.metaKey) && !event.altKey
        ? corners[event.key]
        : undefined;
    const move = plain ? moves[event.key] : jump;
    if (move) {
      event.preventDefault();
      moveTo(move.row, move.column);
      return;
    }
    // Tab and Shift+Tab move across, on to the next or previous row at either end, and leave the
    // table only from its first or last cell.
    if (event.key === "Tab") {
      const step = event.shiftKey ? -1 : 1;
      const stop = row.newRow ? tabStop(cell, step) : undefined;
      if (stop !== undefined) {
        event.preventDefault();
        if (typedInPlace(stop)) startEdit(stop);
        else moveTo(stop.row, stop.column);
        return;
      }
      // Past a new row's last stop, a table with drafts keeps focus in the row, which Enter adds;
      // one without adds the row as focus leaves it.
      if (row.newRow && withDrafts && step === 1) {
        event.preventDefault();
        return;
      }
      const index = cell.row * columns.length + cell.column + step;
      if (index < 0 || index >= rows.length * columns.length) return;
      event.preventDefault();
      moveTo(Math.floor(index / columns.length), index % columns.length);
      return;
    }
    if (opensMenu(event)) {
      event.preventDefault();
      openRowMenu(event, row);
      return;
    }
    // A record's details open from its name, with focus on their title.
    if (
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      column.key === table.nameColumn &&
      table.showDetails !== undefined &&
      row.record !== undefined &&
      !isPending(row.record)
    ) {
      event.preventDefault();
      focusOnOpening(row.record.id);
      table.showDetails(row.record);
      return;
    }
    // A click leaves focus in the cell as it opens a note or details, so Esc here closes them too.
    if (event.key === "Escape" && plain) {
      if (panelOpened !== undefined) {
        if (!writingInPanel) stopEdit(cell);
      } else if (selected !== undefined) closeSelected?.(selected);
      return;
    }
    if (!plain) return;
    const { asTyped, inPanel } = kindOf(column);
    // Keys typed fast reach the cell until its editor has focus, and follow the first. They come
    // before every other key's meaning, so a space typed then is text, not a tick or a fresh start.
    if (event.key.length === 1 && typedHere) {
      event.preventDefault();
      const next = typed.current + event.key;
      typed.current = asTyped?.({ text: next, cursor: null }).text ?? next;
      // The editor, which keeps its own text once open, starts afresh from what is typed so far.
      setOpenedWith((before) => before && { ...before, edit: before.edit + 1 });
      focusSoon(`${cellId(cell.row, cell.column)}-editor`);
      return;
    }
    if (
      ticks !== undefined &&
      event.key === " " &&
      cell.column === 0 &&
      row.record !== undefined
    ) {
      event.preventDefault();
      if (ticks.tickable(row.record, shownIds)) {
        ticks.onTick([row.record.id], !ticks.ticked.has(row.record.id));
      }
      return;
    }
    // A cell that opens a form beside the table, even on a row that can't change, opens it from
    // Enter or F2 alone.
    if (column.opens !== undefined) {
      if (event.key === "Enter" || event.key === "F2") {
        event.preventDefault();
        startEdit(cell);
      }
      return;
    }
    // A cell with an editor of its own opens it from Enter, F2, a space or typing, even on a row
    // that can't otherwise change.
    if (column.edits !== undefined) {
      if (
        event.key.length === 1 ||
        event.key === "Enter" ||
        event.key === "F2"
      ) {
        event.preventDefault();
        startEdit(
          cell,
          event.key.length === 1 && event.key !== " " ? event.key : undefined,
        );
      }
      return;
    }
    if (row.record && locked(row.record)) {
      if (inPanel === true && (event.key === "Enter" || event.key === "F2")) {
        event.preventDefault();
        startEdit(cell);
      }
      return;
    }
    // A new row's cell with nothing to open, such as a checkbox, has no editor for Enter to add the
    // row from.
    if (
      event.key === "Enter" &&
      row.newRow &&
      !emptyNewRow(row.newRow) &&
      !opensEditor(cell)
    ) {
      event.preventDefault();
      submitNewRows();
    } else if (
      event.key === "Enter" ||
      event.key === "F2" ||
      event.key === " "
    ) {
      event.preventDefault();
      startEdit(cell);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      if (readOnlyAt(cell) || writingInPanel) return;
      if (!save(cell, emptyValue(column))) putBack();
    } else if (event.key.length === 1) {
      event.preventDefault();
      startEdit(cell, event.key);
    }
  };
  // The problem in a cell, if any: one saving its value found, or one found in it when its new row
  // was added.
  const problemIn = (cell: Cell): string | undefined => {
    const { row, column } = at(cell);
    const key = rowKey(row);
    if (problem?.row === key) {
      return problem.column === column.key ? problem.message : undefined;
    }
    if (row.newRow === undefined) return undefined;
    if (row.newRow.problem !== undefined) {
      return row.newRow.problemAt === column.key
        ? row.newRow.problem
        : undefined;
    }
    const wrong = row.newRow.soFar;
    return wrong?.column === column.key ? wrong.message : undefined;
  };

  // The problem named under a row, in its first cell, if any: one saving a value found, or one
  // found when its new row was added.
  const rowProblemOf = (row: Row<Rec>): string | undefined =>
    problem?.row === rowKey(row) ? problem.message : row.newRow?.problem;

  // The element naming the problem in the cell being edited, when it is shown: under the row, or in
  // a new row's mark, which is hidden while the row's first cell is edited.
  const problemTarget = (cell: Cell): string | undefined => {
    const { row } = at(cell);
    const shown =
      rowProblemOf(row) !== undefined ||
      (row.newRow?.soFar !== undefined && cell.column !== 0);
    return problemIn(cell) !== undefined && shown
      ? `${cellId(cell.row, 0)}-problem`
      : undefined;
  };

  // A saved record's picker links what it adds to the record; a new row's fills the row, where its
  // column says so.
  const addingAt = (cell: Cell, column: Column<Rec, Change>) => {
    const { row } = at(cell);
    const { adds } = column;
    if (row.newRow) {
      const { key } = row.newRow;
      return adds?.fillsNewRow === true
        ? addingFor(
            adds,
            {
              fill: (ids) => {
                fillNewRow(key, column, [...ids]);
              },
            },
            () => {
              focusSoon(cellId(cell.row, cell.column));
            },
          )
        : undefined;
    }
    const { record } = row;
    return addingFor(adds, { id: record.id }, () => {
      focusRecordCell(record.id, column.key);
    });
  };

  const editor = (
    cell: Cell,
    column: Column<Rec, Change>,
    value: CellValue,
  ) => {
    const id = `${cellId(cell.row, cell.column)}-editor`;
    const { Editor, asTyped } = kindOf(column);
    const invalid = problemIn(cell) !== undefined;
    const describedBy = problemTarget(cell);
    const props: EditorProps = {
      id,
      column,
      value,
      typed: typed.current,
      invalid,
      describedBy,
      readOnly: readOnlyAt(cell),
      adding: addingAt(cell, column),
      onDone: (edited, how) => {
        finish(cell, edited, how);
      },
      onCancel: () => {
        setProblem(undefined);
        stopEdit(cell);
      },
    };
    const { record } = at(cell).row;
    if (column.edits !== undefined && record !== undefined) {
      return (
        <Fragment key={openedWith?.edit}>
          {column.edits.editor(record, props)}
        </Fragment>
      );
    }
    if (Editor !== undefined) {
      return <Editor key={openedWith?.edit} {...props} />;
    }
    const input = (
      <TypedInput
        key={openedWith?.edit}
        id={id}
        className={[
          pageClasses.editedInPlace,
          cellEditorClasses.recordEditor,
          invalid ? cellEditorClasses.recordEditorInvalid : "",
        ].join(" ")}
        aria-label={fieldLabel(column)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        starting={typed.current}
        asTyped={asTyped}
        onTyped={(next) => {
          typed.current = next;
        }}
        onKeyDown={(event) => {
          onEditorKey(event, cell);
        }}
        onBlur={() => {
          finish(cell, typed.current, "leave");
        }}
      />
    );
    // A number in a unit names the unit's code beside it, as its cell does; a length is typed with
    // its own.
    return column.unit === undefined || column.kind !== "number" ? (
      input
    ) : (
      <span className={cellEditorClasses.recordUnitEditor}>
        {input}
        <span className={cellEditorClasses.recordUnitCode}>
          {column.unit.code}
        </span>
      </span>
    );
  };
  return {
    startEdit,
    editable,
    onCellKey,
    problemIn,
    editor,
  };
}

export type EditingGrid<Rec extends GridRecord, Change, Request> = MenuGrid<
  Rec,
  Change,
  Request
> &
  ReturnType<typeof gridEditing<Rec, Change, Request>>;

// A cell's text editor, which keeps what is typed itself and reports each change, so typing draws
// only the editor rather than the whole table.
function TypedInput({
  starting,
  asTyped,
  onTyped,
  ...input
}: Omit<ComponentProps<"input">, "value" | "onChange"> & {
  starting: string;
  asTyped: ((typing: Typing) => Typing) | undefined;
  onTyped: (typed: string) => void;
}) {
  const [value, setValue] = useState(starting);
  return (
    <input
      {...input}
      // Focus comes as the editor is drawn, before another key can arrive: one typed in the moment
      // between, such as straight after Tab opens the next cell, would otherwise go nowhere.
      autoFocus
      onFocus={caretToEnd}
      value={value}
      autoComplete="off"
      onChange={(event) => {
        const box = event.currentTarget;
        const next =
          asTyped === undefined ? box.value : typeIn(box, asTyped, value);
        setValue(next);
        onTyped(next);
      }}
    />
  );
}
