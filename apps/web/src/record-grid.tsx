// SPDX-License-Identifier: Apache-2.0

// The shared table of records, edited like a spreadsheet.

import { actionsColumnName } from "@fathom/shared";
import { Paper, Table, VisuallyHidden } from "@mantine/core";
import { memo, useSyncExternalStore } from "react";
import { CellOpener, useCellOpening } from "./cell-opener.tsx";
import { useCellClicks } from "./grid-clicks.ts";
import { columnHeaders } from "./column-header.tsx";
import {
  frozenVariables,
  type ScrollEdges,
  scrollEdges,
} from "./frozen-columns.ts";
import { EmptyTableRow, leavesOutRecords } from "./empty-table.tsx";
import { useGridTimeline } from "./grid-timeline.tsx";
import { gridEditing } from "./grid-editing.tsx";
import { useFilePasting } from "./grid-file-pasting.ts";
import { useShownRows } from "./grid-groups.tsx";
import { useGridLayout } from "./grid-layout.ts";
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
import { useAfterDiscardAsked } from "./discard-draft.tsx";
import { usePublishDraft } from "./publish-draft.tsx";
import { gridSaving } from "./grid-saving.ts";
import { useRowReuse } from "./grid-row-reuse.ts";
import {
  gridSelection,
  useActiveRowOnClose,
  useGridState,
} from "./grid-selection.ts";
import { recordTableClasses, tablePageClasses } from "./page-styles.ts";
import rowControls from "./row-controls.module.css";
import type { GridRecord, RecordGridProps } from "./record-table.ts";
import { useNoteLeaving } from "./note-leaving.ts";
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
// row again.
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
  const steadyActions = useSteadyMethods(actions);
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
  const given = gridProps(props);
  const state = useGridState<Rec, Change>();
  const { leavingQuestion, ...leaving } = useNoteLeaving(given.table, state);
  const withProps = { ...given, ...leaving };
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
  const withState = { ...withRows, ...state, ...useRowReuse(state) };
  const withSelection = { ...withState, ...gridSelection(withState) };
  useActiveRowOnClose(withSelection);
  const withLayout = {
    ...withSelection,
    ...useGridLayout(withSelection),
  };
  const saving = { ...withLayout, ...gridSaving(withLayout) };
  const withSaving = { ...saving, ...useFilePasting(saving) };
  const withMenus = {
    ...withSaving,
    ...rowMenus({
      ...withSaving,
      publishDraft: usePublishDraft(),
      afterDiscardAsked: useAfterDiscardAsked(),
    }),
  };
  const withEditing = { ...withMenus, ...gridEditing(withMenus) };
  useTableNoteAddress(withEditing);
  const withClicks = { ...withEditing, ...useCellClicks(withEditing) };
  const withHeaders = { ...withClicks, ...columnHeaders(withClicks) };
  const grid = { ...withHeaders, ...useGridPanels(withHeaders) };
  const opening = useCellOpening();
  const opensCells = grid.columns.some(
    (column) => column.opens !== undefined || column.edits !== undefined,
  );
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
    draftedById,
    liveBeside,
    renamedFrom,
    renamedWaiting,
    besides,
    withActions,
    groupOf,
    shownRecords,
    noneBelow,
    edges,
    scrollRef,
    box,
    boxRef,
    measured,
    frozen,
    frozenCell,
    panelRef,
    sizes,
    pointerMenu,
    panelMenuItems,
    header,
    sidePanels,
    pagePanel,
    exportQuestion,
    bar,
    aboveRows,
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
          <TablePanels bar={bar} own={sidePanels} pagePanel={pagePanel}>
            {(panelOpen) => (
              <>
                {aboveRows}
                {body({
                  records: shownRecords,
                  panelOpen,
                  groupOf,
                  groupsReversed: view.groupsReversed === true,
                  draftOf: (record) => draftedById.get(record.id)?.draft,
                  liveOf: (record) => liveById.get(record.id),
                })}
              </>
            )}
          </TablePanels>
        </PanelMenusContext>
        {exportQuestion}
        {leavingQuestion}
      </DraftView>
    );
  }
  const leavesOut = leavesOutRecords(view, pageFilter, viewChoices);
  const noneShown =
    shownRecords.length === 0 && !(table.emptyRowAlone === true && !leavesOut);
  const { drawRows, totalRow, ariaRowCount } = gridRows(grid, noneShown);
  const span = columns.length + besides.length + 1;
  // Menus and choices stay shown beside their cell however the table scrolls, so they are not hidden
  // when the cell is partly out of view.
  return (
    <DraftView show={known.show}>
      <PanelMenusContext value={panelMenuItems}>
        <TablePanels bar={bar} own={sidePanels} pagePanel={pagePanel}>
          {aboveRows}
          <Paper
            ref={panelRef}
            withBorder
            className={recordTableClasses.tableScrollPanel}
            style={frozenVariables(frozen)}
          >
            <div
              ref={boxRef}
              className={[
                recordTableClasses.tableScroll,
                tablePageClasses.scrollBars,
              ].join(" ")}
              // Cells reached from the keyboard scroll clear of the header, with its lines under a
              // name a column's draft changes, and of the frozen columns.
              style={{
                scrollPaddingTop: `max(var(--fathom-table-head-height), ${String(
                  Math.max(
                    1,
                    ...columns.map(
                      (column) =>
                        1 +
                        Number(renamedFrom(column) !== undefined) +
                        Number(renamedWaiting(column) !== undefined),
                    ),
                  ),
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
                {...grid.clickHandlers}
                {...(opensCells ? opening.handlers : {})}
                aria-label={table.label}
                aria-rowcount={ariaRowCount}
                aria-colcount={columns.length + Number(withActions)}
                className={[
                  recordTableClasses.recordTable,
                  rowControls.controlsRoom,
                  ticks === undefined ? "" : recordTableClasses.tickingTable,
                  withActions ? "" : recordTableClasses.endsEmpty,
                  sizes.columns.at(-1)?.style.width === "auto"
                    ? recordTableClasses.roomAtEnd
                    : "",
                ].join(" ")}
                layout="fixed"
                style={sizes.table}
                withColumnBorders={columnBorders}
                tabularNums
              >
                {/* Made again once a width is set, since a drag changes the columns in place, which
                    React, writing only what it last drew differently, would leave as they are. */}
                <colgroup key={JSON.stringify(view.widths)}>
                  {sizes.columns.map(({ id, key, style }) => (
                    <col
                      key={id}
                      data-placed={id}
                      data-column={key}
                      style={style}
                    />
                  ))}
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
                              recordTableClasses.liveColumn,
                              liveAt.className,
                            ].join(" ")}
                            style={liveAt.style}
                          >
                            <span
                              className={recordTableClasses.recordHeadButton}
                            >
                              <span className={recordTableClasses.headerName}>
                                <MarkedItem tone="live">
                                  <span
                                    className={recordTableClasses.headerLabel}
                                  >
                                    {live.label}
                                  </span>
                                </MarkedItem>
                              </span>
                            </span>
                          </Table.Th>
                        ),
                      ];
                    })}
                    {withActions ? (
                      <Table.Th scope="col" aria-colindex={columns.length + 1}>
                        <VisuallyHidden>{actionsColumnName}</VisuallyHidden>
                      </Table.Th>
                    ) : (
                      <Table.Th
                        aria-hidden="true"
                        className={recordTableClasses.emptyColumn}
                      />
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
                    held={[
                      editing?.row,
                      menuFor === undefined
                        ? undefined
                        : rows.findIndex((row) => rowKey(row) === menuFor.key),
                    ]}
                    draw={drawRows}
                    onShown={grid.rowReuse.onShown}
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
                  <Table.Tfoot className={recordTableClasses.recordTotalFoot}>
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
      {leavingQuestion}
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
          className={recordTableClasses.frozenEdge}
          data-scrolled={before || undefined}
          style={{ height }}
        />
      )}
      {!frozen && before && (
        <div
          aria-hidden="true"
          className={tablePageClasses.scrollFade}
          data-side="before"
          style={{ height }}
        />
      )}
      {after && (
        <div
          aria-hidden="true"
          className={tablePageClasses.scrollFade}
          data-side="after"
          style={{ height }}
        />
      )}
    </>
  );
}

const SteadyGrid = memo(DrawnGrid) as typeof DrawnGrid;
