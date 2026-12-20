// SPDX-License-Identifier: Apache-2.0

// The shared table's rows beside its records' own: the Live row under a record whose draft changes
// it, the published draft under a private change over one, each column's live copy beside it, and
// the total rows.

import { Table } from "@mantine/core";
import { ColouredName } from "./colour-swatch.tsx";
import { centred, isEmpty, liveContent } from "./grid-columns.tsx";
import {
  marksColumn,
  type Renaming,
  cellDraftOf,
  changesCell,
  draftChanges,
  markedFor,
  renamedWas,
  listsRecords,
  sharedChanges,
  wholeCellDraft,
} from "./grid-drafts.ts";
import type { PanelGrid } from "./grid-panels.tsx";
import { recordTableClasses } from "./page-styles.ts";
import { draftTintClass } from "./draft-tints.ts";
import { draftTint } from "./draft-marks.ts";
import {
  type Column,
  colourOf,
  type DraftOf,
  type GridRecord,
  type RowTotals,
} from "./record-table.ts";
import { FilledInCell } from "./stand-in-source.tsx";
import { DraftedItem, MarkedItem } from "./status-mark.tsx";
import {
  EmptyCell,
  markedCellClass,
  renamedCellClass,
  unlessWarned,
} from "./grid-cell-parts.tsx";
import { CellValueMarks } from "./grid-cell-value.tsx";
import { emptyStandInOf } from "./grid-saving.ts";

export function gridLiveRows<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    PanelGrid<Rec, Change, Request>,
    | "columns"
    | "liveColumn"
    | "sharedColumn"
    | "liveBeside"
    | "liveCell"
    | "withActions"
    | "frozenCell"
    | "recordDraft"
    | "sharedNamesChanges"
  >,
) {
  const {
    columns,
    liveColumn,
    sharedColumn,
    liveBeside,
    liveCell,
    withActions,
    frozenCell,
    recordDraft,
    sharedNamesChanges,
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
            // Worked out from the record and the column as they are live, so a stand-in made from
            // other cells or other records uses their live values too.
            emptyStandInOf(liveColumn(column), liveRecord),
            liveWarning(column),
          );
          const marks = markedFor(column, record);
          const liveShown = marksColumn(draft, column, record)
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
              data-shaded={liveColumn(column).shaded?.(liveRecord) || undefined}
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
                    wholeCellDraft(draft, marks) === undefined &&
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
                      <FilledInCell
                        column={liveColumn(column)}
                        record={liveRecord}
                        standIn={standIn}
                      />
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
  // Under a private change over a published draft, the record as that draft has it, as everyone
  // else sees it, its marks on the values that draft changes, and on those another record's draft
  // changes, as the record's own row has them. Assistive technology hears the private row and the
  // Live values instead.
  const sharedRow = (
    key: string,
    shared: Rec,
    liveRecord: Rec | undefined,
    cellDrafts: ReadonlyMap<string, DraftOf<Rec>> | undefined,
    renamedIn: (
      column: Column<Rec, Change>,
      marking: DraftOf<Rec> | undefined,
    ) => Renaming | undefined,
    renamings: ReadonlyMap<string, Renaming>,
  ) => {
    const draft = shared.draft as DraftOf<Rec>;
    return (
      <Table.Tr
        key={`${key}-shared`}
        className={[
          draftTintClass(draftTint(draft, "both")),
          recordTableClasses.sharedRow,
        ].join(" ")}
        aria-hidden="true"
      >
        {columns.map(sharedColumn).flatMap((column, columnIndex) => {
          // Another record's draft marks a value it changes first, as in the record's own row. With
          // no live record, the published draft adds it, so what it changes is as any addition's.
          // Else, where the table names exactly what the published draft changes, what it names
          // counts too, for a column's value that leaves the change out, such as a month grid's
          // percentages.
          const cellDraft = cellDraftOf(cellDrafts, column) ?? draft;
          const changes =
            cellDraft !== draft
              ? changesCell(cellDraft, column)
              : liveRecord === undefined
                ? draftChanges(draft, column)
                : !listsRecords(draft, column) &&
                  (sharedChanges(column, shared, liveRecord) ||
                    (sharedNamesChanges && draftChanges(draft, column)));
          const marking = changes ? cellDraft : undefined;
          const value = column.value(shared);
          const renamed = renamedIn(column, marking);
          const warning = column.status?.(shared);
          const frozenAt = frozenCell(columnIndex);
          return [
            <Table.Td
              key={column.key}
              className={[
                recordTableClasses.recordCell,
                marking === undefined
                  ? renamedCellClass(renamed, draft)
                  : markedCellClass(column, marking),
                frozenAt.className,
              ].join(" ")}
              style={frozenAt.style}
              data-centred={centred(column) ? "" : undefined}
              data-shaded={column.shaded?.(shared) || undefined}
            >
              <DraftedItem
                slot={columnIndex === 0}
                draft={columnIndex === 0 ? recordDraft(draft) : undefined}
              >
                <CellValueMarks
                  column={column}
                  liveColumn={liveColumn(column)}
                  record={shared}
                  value={value}
                  cellDraft={marking}
                  cellMarked={marking}
                  renamed={renamed}
                  renamedWas={
                    renamed === undefined
                      ? undefined
                      : renamedWas(column, value, renamings, renamed)
                  }
                  // The published draft's record holds its values, not another record's draft's.
                  liveValue={(shownDraft) =>
                    column.live(
                      shownDraft,
                      shownDraft === draft ? shared : undefined,
                    )
                  }
                  warning={warning}
                  standIn={unlessWarned(
                    emptyStandInOf(column, shared),
                    warning,
                  )}
                />
                {column.facts?.(shared)}
              </DraftedItem>
            </Table.Td>,
            liveCellBeside(shared, column, columnIndex),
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
  return { liveCellBeside, totalRow, liveRow, sharedRow };
}
