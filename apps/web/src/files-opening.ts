// SPDX-License-Identifier: Apache-2.0

// The opening of a table's Files cell: where its record's files are shown, added and removed.

import {
  focusOnOpening,
  openedFromCell,
  showOnOpening,
} from "./details-focus.ts";
import { changeId, labelId } from "./record-editing.tsx";
import type { Column, GridRecord, RecordTable } from "./record-table.ts";

// A table's columns with each Files column showing its record's files in its details, at them, and
// opening them to add files there for those who may.
export function filesOpening<Rec extends GridRecord, Change>(
  { showDetails }: Pick<RecordTable<Rec, Change, unknown>, "showDetails">,
  changesFiles: (record: Rec, column: Column<Rec, Change>) => boolean,
) {
  const show =
    showDetails &&
    ((record: Rec, column: Column<Rec, Change>) => {
      openedFromCell(record.id, column.key);
      showDetails(record);
    });
  return (column: Column<Rec, Change>): Column<Rec, Change> =>
    column.kind !== "files" || show === undefined
      ? column
      : {
          ...column,
          shows: (record) => {
            showOnOpening(record.id, labelId(column));
            show(record, column);
          },
          opens: {
            label: () => `Change ${column.label}`,
            offered: (record) => changesFiles(record, column),
            open: (record) => {
              focusOnOpening(record.id, changeId(column));
              show(record, column);
            },
          },
        };
}
