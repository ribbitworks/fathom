// SPDX-License-Identifier: Apache-2.0

// Files pasted into a table's Files cell, such as a screenshot.

import { type ClipboardEvent, useLayoutEffect, useRef } from "react";
import { addFiles, pastedFiles } from "./file-adding.ts";
import { filesIn, filesValue } from "./file-values.ts";
import type { Cell } from "./grid-places.ts";
import type { SavingGrid } from "./grid-saving.ts";
import type { Column, GridRecord } from "./record-table.ts";
import type { PlacedRow } from "./row-groups.ts";
import { today } from "./today.ts";

// Pasting into a cell: files pasted into a record's Files cell are added as Add files adds them in
// its details, for those who may, with a refusal under the row. Anything else is pasted as a value.
export function useFilePasting<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    SavingGrid<Rec, Change, Request>,
    "at" | "onPaste" | "records" | "rowKey" | "saveTo" | "setProblem"
  > & {
    changesFiles: (record: Rec, column: Column<Rec, Change>) => boolean;
  },
) {
  // The cells, by record and column, whose pasted files are being sent; another paste waits for
  // them, as it would be saved over them.
  const sending = useRef(new Set<string>());
  // The grid as last drawn, since a record may change while its files are sent.
  const latest = useRef(grid);
  useLayoutEffect(() => {
    latest.current = grid;
  });

  const sendPasted = async (
    row: PlacedRow<Rec>,
    column: Column<Rec, Change>,
    files: File[],
    place: string,
  ) => {
    sending.current.add(place);
    let added: Awaited<ReturnType<typeof addFiles>>;
    try {
      added = await addFiles(
        column,
        filesIn(column.value(row.record)),
        files,
        () => undefined,
      );
    } finally {
      sending.current.delete(place);
    }
    const now = latest.current;
    const record = now.records.find(({ id }) => id === row.record.id);
    if (record === undefined || !now.changesFiles(record, column)) return;
    const current = { ...row, record };
    if ("refusal" in added) {
      now.setProblem({
        row: now.rowKey(current),
        column: column.key,
        message: added.refusal,
      });
    } else {
      now.saveTo(
        current,
        column,
        filesValue([...added.added, ...filesIn(column.value(record))]),
      );
    }
  };

  const onPaste = (event: ClipboardEvent, cell: Cell) => {
    const { row, column } = grid.at(cell);
    const files =
      column.kind === "files" ? pastedFiles(event.clipboardData, today()) : [];
    if (files.length === 0) {
      grid.onPaste(event, cell);
      return;
    }
    if (row.newRow !== undefined || !grid.changesFiles(row.record, column)) {
      return;
    }
    event.preventDefault();
    const place = `${row.record.id} ${column.key}`;
    if (!sending.current.has(place)) {
      void sendPasted(row, column, files, place);
    }
  };
  return { onPaste };
}
