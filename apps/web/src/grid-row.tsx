// SPDX-License-Identifier: Apache-2.0

// The shared table's rows: each record's, with its Live row under it, the new rows, the group
// headings and the totals.

import { Table, Text, VisuallyHidden } from "@mantine/core";
import type { CSSProperties, FocusEvent } from "react";
import { ColouredName, colourPlaceWidth } from "./colour-swatch.tsx";
import { focusFoundSoon } from "./focus.ts";
import { pageHeadingId } from "./page-header.tsx";
import { timelineNameSelector } from "./timeline-row-name.tsx";
import { tipAttribute } from "./table-tips.tsx";
import {
  cellContent,
  centred,
  columnsOn,
  isEmpty,
  kindOf,
  neverEmpty,
  offered,
  onRow,
  readOnlyInCell,
  shown,
} from "./grid-columns.tsx";
import {
  cellDraftOf,
  changedBy,
  draftChanges,
  isPending,
  renamedValue,
  renamedWas,
  fromShared,
  rowState,
  wholeCellDraft,
} from "./grid-drafts.ts";
import { NamedWithOthers } from "./grid-groups.tsx";
import type { Row } from "./grid-places.ts";
import type { PanelGrid } from "./grid-panels.tsx";
import { listClasses, recordTableClasses } from "./page-styles.ts";
import {
  type Column,
  colourOf,
  type DraftOf,
  type GridRecord,
} from "./record-table.ts";
import { opensAttributes } from "./cell-opener.tsx";
import { gridLiveRows } from "./grid-live-rows.tsx";
import { offsetsOf } from "./drawn-range.ts";
import { blockAttribute } from "./rows-in-view.tsx";
import { RowTick } from "./row-ticks.tsx";
import {
  besideLive,
  DraftedItem,
  FilledIn,
  MarkedItem,
} from "./status-mark.tsx";
import { tintsBeside, wasWords } from "./draft-marks.ts";
import {
  EmptyCell,
  FirstValue,
  newRowWords,
  NewRowWrong,
  SelectableCell,
  unlessWarned,
} from "./grid-cell-parts.tsx";

const recordCellAttribute = "data-record-cell";
const recordCellOf = (id: string, columnKey: string) => `${id} ${columnKey}`;

// Every cell of a record in a column, one in each of its rows.

export const recordCellSelector = (id: string, columnKey: string) =>
  `[${recordCellAttribute}="${CSS.escape(recordCellOf(id, columnKey))}"]`;

const activeCellSelector = '[role="gridcell"][tabindex="0"]';

// Where focus goes for a record with no cell: its name on the table's timeline, or else the table's
// active cell, or the page's heading where there is no cell.
const insteadOfCell = (id: string) => () =>
  document.querySelector<HTMLElement>(timelineNameSelector(id)) ??
  document.querySelector<HTMLElement>(activeCellSelector) ??
  document.getElementById(pageHeadingId);

// Puts focus where it goes for a record the table doesn't hold: the table's active cell once drawn,
// or the page's heading where there is no cell.
export function focusTableOrHeading(): void {
  focusFoundSoon(
    () => document.querySelector<HTMLElement>(activeCellSelector) ?? undefined,
    () => document.getElementById(pageHeadingId),
  );
}

// Puts focus on a record's cell in a column, such as once its details close: in the row with the
// table's active cell, where the record has a row under each of several groups, or else its first.
export function focusRecordCell(id: string, columnKey: string): void {
  focusFoundSoon(() => {
    const cells = [
      ...document.querySelectorAll<HTMLElement>(
        recordCellSelector(id, columnKey),
      ),
    ];
    return (
      cells.find(
        (cell) => cell.closest("tr")?.querySelector(activeCellSelector) != null,
      ) ?? cells[0]
    );
  }, insteadOfCell(id));
}

// The first row index assistive technology hears below the header row.
export const firstBodyRow = 2;

// The first row index of each block of rows, given how many rows each block holds.
const ariaRowStarts = (
  blocks: readonly number[],
  firstBody: number,
): number[] =>
  offsetsOf(blocks)
    .slice(0, -1)
    .map((offset) => offset + firstBody);

export function gridRows<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    PanelGrid<Rec, Change, Request>,
    | "table"
    | "ticks"
    | "selected"
    | "liveColumn"
    | "allColumns"
    | "columns"
    | "view"
    | "recordDraft"
    | "marksRows"
    | "withDrafts"
    | "liveById"
    | "sharedById"
    | "draftById"
    | "cellDraftsById"
    | "columnBorders"
    | "renamings"
    | "liveBeside"
    | "besides"
    | "liveCell"
    | "columnTint"
    | "withActions"
    | "rowKind"
    | "shownIds"
    | "headings"
    | "runEnds"
    | "problem"
    | "menuFor"
    | "rows"
    | "rowKey"
    | "cellId"
    | "activeAt"
    | "activeOf"
    | "editing"
    | "inPanel"
    | "setActive"
    | "frozenCell"
    | "newValue"
    | "valueAt"
    | "shownAt"
    | "standInAt"
    | "liveStandIn"
    | "emptyNewRow"
    | "submitNewRows"
    | "latestNewRows"
    | "onPaste"
    | "hasRowMenu"
    | "rowMenuItems"
    | "rowMenu"
    | "rowMoreButton"
    | "nameCellControls"
    | "onRowContextMenu"
    | "startEdit"
    | "onCellKey"
    | "problemIn"
    | "editor"
    | "rowReuse"
    | "givenProps"
    | "measured"
    | "added"
    | "shownAs"
  >,
  // Whether the line of an empty table shows above the rows.
  noneShown: boolean,
) {
  const {
    table,
    ticks,
    selected,
    liveColumn,
    allColumns,
    columns,
    view,
    recordDraft,
    marksRows,
    withDrafts,
    liveById,
    sharedById,
    draftById,
    cellDraftsById,
    columnBorders,
    renamings,
    besides,
    columnTint,
    withActions,
    rowKind,
    shownIds,
    headings,
    runEnds,
    problem,
    menuFor,
    rows,
    rowKey,
    cellId,
    activeAt,
    activeOf,
    editing,
    inPanel,
    setActive,
    frozenCell,
    newValue,
    valueAt,
    shownAt,
    standInAt,
    emptyNewRow,
    submitNewRows,
    latestNewRows,
    onPaste,
    hasRowMenu,
    rowMenuItems,
    rowMenu,
    rowMoreButton,
    nameCellControls,
    onRowContextMenu,
    startEdit,
    onCellKey,
    problemIn,
    editor,
    rowReuse,
    givenProps,
    measured,
    added,
    shownAs,
  } = grid;
  const { liveCellBeside, totalRow, liveRow, sharedRow } = gridLiveRows(grid);
  const drawRow = (row: Row<Rec>, rowIndex: number) => {
    const key = rowKey(row);
    const rowProblem =
      problem?.row === key ? problem.message : row.newRow?.problem;
    const record = row.record;
    const draft = record?.draft as DraftOf<Rec> | undefined;
    // The record's draft whatever the view, for its marks.
    const marked =
      record === undefined
        ? draft
        : (draftById.get(record.id) as DraftOf<Rec> | undefined);
    const liveRecord =
      record && draft?.action === "changed"
        ? liveById.get(record.id)
        : undefined;
    // Under a private change over a published draft, the record as that draft has it, which marks
    // the values the private change leaves as it has them.
    const sharedRecord =
      record !== undefined && liveRecord !== undefined && draft?.unpublished
        ? sharedById.get(record.id)
        : undefined;
    const sharedDraftIn = (column: Column<Rec, Change>) =>
      record !== undefined &&
      sharedRecord !== undefined &&
      liveRecord !== undefined &&
      fromShared(column, record, sharedRecord, liveRecord)
        ? (sharedRecord.draft as DraftOf<Rec>)
        : undefined;
    // A column's live value under a draft, with the row's record beside its own draft, whose
    // values the record holds, for a value worked out from others.
    const liveOf = (shownDraft: DraftOf<Rec>, column: Column<Rec, Change>) =>
      column.live(shownDraft, shownDraft === draft ? record : undefined);
    // A row with a draft is tinted, unless the draft is private, and one a draft removes is struck
    // through too. A new row being filled in will be a private change, so it is never tinted.
    let rowClass: string | undefined;
    const filling = row.newRow && !emptyNewRow(row.newRow);
    if (row.newRow === undefined && draft && marksRows) {
      const tinted = besideLive(view.show) && tintsBeside(draft);
      rowClass = [
        tinted ? recordTableClasses.draftRow : "",
        tinted && rowState(draft, record?.cellDrafts) === "rejected"
          ? recordTableClasses.rejectedRow
          : "",
        draft.action === "deleted" ? recordTableClasses.recordRemovedRow : "",
      ].join(" ");
    }
    const isSelected = record !== undefined && record.id === selected;
    // The draft a value is marked by, whatever the view: another record's that changes it, or else
    // the row's own.
    const cellMarkedIn = (column: Column<Rec, Change>) =>
      (record === undefined
        ? undefined
        : cellDraftOf(cellDraftsById.get(record.id), column)) ??
      sharedDraftIn(column) ??
      marked;
    // A draft renaming a choice the value holds, where no draft the view marks changes the value.
    const renamedIn = (column: Column<Rec, Change>) =>
      record === undefined
        ? undefined
        : renamedValue(
            renamings,
            column,
            column.value(record),
            cellMarkedIn(column),
            view.show,
            column.changedElsewhere?.(record),
          );
    const runEnded = runEnds.get(key);
    const rowHeadings = headings.get(key) ?? [];
    const ariaStart = ariaStarts.at(rowIndex) as number;
    // The block's first line, which the rows in view are measured from.
    const block = (line: number) =>
      line === 0 ? { [blockAttribute]: rowIndex } : {};
    return [
      ...rowHeadings.map((heading, line) => (
        <Table.Tr
          key={`group-${heading.nested ? "nested-" : ""}${key}`}
          aria-rowindex={ariaStart + line}
          {...block(line)}
        >
          <Table.Th
            scope="row"
            aria-colindex={1}
            colSpan={columns.length + besides.length + 1}
            aria-colspan={columns.length + Number(withActions)}
            className={
              heading.nested
                ? recordTableClasses.recordSubgroup
                : recordTableClasses.recordGroup
            }
          >
            <span className={recordTableClasses.recordGroupLabel}>
              <ColouredName colour={heading.colour}>
                {heading.label}
              </ColouredName>
              <Text component="span" fz="sm" c="dimmed" ml="xs">
                {table.countInGroup === undefined ? (
                  <>
                    {heading.records.length}
                    <VisuallyHidden>
                      {` ${heading.records.length === 1 ? table.one : table.noun}`}
                    </VisuallyHidden>
                  </>
                ) : (
                  table.countInGroup(heading.records)
                )}
              </Text>
              {heading.facts}
            </span>
          </Table.Th>
        </Table.Tr>
      )),
      <Table.Tr
        key={key}
        aria-rowindex={ariaStart + rowHeadings.length}
        {...block(rowHeadings.length)}
        className={
          isSelected ? [rowClass, listClasses.selectedRow].join(" ") : rowClass
        }
        aria-current={isSelected || undefined}
        // A menu opened by a right-click hangs from no control in the row, so the row
        // says it has one open, keeping its controls shown and others' hidden.
        data-menu-open={menuFor?.key === key || undefined}
        aria-label={row.newRow ? table.newRowLabel(rowKind(row)) : undefined}
        onContextMenu={(event) => {
          onRowContextMenu(event, row);
        }}
        // Where records have no drafts, a new row filled in is added once focus leaves it, by Tab past
        // its end, another row or anything else on the page, as every value there saves at once. It
        // waits for the cell being left to put its value in the row first.
        {...(!withDrafts && row.newRow
          ? {
              onBlur: (event: FocusEvent<HTMLTableRowElement>) => {
                if (event.currentTarget.contains(event.relatedTarget)) return;
                setTimeout(() => {
                  submitNewRows(latestNewRows.current);
                }, 0);
              },
            }
          : {})}
      >
        {columns.flatMap((column, columnIndex) => {
          const cell = { row: rowIndex, column: columnIndex };
          const has = offered(column, rowKind(row));
          const editingHere =
            editing?.row === rowIndex &&
            editing.column === columnIndex &&
            inPanel === undefined;
          // A value another record's draft changes is marked by that draft, not the row's.
          // Only while the row shows a draft, so a row shown live, as under Live only, has none.
          const cellDraft =
            (draft === undefined
              ? undefined
              : cellDraftOf(record?.cellDrafts, column)) ??
            sharedDraftIn(column) ??
            draft;
          const cellMarked = cellMarkedIn(column);
          const renamed = editingHere ? undefined : renamedIn(column);
          // A new row being filled in is marked in its first cell's slot until added.
          const newRowMarked =
            columnIndex === 0 &&
            filling === true &&
            rowProblem === undefined &&
            !editingHere;
          const warning =
            record === undefined || editingHere
              ? undefined
              : column.status?.(record);
          const standIn = unlessWarned(standInAt(row, column), warning);
          // A list of records marks each record a change adds or takes away, so its cell is not
          // marked as changed as a whole; a new record's cells all are.
          const changes =
            draftChanges(cellDraft, column) &&
            !(column.parts !== undefined && cellDraft?.action === "changed");
          const mark = row.record && !editingHere && column.mark?.(row.record);
          // Why this record's cell can't be changed, as its tip, where the column says.
          const readOnlyWhy =
            row.record === undefined
              ? undefined
              : column.readOnlyIn?.(row.record);
          const facts =
            row.record && !editingHere && column.facts?.(row.record);
          const recordClass =
            row.record && !editingHere
              ? column.recordClass?.(row.record)
              : undefined;
          const namedMark = column.key === table.nameColumn ? mark : undefined;
          const frozenAt = frozenCell(columnIndex);
          const value = shownAt(row, column);
          const live =
            changes && cellDraft?.action === "changed"
              ? shown(liveColumn(column), liveOf(cellDraft, column)) || "empty"
              : undefined;
          return [
            <SelectableCell
              key={column.key}
              id={cellId(rowIndex, columnIndex)}
              {...(record === undefined
                ? {}
                : {
                    [recordCellAttribute]: recordCellOf(record.id, column.key),
                  })}
              role="gridcell"
              aria-colindex={columnIndex + 1}
              // A cell that opens a form names itself to the grid's one pencil, drawn in it while
              // it's pointed at or has focus.
              {...(row.record !== undefined &&
              !editingHere &&
              column.opens?.offered(row.record) === true
                ? opensAttributes(cell, column.opens.label(row.record))
                : {})}
              activeAt={activeAt}
              columnBorders={columnBorders}
              isSelectedAt={(place) => {
                const selected = activeOf(place);
                return (
                  selected.row === rowIndex && selected.column === columnIndex
                );
              }}
              aria-invalid={
                (columnIndex === 0 && rowProblem !== undefined) ||
                problemIn(cell) !== undefined
                  ? true
                  : undefined
              }
              className={[
                recordTableClasses.recordCell,
                columnTint(column),
                changes && besideLive(view.show) && marksRows
                  ? cellDraft?.state === "rejected"
                    ? recordTableClasses.rejectedCell
                    : cellDraft !== undefined && !tintsBeside(cellDraft)
                      ? recordTableClasses.changedValue
                      : recordTableClasses.draftCell
                  : "",
                // In a tinted row, as a value another draft changes; else only semibold.
                renamed !== undefined &&
                !changes &&
                besideLive(view.show) &&
                marksRows
                  ? draft === undefined ||
                    !tintsBeside(draft) ||
                    !tintsBeside(renamed.draft)
                    ? recordTableClasses.changedValue
                    : renamed.draft.state === "rejected"
                      ? recordTableClasses.rejectedCell
                      : recordTableClasses.draftCell
                  : "",
                // While edited, the editor is marked instead.
                problemIn(cell) === undefined || editingHere
                  ? ""
                  : recordTableClasses.recordProblemCell,
                frozenAt.className,
              ].join(" ")}
              style={frozenAt.style}
              data-centred={centred(column) ? "" : undefined}
              data-shaded={
                (row.record && column.shaded?.(row.record)) || undefined
              }
              {...{ [tipAttribute]: readOnlyWhy }}
              aria-readonly={
                readOnlyInCell(column, rowKind(row)) ||
                (row.record && table.readOnlyRecord?.(row.record)) ||
                readOnlyWhy !== undefined ||
                draft?.action === "deleted" ||
                (row.record && isPending(row.record))
                  ? true
                  : undefined
              }
              onKeyDown={(event) => {
                onCellKey(event, cell);
              }}
              onPaste={(event) => {
                onPaste(event, cell);
              }}
              onFocus={(event) => {
                if (event.target === event.currentTarget) {
                  setActive(cell);
                }
              }}
              onClick={() => {
                const kind = kindOf(column);
                if (kind.toggled !== undefined || kind.inPanel === true) {
                  startEdit(cell);
                }
              }}
              onDoubleClick={() => {
                if (kindOf(column).toggled === undefined) {
                  startEdit(cell);
                }
              }}
            >
              <FirstValue
                first={columnIndex === 0}
                clipped={rowProblem !== undefined}
              >
                {columnIndex === 0 &&
                  ticks !== undefined &&
                  record !== undefined && (
                    <RowTick
                      label={ticks.label(record)}
                      tip={ticks.tip?.(record, shownIds)}
                      checked={ticks.ticked.has(record.id)}
                      disabled={!ticks.tickable(record, shownIds)}
                      onChange={(on) => {
                        ticks.onTick([record.id], on);
                      }}
                    />
                  )}
                <NamedWithOthers
                  others={
                    column.key === table.nameColumn && !editingHere
                      ? (row.others ?? [])
                      : []
                  }
                  after={namedMark}
                >
                  <DraftedItem
                    facts={facts}
                    slot={columnIndex === 0 && !editingHere}
                    draft={
                      columnIndex === 0 && !editingHere
                        ? recordDraft(marked)
                        : undefined
                    }
                    unpublished={
                      newRowMarked &&
                      newRowWords(
                        columnsOn(allColumns, rowKind(row))
                          .filter(
                            (other) =>
                              other.required &&
                              isEmpty(newValue(row.newRow, other)),
                          )
                          .map(({ label }) => label),
                        row.newRow.soFar?.message,
                      )
                    }
                  >
                    <DraftedItem
                      dataClass={recordClass}
                      draft={
                        editingHere
                          ? undefined
                          : (renamed?.draft ??
                            wholeCellDraft(cellMarked, column))
                      }
                      by={
                        editingHere
                          ? undefined
                          : (renamed?.by ?? changedBy(cellDraft, column))
                      }
                      was={
                        renamed === undefined
                          ? !editingHere &&
                            cellDraft !== undefined &&
                            wholeCellDraft(cellDraft, column) !== undefined
                            ? wasWords(
                                column.liveWords?.(row.record as Rec) ??
                                  shown(
                                    liveColumn(column),
                                    liveOf(cellDraft, column),
                                  ),
                              )
                            : undefined
                          : renamedWas(column, value, renamings, renamed)
                      }
                      named={
                        editingHere || row.record === undefined
                          ? undefined
                          : column.draftedChange?.(row.record)
                      }
                      emptied={
                        warning === undefined &&
                        standIn === undefined &&
                        !neverEmpty(column) &&
                        isEmpty(value)
                      }
                    >
                      <MarkedItem
                        tone={warning === undefined ? undefined : "warning"}
                        words={warning?.words}
                        spoken={warning?.spoken}
                        empty={standIn === undefined && isEmpty(value)}
                      >
                        {editingHere
                          ? editor(
                              cell,
                              onRow(
                                column,
                                row.record,
                                rowKind(row),
                                row.newRow?.values,
                              ),
                              valueAt(row, column),
                            )
                          : has &&
                            // The empty row's cells stay blank, so an unticked box isn't taken for a
                            // record's No.
                            !(row.newRow && !filling && isEmpty(value)) &&
                            (standIn === undefined ? (
                              <ColouredName
                                colour={
                                  row.record === undefined || isEmpty(value)
                                    ? null
                                    : colourOf(column, row.record)
                                }
                                keepsPlace={column.keepsColourPlace === true}
                              >
                                {row.record && column.content
                                  ? column.content(row.record)
                                  : cellContent(column, value)}
                              </ColouredName>
                            ) : (
                              <FilledIn>{standIn}</FilledIn>
                            ))}
                      </MarkedItem>
                    </DraftedItem>
                  </DraftedItem>
                </NamedWithOthers>
              </FirstValue>
              {column.key === table.nameColumn &&
                !editingHere &&
                nameCellControls(row)}
              {column.key !== table.nameColumn && mark}
              {changes && !editingHere && marksRows && (
                <VisuallyHidden>
                  {live === undefined ? ", draft" : `, draft, live ${live}`}
                </VisuallyHidden>
              )}
              {newRowMarked && (
                <NewRowWrong
                  wrong={row.newRow.soFar?.message}
                  id={`${cellId(rowIndex, 0)}-problem`}
                />
              )}
              {columnIndex === 0 && rowProblem !== undefined && (
                <span
                  id={`${cellId(rowIndex, 0)}-problem`}
                  className={[
                    recordTableClasses.recordProblem,
                    editingHere
                      ? recordTableClasses.recordProblemUnderEditor
                      : "",
                  ].join(" ")}
                  style={
                    column.keepsColourPlace === true
                      ? ({
                          "--colour-place": colourPlaceWidth,
                        } as CSSProperties)
                      : undefined
                  }
                  role="alert"
                >
                  {rowProblem}
                </span>
              )}
            </SelectableCell>,
            liveCellBeside(row.record, column, columnIndex),
          ];
        })}
        {withActions ? (
          <Table.Td
            aria-colindex={columns.length + 1}
            className={[
              recordTableClasses.recordCell,
              recordTableClasses.recordActionsCell,
            ].join(" ")}
          >
            {hasRowMenu(row) &&
              rowMenu(rowKey(row), "end", rowMoreButton(row), () =>
                rowMenuItems(row),
              )}
          </Table.Td>
        ) : (
          <EmptyCell />
        )}
      </Table.Tr>,
      sharedRecord !== undefined &&
        liveRecord !== undefined &&
        besideLive(view.show) &&
        sharedRow(key, sharedRecord, liveRecord),
      record !== undefined &&
        draft?.action === "changed" &&
        liveRecord !== undefined &&
        besideLive(view.show) &&
        liveRow(key, record, draft, liveRecord, renamedIn),
      table.totals !== undefined &&
        runEnded !== undefined &&
        totalRow(
          `total-${key}`,
          table.totals,
          table.totals.label,
          runEnded,
          ariaStart + rowHeadings.length + 1,
        ),
    ];
  };
  // How many rows assistive technology counts in each row's block: its headings, its own and its
  // run's total, but not its Live row, which it doesn't hear.
  const blockRows = rows.map((row) => {
    const key = rowKey(row);
    return (
      (headings.get(key)?.length ?? 0) +
      1 +
      Number(table.totals !== undefined && runEnds.has(key))
    );
  });
  // After the header row, and the line of an empty table, where it shows.
  const ariaStarts = ariaRowStarts(blockRows, firstBodyRow + Number(noneShown));
  const ariaRowCount =
    firstBodyRow +
    Number(noneShown) +
    blockRows.reduce((sum, count) => sum + count, 0) +
    Number(table.totals !== undefined) -
    1;
  const drawRows = (items: readonly number[]) =>
    rowReuse.draw(
      { ...givenProps, measured, added, shownAs },
      rows,
      rowKey,
      (row) => row.newRow === undefined,
      editing?.row,
      drawRow,
      {
        ariaStarts,
        idOf: (row) => row.record?.id,
        items,
      },
    );
  return {
    totalRow,
    drawRows,
    ariaRowCount,
  };
}
