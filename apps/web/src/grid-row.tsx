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
  centred,
  columnsOn,
  isEmpty,
  kindOf,
  offered,
  onRow,
  readOnlyInCell,
  shown,
} from "./grid-columns.tsx";
import {
  cellDraftOf,
  draftChanges,
  isPending,
  liveRowDraft,
  markedFor,
  markingDraft,
  renamedValue,
  renamedWas,
  fromShared,
  rowState,
} from "./grid-drafts.ts";
import { NamedWithOthers } from "./grid-groups.tsx";
import type { Row } from "./grid-places.ts";
import type { PanelGrid } from "./grid-panels.tsx";
import { listClasses, recordTableClasses } from "./page-styles.ts";
import { type Column, type DraftOf, type GridRecord } from "./record-table.ts";
import { opensAttributes } from "./cell-opener.tsx";
import { gridLiveRows } from "./grid-live-rows.tsx";
import { CellValueMarks } from "./grid-cell-value.tsx";
import { offsetsOf } from "./drawn-range.ts";
import { blockAttribute } from "./rows-in-view.tsx";
import { RowTick } from "./row-ticks.tsx";
import { standInSource } from "./stand-in-source.tsx";
import { DraftedName } from "./drafted-value.tsx";
import { besideLive, DraftedItem, FilledIn } from "./status-mark.tsx";
import { HeldKey } from "./held-context.tsx";
import { tintsBeside, takesBackAdding } from "./draft-marks.ts";
import {
  EmptyCell,
  FirstValue,
  markedCellClass,
  renamedCellClass,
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

// Where focus goes when what it was on is gone: the table's active cell, or the page's heading
// where there is no cell.
export const tableCellOrHeading = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(activeCellSelector) ??
  document.getElementById(pageHeadingId);

// Where focus goes for a record with no cell: its name on the table's timeline, or else the table's
// active cell, or the page's heading where there is no cell.
const insteadOfCell = (id: string) => () =>
  document.querySelector<HTMLElement>(timelineNameSelector(id)) ??
  tableCellOrHeading();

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
    | "sharedColumn"
    | "allColumns"
    | "columns"
    | "view"
    | "recordDraft"
    | "sharedNamesChanges"
    | "marksRows"
    | "withDrafts"
    | "liveById"
    | "sharedById"
    | "draftedById"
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
    | "heldKeyOf"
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
    draftedById,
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
    heldKeyOf,
  } = grid;
  const { liveCellBeside, totalRow, liveRow, sharedRow } = gridLiveRows(grid);
  const drawRow = (row: Row<Rec>, rowIndex: number) => {
    const key = rowKey(row);
    const rowProblem =
      problem?.row === key ? problem.message : row.newRow?.problem;
    const record = row.record;
    const draft = record?.draft as DraftOf<Rec> | undefined;
    // The record as its draft has it, and its draft, whatever the view, for its marks.
    const drafted =
      record === undefined ? undefined : draftedById.get(record.id);
    const marked = markingDraft(
      record === undefined
        ? draft
        : (drafted?.draft as DraftOf<Rec> | undefined),
      view.show,
    );
    const liveRecord =
      record && draft?.action === "changed"
        ? liveById.get(record.id)
        : undefined;
    // Under a private change over a published draft, the record as that draft has it, which marks
    // the values the private change leaves as it has them.
    const sharedRecord =
      record !== undefined &&
      draft?.unpublished === true &&
      (liveRecord !== undefined || takesBackAdding(draft))
        ? sharedById.get(record.id)
        : undefined;
    const sharedDraftIn = (column: Column<Rec, Change>) =>
      record !== undefined &&
      sharedRecord !== undefined &&
      liveRecord !== undefined &&
      fromShared(column, record, sharedRecord, liveRecord)
        ? (sharedRecord.draft as DraftOf<Rec>)
        : undefined;
    // A column's live value under a draft, with the record whose values that draft holds, the
    // row's or the published draft's, for a value worked out from others.
    const liveOf = (shownDraft: DraftOf<Rec>, column: Column<Rec, Change>) =>
      column.live(
        shownDraft,
        shownDraft === draft
          ? record
          : shownDraft === sharedRecord?.draft
            ? sharedRecord
            : undefined,
      );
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
    // A draft renaming a choice a record's value holds, or another record's draft changing it,
    // where no draft the view marks changes the value.
    const renamedOf = (
      shown: Rec,
      column: Column<Rec, Change>,
      marking: DraftOf<Rec> | undefined,
    ) =>
      renamedValue(
        renamings,
        column,
        column.value(shown),
        marking,
        view.show,
        column.changedElsewhere?.(shown),
      );
    const renamedIn = (column: Column<Rec, Change>) =>
      record === undefined
        ? undefined
        : renamedOf(record, column, cellMarkedIn(column));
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
              <span className={recordTableClasses.recordGroupLine}>
                <span>
                  <DraftedName draft={heading.draft}>
                    <ColouredName colour={heading.colour}>
                      {heading.filledIn ? (
                        <FilledIn>{heading.label}</FilledIn>
                      ) : (
                        heading.label
                      )}
                    </ColouredName>
                  </DraftedName>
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
                </span>
                <span className={recordTableClasses.recordGroupFacts}>
                  {heading.facts}
                </span>
              </span>
            </span>
          </Table.Th>
        </Table.Tr>
      )),
      <HeldKey.Provider
        key={key}
        value={record === undefined ? undefined : heldKeyOf(record)}
      >
        <Table.Tr
          aria-rowindex={ariaStart + rowHeadings.length}
          {...block(rowHeadings.length)}
          className={
            isSelected
              ? [rowClass, listClasses.selectedRow].join(" ")
              : rowClass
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
          {columns.flatMap((listed, columnIndex) => {
            const column = markedFor(listed, drafted);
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
            const mark =
              row.record && !editingHere && column.mark?.(row.record);
            // Why this record's cell can't be changed, as its tip, where the column says.
            const readOnlyWhy =
              row.record === undefined
                ? undefined
                : column.readOnlyIn?.(row.record);
            const facts =
              row.record && !editingHere && column.facts?.(row.record);
            const namedMark =
              column.key === table.nameColumn ? mark : undefined;
            const frozenAt = frozenCell(columnIndex);
            const value = shownAt(row, column);
            const live =
              changes && cellDraft?.action === "changed"
                ? shown(liveColumn(column), liveOf(cellDraft, column)) ||
                  (liveRecord &&
                    standInSource(liveColumn(column), liveRecord)?.words) ||
                  "empty"
                : undefined;
            return [
              <SelectableCell
                key={column.key}
                id={cellId(rowIndex, columnIndex)}
                {...(record === undefined
                  ? {}
                  : {
                      [recordCellAttribute]: recordCellOf(
                        record.id,
                        column.key,
                      ),
                    })}
                role="gridcell"
                aria-colindex={columnIndex + 1}
                // A cell that opens a form, or an editor of its own, names itself to the grid's one
                // pencil, drawn in it while it's pointed at or has focus.
                {...(row.record === undefined || editingHere
                  ? {}
                  : column.opens?.offered(row.record) === true
                    ? opensAttributes(cell, column.opens.label(row.record))
                    : column.edits?.offered(row.record) === true
                      ? opensAttributes(cell, column.edits.label(row.record))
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
                  changes &&
                  cellDraft !== undefined &&
                  besideLive(view.show) &&
                  marksRows
                    ? markedCellClass(cellDraft, draft)
                    : "",
                  // In a tinted row, as a value another draft changes; else only semibold.
                  !changes && besideLive(view.show) && marksRows
                    ? renamedCellClass(renamed, draft)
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
                {...{
                  [tipAttribute]:
                    readOnlyWhy ??
                    (row.record === undefined
                      ? undefined
                      : column.tip?.(row.record)),
                }}
                aria-readonly={
                  // A cell with an editor of its own is read only where it isn't offered.
                  (row.record !== undefined && column.edits !== undefined
                    ? !column.edits.offered(row.record)
                    : readOnlyInCell(column, rowKind(row))) ||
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
                      <CellValueMarks
                        column={column}
                        liveColumn={liveColumn(column)}
                        record={row.record}
                        value={value}
                        cellDraft={cellDraft}
                        cellMarked={cellMarked}
                        renamed={renamed}
                        renamedWas={
                          renamed === undefined
                            ? undefined
                            : renamedWas(column, value, renamings, renamed)
                        }
                        liveValue={(shownDraft) => liveOf(shownDraft, column)}
                        warning={warning}
                        standIn={standIn}
                        // The empty row's cells stay blank, so an unticked box isn't taken for a
                        // record's No.
                        shownValue={
                          has && !(row.newRow && !filling && isEmpty(value))
                        }
                        editing={
                          editingHere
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
                            : undefined
                        }
                      />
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
        </Table.Tr>
      </HeldKey.Provider>,
      sharedRecord !== undefined &&
        besideLive(view.show) &&
        sharedRow(
          key,
          sharedRecord,
          liveRecord,
          cellDraftsById.get(sharedRecord.id),
          (column, marking) => renamedOf(sharedRecord, column, marking),
          renamings,
        ),
      record !== undefined &&
        draft?.action === "changed" &&
        liveRecord !== undefined &&
        besideLive(view.show) &&
        liveRow(key, record, liveRowDraft(draft), liveRecord, renamedIn),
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
