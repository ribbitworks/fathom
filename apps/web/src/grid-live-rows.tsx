// SPDX-License-Identifier: Apache-2.0

// The shared table's rows beside its records' own: the Live row under a record whose draft changes
// it, each column's live copy beside it, and the total rows.

import { Table } from "@mantine/core";
import { ColouredName } from "./colour-swatch.tsx";
import { centred, isEmpty, liveContent } from "./grid-columns.tsx";
import { changedIn, type Renaming, wholeCellDraft } from "./grid-drafts.ts";
import type { PanelGrid } from "./grid-panels.tsx";
import { recordTableClasses } from "./page-styles.ts";
import {
  type Column,
  colourOf,
  type DraftOf,
  type GridRecord,
  type RowTotals,
} from "./record-table.ts";
import { FilledIn, MarkedItem } from "./status-mark.tsx";
import { EmptyCell, unlessWarned } from "./grid-cell-parts.tsx";

export function gridLiveRows<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    PanelGrid<Rec, Change, Request>,
    | "columns"
    | "liveColumn"
    | "liveBeside"
    | "liveCell"
    | "withActions"
    | "frozenCell"
    | "recordDraft"
    | "liveStandIn"
  >,
) {
  const {
    columns,
    liveColumn,
    liveBeside,
    liveCell,
    withActions,
    frozenCell,
    recordDraft,
    liveStandIn,
  } = grid;
  const liveCellBeside = (
    record: Rec | undefined,
    column: Column<Rec, Change>,
    index: number,
  ) => {
    const at = frozenCell(index, 1);
    return (
      liveBeside(column) && (
        <Table.Td
          key={`${column.key}-live`}
          aria-hidden="true"
          className={[
            recordTableClasses.recordCell,
            recordTableClasses.liveColumn,
            at.className,
          ].join(" ")}
          style={at.style}
        >
          {liveCell(record, column)}
        </Table.Td>
      )
    );
  };
  // Total rows are not among the rows, so keyboard moves pass over them.
  const totalRow = (
    key: string,
    totals: RowTotals<Rec>,
    label: string,
    summed: readonly Rec[],
    // Its row index, as assistive technology hears it.
    rowIndex: number,
  ) => (
    <Table.Tr
      key={key}
      className={recordTableClasses.recordTotalRow}
      aria-rowindex={rowIndex}
    >
      {columns.flatMap((column, columnIndex) => {
        const frozenAt = frozenCell(columnIndex);
        const className = [
          recordTableClasses.recordCell,
          frozenAt.className,
        ].join(" ");
        return [
          columnIndex === 0 ? (
            <Table.Th
              key={column.key}
              scope="row"
              aria-colindex={columnIndex + 1}
              className={className}
              style={frozenAt.style}
            >
              {label}
            </Table.Th>
          ) : (
            <Table.Td
              key={column.key}
              aria-colindex={columnIndex + 1}
              className={className}
              style={frozenAt.style}
            >
              {totals.cell(summed, column.key)}
            </Table.Td>
          ),
          liveCellBeside(undefined, column, columnIndex),
        ];
      })}
      {withActions ? (
        <Table.Td
          aria-colindex={columns.length + 1}
          className={recordTableClasses.recordCell}
        />
      ) : (
        <EmptyCell />
      )}
    </Table.Tr>
  );
  // Under a record whose draft changes it, the record as it is live, to compare.
  // Assistive technology hears each changed cell's live value instead.
  const liveRow = (
    key: string,
    record: Rec,
    draft: DraftOf<Rec>,
    liveRecord: Rec,
    renamedIn: (column: Column<Rec, Change>) => Renaming | undefined,
  ) => {
    // A warning about a live value, such as a manager who has left, shown in the Live
    // row as in any other.
    const liveWarning = (column: Column<Rec, Change>) =>
      liveColumn(column).status?.(liveRecord);
    return (
      <Table.Tr
        key={`${key}-live`}
        className={recordTableClasses.recordLiveRow}
        aria-hidden="true"
      >
        {columns.flatMap((column, columnIndex) => {
          const standIn = unlessWarned(
            liveStandIn(record, column),
            liveWarning(column),
          );
          const liveShown = changedIn(draft, column)
            ? column.live(draft, record)
            : liveColumn(column).value(liveRecord);
          const frozenAt = frozenCell(columnIndex);
          return [
            <Table.Td
              key={column.key}
              className={[
                recordTableClasses.recordCell,
                frozenAt.className,
              ].join(" ")}
              style={frozenAt.style}
              data-centred={centred(column) ? "" : undefined}
            >
              <MarkedItem
                slot={columnIndex === 0}
                tone={
                  columnIndex === 0 && recordDraft(draft) !== undefined
                    ? "live"
                    : undefined
                }
              >
                <MarkedItem
                  tone={
                    wholeCellDraft(draft, column) === undefined &&
                    renamedIn(column) === undefined
                      ? undefined
                      : "live"
                  }
                >
                  <MarkedItem
                    tone={
                      liveWarning(column) === undefined ? undefined : "warning"
                    }
                    words={liveWarning(column)?.words}
                    spoken={liveWarning(column)?.spoken}
                    empty={
                      standIn === undefined &&
                      isEmpty(liveColumn(column).value(liveRecord))
                    }
                  >
                    {standIn === undefined ? (
                      <ColouredName
                        colour={
                          isEmpty(liveShown)
                            ? null
                            : colourOf(liveColumn(column), liveRecord)
                        }
                        keepsPlace={column.keepsColourPlace === true}
                      >
                        {(
                          liveColumn(column).liveContent ??
                          liveColumn(column).content
                        )?.(liveRecord) ??
                          liveContent(liveColumn(column), liveShown)}
                      </ColouredName>
                    ) : (
                      <FilledIn>{standIn}</FilledIn>
                    )}
                  </MarkedItem>
                  {liveColumn(column).facts?.(liveRecord)}
                </MarkedItem>
              </MarkedItem>
            </Table.Td>,
            liveCellBeside(record, column, columnIndex),
          ];
        })}
        {withActions ? (
          <Table.Td className={recordTableClasses.recordCell} />
        ) : (
          <EmptyCell />
        )}
      </Table.Tr>
    );
  };
  return { liveCellBeside, totalRow, liveRow };
}
