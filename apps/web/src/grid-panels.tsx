// SPDX-License-Identifier: Apache-2.0

// The bar above the shared table, with what Approvers decide at once, and the side panels beside it:
// a cell's editor and Metrics.

import {
  type Field,
  removedWhenApplied,
  withoutRemovals,
} from "@fathom/shared";
import { Box } from "@mantine/core";
import { createContext, type ReactNode, useContext } from "react";
import type { EditorProps } from "./cell-kinds.tsx";
import type { HeaderGrid } from "./column-header.tsx";
import { focusSoon } from "./focus.ts";
import { breaksDown, kindOf } from "./grid-columns.tsx";
import { addedByDraft, draftTotal, mayDecide, noDrafts } from "./drafts.ts";
import { draftColumn, waitingDrafts } from "./grid-drafts.ts";
import { TableScrolling } from "./grid-layout.ts";
import { countedRecords } from "./live-records.ts";
import { labelledFor } from "./note-address.ts";
import { MetricsPanel } from "./metrics-panel.tsx";
import { ChoiceRenamings } from "./record-detail-row.tsx";
import { chosenSum, sumAtFirst } from "./table-view.ts";
import { metricsButtonId, metricsPanelId } from "./metrics.ts";
import type { Column, GridRecord } from "./record-table.ts";
import { type SidePanel, WithSidePanel } from "./side-panel.tsx";
import { DecideAllItems } from "./draft-menu.tsx";
import { ViewBar } from "./table-controls.tsx";
import { HiddenCount } from "./hidden-rows-shown.tsx";
import { useTableExport } from "./table-export.tsx";

export const noPanels: readonly SidePanel[] = [];

// Side panels a page opens beside the shared table without drawing the table again, so opening one,
// such as an allocation's details, draws only the panels.
export const PanelsBesideContext =
  createContext<readonly SidePanel[]>(noPanels);

// The table's side panels: the page's given beside it first, then its own. What sits beside them
// may ask whether any is open, as a board does.
export function TablePanels({
  bar,
  own,
  pagePanel,
  children,
}: {
  bar: ReactNode;
  own: readonly SidePanel[];
  pagePanel: (panel: SidePanel) => SidePanel;
  children: ReactNode | ((panelOpen: boolean) => ReactNode);
}) {
  const beside = useContext(PanelsBesideContext);
  const panels = [...beside.map(pagePanel), ...own];
  return (
    <WithSidePanel
      bar={bar}
      panels={panels}
      storageKey="fathom-table-panel-width"
    >
      {typeof children === "function" ? children(panels.length > 0) : children}
    </WithSidePanel>
  );
}

export function useGridPanels<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    HeaderGrid<Rec, Change, Request>,
    | "everyone"
    | "table"
    | "rowKind"
    | "draftedFields"
    | "saving"
    | "actions"
    | "onView"
    | "saved"
    | "withDrafts"
    | "renamings"
    | "viewChoices"
    | "count"
    | "countNarrowed"
    | "hiddenRows"
    | "pageParts"
    | "pageFilter"
    | "underBar"
    | "above"
    | "fields"
    | "liveColumn"
    | "allColumns"
    | "known"
    | "columns"
    | "view"
    | "records"
    | "approves"
    | "decidedBy"
    | "approvesRecord"
    | "decidableRow"
    | "fieldsLive"
    | "liveBeside"
    | "nests"
    | "laysOutColumns"
    | "addAll"
    | "countedOnce"
    | "viewed"
    | "shownRecords"
    | "setPanelWriting"
    | "noteChanged"
    | "problem"
    | "setProblem"
    | "rowKey"
    | "at"
    | "activeNow"
    | "editing"
    | "inPanel"
    | "setEditing"
    | "moveTo"
    | "tableScroll"
    | "valueAt"
    | "saveTo"
  >,
) {
  const {
    everyone,
    table,
    rowKind,
    draftedFields,
    saving,
    actions,
    onView,
    saved,
    withDrafts,
    renamings,
    viewChoices,
    count,
    countNarrowed,
    hiddenRows,
    pageParts,
    pageFilter,
    underBar,
    above,
    fields,
    liveColumn,
    allColumns,
    known,
    columns,
    view,
    records,
    approves,
    decidedBy,
    approvesRecord,
    decidableRow,
    fieldsLive,
    liveBeside,
    nests,
    laysOutColumns,
    addAll,
    countedOnce,
    viewed,
    shownRecords,
    setPanelWriting,
    noteChanged,
    problem,
    setProblem,
    rowKey,
    at,
    activeNow,
    editing,
    inPanel,
    setEditing,
    moveTo,
    tableScroll,
    valueAt,
    saveTo,
  } = grid;
  // The drafts waiting among the records and columns shown, which Approvers approve or reject all at
  // once, and among all the table could show, so the menu says how many the view hides.
  const deciding = {
    decidableRow,
    approvesRecord,
    approvesColumn: (field: Field) =>
      mayDecide(approves, { ...noDrafts(), columns: [field.id] }, decidedBy),
    draftsOf: table.drafts,
  };
  const waitingShown = waitingDrafts(
    shownRecords,
    fields.filter((field) => columns.some(({ key }) => key === field.id)),
    deciding,
  );
  const waitingTotal = draftTotal(waitingShown);
  const waitingEverywhere = draftTotal(
    waitingDrafts(everyone, draftedFields, deciding),
  );

  // A column only drafted to be added, or to draw on another list, has no live figures to compare.
  const liveForMetrics = (column: Column<Rec, Change>) => {
    if (addedByDraft(column.field)) return undefined;
    if (fieldsLive.get(column.key)?.listId !== column.field?.listId) {
      return undefined;
    }
    return liveBeside(column) ?? liveColumn(column);
  };
  // Drafts applied leaves out the records drafted to be removed, which count as published and live;
  // Live only counts the records as drafted, to mark what the drafts will move. Worked out only
  // while the metrics show.
  const besides = () => {
    if (!withDrafts) return undefined;
    if (view.show === "drafts") {
      return viewed(everyone.filter(removedWhenApplied));
    }
    return view.show === "live" ? viewed(everyone) : [];
  };
  const metrics = view.breakdown !== undefined && (
    <MetricsPanel
      one={table.one}
      noun={table.noun}
      countKinds={table.countKinds}
      hiddenRows={hiddenRows}
      {...countedRecords(
        withDrafts ? view.show : "live",
        countedOnce(shownRecords),
        ((shown) => shown && countedOnce(shown))(besides()),
        allColumns,
        liveForMetrics,
        table.liveRecords,
        table.takenBackRecords,
      )}
      offered={columns.filter(breaksDown)}
      breakdown={view.breakdown}
      onBreakdown={(breakdown) => {
        onView({ ...view, breakdown });
      }}
      summable={columns.filter((column) => column.sum !== undefined)}
      sum={view.sum ?? sumAtFirst(columns)}
      onSum={(sum) => {
        onView({ ...view, sum: chosenSum(sum, allColumns) });
      }}
      onClose={() => {
        onView({ ...view, breakdown: undefined });
        focusSoon(metricsButtonId);
      }}
    />
  );

  const cellPanel = ((): SidePanel[] => {
    if (inPanel === undefined) return [];
    const { column, readOnly, writes } = inPanel;
    // A kind edited in the side panel has an editor.
    const Editor = kindOf(column).Editor as (props: EditorProps) => ReactNode;
    // The record as it is now while its row is shown, or as it was when the panel opened.
    const row = editing === undefined ? inPanel.row : at(editing).row;
    const key = rowKey(row);
    const id = `cell-${key}-${column.key}-editor`;
    const refused =
      problem?.row === key && problem.column === column.key
        ? problem.message
        : undefined;
    // The panel closes, and the cell it opened from, if shown, has focus again.
    const close = () => {
      setEditing(undefined);
      if (editing !== undefined) moveTo(editing.row, editing.column);
    };
    return [
      {
        key: "cell",
        id: `${id}-panel`,
        name: column.label,
        node: (
          <Editor
            key={id}
            id={id}
            column={labelledFor(
              column,
              row.record
                ? table.nameOf(row.record)
                : table.newRowLabel(rowKind(row)),
            )}
            value={valueAt(row, column)}
            typed=""
            invalid={refused !== undefined}
            problem={refused}
            readOnly={readOnly}
            writes={writes}
            onWriting={setPanelWriting}
            onChanged={noteChanged.set}
            onDone={(edited) => {
              // A refused value keeps the panel open, with what was written and why.
              if (saveTo(row, column, edited)) close();
            }}
            onCancel={() => {
              setProblem(undefined);
              close();
            }}
          />
        ),
      },
    ];
  })();
  // The page's panels show its records' details, whose values mark renamed choices as the cells do.
  const pagePanel = (panel: SidePanel): SidePanel => ({
    ...panel,
    node: <ChoiceRenamings value={renamings}>{panel.node}</ChoiceRenamings>,
  });
  const sidePanels: SidePanel[] = [
    ...cellPanel,
    ...(metrics === false
      ? []
      : [
          {
            key: "metrics",
            id: metricsPanelId,
            name: "metrics",
            node: metrics,
          },
        ]),
  ];

  // Counted as the metrics count them: each record once, leaving out those drafted to be removed
  // where the table applies drafts; on one that doesn't, such as Drafts, a removal is a row like any
  // other.
  const stayingOnce = (rows: readonly Rec[]) =>
    withDrafts ? withoutRemovals(countedOnce(rows)) : countedOnce(rows);
  const staying = stayingOnce(records);

  const exportQuestion = useTableExport({
    table,
    show: known.show,
    shown: shownRecords,
    everyone,
    columns,
    liveColumn,
    saved,
    withDrafts,
    hiddenRows,
  });
  const viewBar = (
    <ViewBar
      one={table.one}
      noun={table.noun}
      columns={allColumns}
      draftFilter={draftColumn}
      barFilters={table.barFilters}
      view={view}
      onView={onView}
      shown={stayingOnce(shownRecords).length}
      total={staying.length}
      counted={
        count?.(staying) ??
        (table.countKinds === undefined ? undefined : (
          <>
            {table.countKinds(staying)}
            <HiddenCount hidden={hiddenRows} />
          </>
        ))
      }
      countedNarrowed={countNarrowed?.(staying, stayingOnce(shownRecords))}
      hiddenRows={hiddenRows}
      groupings={table.groupings}
      nests={nests}
      laysOutColumns={laysOutColumns}
      withDrafts={withDrafts}
      onLeave={() => {
        const active = activeNow();
        moveTo(active.row, active.column);
      }}
      saved={saved}
      choices={viewChoices}
      pageParts={pageParts}
      pageFilter={pageFilter}
      timelineItems={addAll?.(shownRecords)}
      draftItems={
        <>
          {waitingTotal > 0 && (
            <DecideAllItems
              total={waitingTotal}
              everywhere={waitingEverywhere}
              disabled={saving}
              onDecide={(asking) => {
                actions.decide(asking, waitingShown, true);
              }}
            />
          )}
        </>
      }
    />
  );
  const bar = (
    // A table keeps as clear of the bar as of a strip above it; the strip itself sits close under it.
    <Box pb={above === undefined ? "md" : 0}>
      {viewBar}
      {underBar}
    </Box>
  );
  const aboveRows = above !== undefined && (
    <div>
      <TableScrolling.Provider value={tableScroll}>
        {above(shownRecords)}
      </TableScrolling.Provider>
    </div>
  );
  return {
    sidePanels,
    pagePanel,
    exportQuestion,
    bar,
    aboveRows,
  };
}

export type PanelGrid<Rec extends GridRecord, Change, Request> = HeaderGrid<
  Rec,
  Change,
  Request
> &
  ReturnType<typeof useGridPanels<Rec, Change, Request>>;
