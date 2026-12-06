// SPDX-License-Identifier: Apache-2.0

// The opening of a table's Files cell: where its record's files are added and removed.

import { focusOnOpening, openedFromCell } from "./details-focus.ts";
import { changeId } from "./record-editing.tsx";
import type { Column, GridRecord, RecordTable } from "./record-table.ts";

// A table's columns with each Files column opening its record's files, at them, for those who may
// add files there: in the details, or where the table says instead.
export function filesOpening<Rec extends GridRecord, Change>(
  table: Pick<RecordTable<Rec, Change, unknown>, "showDetails" | "showFiles">,
  changesFiles: (record: Rec, column: Column<Rec, Change>) => boolean,
) {
  const { showDetails, showFiles } = table;
  const show =
    showFiles ??
    (showDetails &&
      ((record: Rec, column: Column<Rec, Change>) => {
        focusOnOpening(record.id, changeId(column));
        openedFromCell(record.id, column.key);
        showDetails(record);
      }));
  return (column: Column<Rec, Change>): Column<Rec, Change> =>
    column.kind !== "files" || show === undefined
      ? column
      : {
          ...column,
          opens: {
            label: () => `Change ${column.label}`,
            offered: (record) => changesFiles(record, column),
            open: (record) => {
              show(record, column);
            },
          },
        };
}
