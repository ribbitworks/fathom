// SPDX-License-Identifier: Apache-2.0

// The shared table of records, edited like a spreadsheet.

import { Paper, Table, VisuallyHidden } from "@mantine/core";
import { memo, useMemo, useSyncExternalStore } from "react";
import { CellOpener, useCellOpening } from "./cell-opener.tsx";
import { columnHeaders } from "./column-header.tsx";
import {
  frozenVariables,
  type ScrollEdges,
  scrollEdges,
} from "./frozen-columns.ts";
import { EmptyTableRow, leavesOutRecords } from "./empty-table.tsx";
import { useGridTimeline } from "./grid-timeline.tsx";
import { gridEditing } from "./grid-editing.tsx";
import { useShownRows } from "./grid-groups.tsx";
import { columnWidth, useGridLayout, widthStyle } from "./grid-layout.ts";
import { gridProps, useGridModel } from "./grid-model.tsx";
import {
  noPanels,
  PanelsBesideContext,
  TablePanels,
  useGridPanels,
} from "./grid-panels.tsx";
import { useTableNoteAddress } from "./grid-note-address.ts";
import { firstBodyRow, gridRows } from "./grid-row.tsx";
import { PanelMenusContext } from "./panel-menu.tsx";
import { usePublishDraft } from "./publish-draft.tsx";
import { gridSaving } from "./grid-saving.ts";
import { useRowReuse } from "./grid-row-reuse.ts";
import { gridSelection, useGridState } from "./grid-selection.ts";
import classes from "./pages.module.css";
import type { GridRecord, RecordGridProps } from "./record-table.ts";
import { rowMenus } from "./row-menus.tsx";
import {
  useSteady,
  useSteadyGiven,
  useSteadyMethods,
  useSteadyValue,
} from "./steady.ts";
import { RowsInView } from "./rows-in-view.tsx";
import { DraftView, MarkedItem } from "./status-mark.tsx";
import type { ValueStore } from "./value-store.ts";

// A line of a column's header, its name or a mark under it, and the room above and below them, for
// how tall a header with marks grows.
const headerLineHeight = "1.125rem";
const headerPadding = "0.5rem";

// One empty list for every empty one given, so a page giving a new one each time draws no row again.
const noneGiven: readonly never[] = Object.freeze([]);
const sameIfEmpty = <Items extends readonly unknown[]>(items: Items): Items =>
  // An empty list is any list's empty list.
  items.length === 0 ? (noneGiven as unknown as Items) : items;

// The table, given its page's panels apart from what it draws, so opening one draws only the
// panels, and the table again only when what it's given changes. Its actions and view are kept the
// same while they do and read the same, so a page drawing it again with new ones made alike draws no
// row again; an action that names a draft's record, which the rows call while drawing, is kept as
// given.
export function RecordGrid<Rec extends GridRecord, Change, Request>({
  panels,
  actions,
  view,
  onView,
  closeSelected,
  ...props
}: RecordGridProps<Rec, Change, Request>) {
  const steadyView = useSteadyValue(view);
  const changeView = useSteady(onView);
  const close = useSteadyGiven(closeSelected);
  const { draftRef, ...handlers } = actions;
  const steadyHandlers = useSteadyMethods(handlers);
  const steadyActions = useMemo(
    () =>
      draftRef === undefined ? steadyHandlers : { ...steadyHandlers, draftRef },
    [steadyHandlers, draftRef],
  );
  return (
    <PanelsBesideContext value={panels ?? noPanels}>
      <SteadyGrid
        {...props}
        fields={sameIfEmpty(props.fields)}
        order={sameIfEmpty(props.order)}
        lists={sameIfEmpty(props.lists)}
        {...(props.approves === undefined
          ? {}
          : { approves: sameIfEmpty(props.approves) })}
        actions={steadyActions}
        view={steadyView}
        onView={changeView}
        closeSelected={close}
      />
    </PanelsBesideContext>
  );
}

function DrawnGrid<Rec extends GridRecord, Change, Request>(
  props: Omit<RecordGridProps<Rec, Change, Request>, "panels">,
) {
  // Each part takes what the parts before it give. Those named use… call hooks, so all run before
  // the board's early return; gridRows, after it, calls none.
  const withProps = gridProps(props);
  const model = { ...withProps, ...useGridModel(withProps) };
  const timeline = useGridTimeline({
    ...model,
    view: model.given,
    offers: model.offersTimeline,
    // Rows on the timeline the view leaves out, rather than none on it yet.
    leavesOut:
      model.given.onTimeline !== undefined &&
      leavesOutRecords(model.view, model.pageFilter, model.viewChoices),
  });
  // The timeline, while the page shows it, is drawn in place of the table, as a board is.
  const withModel = {
    ...model,
    body: timeline.body ?? model.body,
    addAll: timeline.addAll,
  };
  const withRows = { ...withModel, ...useShownRows(withModel) };
  const state = useGridState<Rec, Change>();
  const withState = { ...withRows, ...state, ...useRowReuse(state) };
  const withSelection = { ...withState, ...gridSelection(withState) };
  const withLayout = { ...withSelection, ...useGridLayout(withSelection) };
  const withSaving = { ...withLayout, ...gridSaving(withLayout) };
  const withMenus = {
    ...withSaving,
    ...rowMenus({ ...withSaving, publishDraft: usePublishDraft() }),
  };
  const withEditing = { ...withMenus, ...gridEditing(withMenus) };
  useTableNoteAddress(withEditing);
  const withHeaders = { ...withEditing, ...columnHeaders(withEditing) };
  const grid = { ...withHeaders, ...useGridPanels(withHeaders) };
  const opening = useCellOpening();
  const opensCells = grid.columns.some((column) => column.opens !== undefined);
  const {
    table,
    columnBorders,
    body,
    ticks,
    pageFilter,
    viewChoices,
    known,
    columns,
    view,
    liveById,
    draftById,
    liveBeside,
    renamedFrom,
    besides,
    withActions,
    groupOf,
    shownRecords,
    noneBelow,
    longestText,
    edges,
    scrollRef,
    box,
    boxRef,
    measured,
    frozen,
    frozenCell,
    panelRef,
    widths,
    pointerMenu,
    panelMenuItems,
    header,
    sidePanels,
    selected,
    pagePanel,
    exportQuestion,
    bar,
    startEdit,
    rows,
    rowKey,
    activeAt,
    activeOf,
    editing,
    menuFor,
  } = grid;
  if (body !== undefined) {
    return (
      <DraftView show={known.show}>
        <PanelMenusContext value={panelMenuItems}>
          <TablePanels own={sidePanels} pagePanel={pagePanel}>
            {(panelOpen) => (
              <>
                {bar}
                {body({
                  records: shownRecords,
                  panelOpen,
                  groupOf,
                  groupsReversed: view.groupsReversed === true,
                  draftOf: (record) => draftById.get(record.id),
                  liveOf: (record) => liveById.get(record.id),
                })}
              </>
            )}
          </TablePanels>
        </PanelMenusContext>
        {exportQuestion}
      </DraftView>
    );
  }
  const leavesOut = leavesOutRecords(view, pageFilter, viewChoices);
  const noneShown =
    shownRecords.length === 0 && !(table.emptyRowAlone === true && !leavesOut);
  const { drawRows, totalRow, ariaRowCount } = gridRows(grid, noneShown);
  const span = columns.length + besides.length + Number(withActions);
  // Menus and choices stay shown beside their cell however the table scrolls, so they are not hidden
  // when the cell is partly out of view.
  return (
    <DraftView show={known.show}>
      <PanelMenusContext value={panelMenuItems}>
        <TablePanels own={sidePanels} pagePanel={pagePanel}>
          {bar}
          <Paper
            ref={panelRef}
            withBorder
            className={classes.tableScrollPanel}
            style={frozenVariables(frozen)}
          >
            <div
              ref={boxRef}
              className={[classes.tableScroll, classes.scrollBars].join(" ")}
              // Cells reached from the keyboard scroll clear of the header, with its second line when a
              // column's draft renames it, and of the frozen columns.
              style={{
                scrollPaddingTop: `max(var(--fathom-table-head-height), ${String(
                  columns.some((column) => renamedFrom(column) !== undefined)
                    ? 2
                    : 1,
                )} * ${headerLineHeight} + ${headerPadding})`,
                // Rows drawn as they come into view keep the one at the top in place themselves.
                overflowAnchor: "none",
              }}
              onScroll={(event) => {
                edges.set(scrollEdges(event.currentTarget));
              }}
            >
              <Table
                role="grid"
                {...(opensCells ? opening.handlers : {})}
                aria-label={table.label}
                aria-rowcount={ariaRowCount}
                aria-colcount={columns.length + Number(withActions)}
                className={[
                  classes.recordTable,
                  ticks === undefined ? "" : classes.tickingTable,
                ].join(" ")}
                layout="fixed"
                withColumnBorders={columnBorders}
                tabularNums
              >
                <colgroup>
                  {columns.flatMap((column, columnIndex) => {
                    const live = liveBeside(column);
                    return [
                      <col
                        key={column.key}
                        data-column={column.key}
                        className={
                          columnIndex === 0
                            ? classes.recordColFirst
                            : classes.recordCol
                        }
                        style={widthStyle(
                          columnWidth(column, longestText, table.nameColumn),
                          widths.setWidthOf(column.key),
                        )}
                      />,
                      live && (
                        <col
                          key={`${column.key}-live`}
                          data-column={column.key}
                          className={classes.recordCol}
                          style={widthStyle(
                            columnWidth(live, longestText),
                            widths.setWidthOf(column.key),
                          )}
                        />
                      ),
                    ];
                  })}
                  {withActions && <col className={classes.recordColActions} />}
                </colgroup>
                <Table.Thead>
                  <Table.Tr aria-rowindex={1}>
                    {columns.flatMap((column, columnIndex) => {
                      const live = liveBeside(column);
                      const liveAt = frozenCell(columnIndex, 1);
                      return [
                        header(column, columnIndex),
                        live && (
                          <Table.Th
                            key={`${column.key}-live`}
                            scope="col"
                            aria-hidden="true"
                            className={[
                              classes.liveColumn,
                              liveAt.className,
                            ].join(" ")}
                            style={liveAt.style}
                          >
                            <span className={classes.recordHeadButton}>
                              <span className={classes.headerName}>
                                <MarkedItem tone="live">
                                  <span className={classes.headerLabel}>
                                    {live.label}
                                  </span>
                                </MarkedItem>
                              </span>
                            </span>
                          </Table.Th>
                        ),
                      ];
                    })}
                    {withActions && (
                      <Table.Th scope="col" aria-colindex={columns.length + 1}>
                        <VisuallyHidden>Actions</VisuallyHidden>
                      </Table.Th>
                    )}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {noneShown && (
                    <EmptyTableRow
                      span={span}
                      table={table}
                      leavesOut={leavesOut}
                      below={noneBelow}
                      rowIndex={firstBodyRow}
                      ariaSpan={columns.length + Number(withActions)}
                    />
                  )}
                  <RowsInView
                    scrollRef={scrollRef}
                    box={box}
                    keys={rows.map(rowKey)}
                    columns={span}
                    activeAt={activeAt}
                    activeRow={(place) => activeOf(place).row}
                    // The rows of the record whose details are open stay drawn too,
                    // so focus can go back to them as the details close.
                    held={[
                      editing?.row,
                      menuFor === undefined
                        ? undefined
                        : rows.findIndex((row) => rowKey(row) === menuFor.key),
                      ...(selected === undefined
                        ? []
                        : rows.flatMap((row, index) =>
                            row.record?.id === selected ? [index] : [],
                          )),
                    ]}
                    draw={drawRows}
                  />
                </Table.Tbody>
                {opensCells && (
                  <CellOpener
                    opening={opening}
                    onOpen={(cell) => {
                      startEdit(cell);
                    }}
                  />
                )}
                {table.totals !== undefined && (
                  <Table.Tfoot className={classes.recordTotalFoot}>
                    {totalRow(
                      "total",
                      table.totals,
                      table.totals.overall,
                      shownRecords,
                      ariaRowCount,
                    )}
                  </Table.Tfoot>
                )}
              </Table>
            </div>
            <EdgeMarks
              edges={edges}
              frozen={frozen.frozen > 0}
              height={measured.height}
            />
            {pointerMenu()}
          </Paper>
        </TablePanels>
      </PanelMenusContext>
      {exportQuestion}
    </DraftView>
  );
}

// The marks of columns out of view to either side: the frozen columns' shadow or a fade before, and
// a fade after. They alone listen for the table reaching an end.
function EdgeMarks({
  edges,
  frozen,
  height,
}: {
  edges: ValueStore<ScrollEdges, ScrollEdges>;
  frozen: boolean;
  height: number;
}) {
  const { before, after } = useSyncExternalStore(edges.subscribe, edges.get);
  return (
    <>
      {frozen && (
        <div
          aria-hidden="true"
          className={classes.frozenEdge}
          data-scrolled={before || undefined}
          style={{ height }}
        />
      )}
      {!frozen && before && (
        <div
          aria-hidden="true"
          className={classes.scrollFade}
          data-side="before"
          style={{ height }}
        />
      )}
      {after && (
        <div
          aria-hidden="true"
          className={classes.scrollFade}
          data-side="after"
          style={{ height }}
        />
      )}
    </>
  );
}

const SteadyGrid = memo(DrawnGrid) as typeof DrawnGrid;
