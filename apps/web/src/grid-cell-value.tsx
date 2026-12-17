// SPDX-License-Identifier: Apache-2.0

// A record's value in a cell of the shared table, after the marks of the draft that changes it, as a
// record's own row draws it and as the published draft's row under a private change does.

import type { ReactNode } from "react";
import { ColouredName } from "./colour-swatch.tsx";
import { type Was, wasWords } from "./draft-marks.ts";
import { cellContent, isEmpty, neverEmpty, shown } from "./grid-columns.tsx";
import { changedBy, type Renaming, wholeCellDraft } from "./grid-drafts.ts";
import {
  type Column,
  colourOf,
  type DraftOf,
  type GridRecord,
} from "./record-table.ts";
import { FilledInCell } from "./stand-in-source.tsx";
import { DraftedItem, MarkedItem } from "./status-mark.tsx";
import { recordTableClasses } from "./page-styles.ts";
import type { CellValue } from "./table-view.ts";

export function CellValueMarks<Rec extends GridRecord, Change>({
  column,
  liveColumn,
  record,
  value,
  cellDraft,
  cellMarked,
  renamed,
  renamedWas,
  liveValue,
  warning,
  standIn,
  shownValue = true,
  names = false,
  editing,
}: {
  column: Column<Rec, Change>;
  liveColumn: Column<Rec, Change>;
  record: Rec | undefined;
  value: CellValue;
  // The draft that changes the value, and the one whose mark it has, which another's can be.
  cellDraft: DraftOf<Rec> | undefined;
  cellMarked: DraftOf<Rec> | undefined;
  renamed?: Renaming | undefined;
  renamedWas?: Was | undefined;
  // The value as it is live under the draft that changes it.
  liveValue: (draft: DraftOf<Rec>) => CellValue;
  warning?: { words: string; spoken?: string | undefined } | undefined;
  standIn?: string | undefined;
  // False where the cell shows nothing, such as a column the row's kind has none of.
  shownValue?: boolean;
  // Whether it names a record whose details a click on its cell opens.
  names?: boolean;
  // The editor in its place while the cell is edited, with no marks.
  editing?: ReactNode;
}) {
  const edited = editing !== undefined;
  const content =
    record && column.content
      ? column.content(record)
      : cellContent(column, value);
  return (
    <DraftedItem
      dataClass={
        record === undefined || edited
          ? undefined
          : column.recordClass?.(record)
      }
      draft={
        edited
          ? undefined
          : (renamed?.draft ?? wholeCellDraft(cellMarked, column))
      }
      by={edited ? undefined : (renamed?.by ?? changedBy(cellDraft, column))}
      was={
        renamed === undefined
          ? !edited &&
            cellDraft !== undefined &&
            wholeCellDraft(cellDraft, column) !== undefined
            ? wasWords(
                (record && column.liveWords?.(record)) ??
                  shown(liveColumn, liveValue(cellDraft)),
              )
            : undefined
          : renamedWas
      }
      named={
        edited || record === undefined
          ? undefined
          : column.draftedChange?.(record)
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
        {edited
          ? editing
          : shownValue &&
            (standIn === undefined ? (
              <ColouredName
                colour={
                  record === undefined || isEmpty(value)
                    ? null
                    : colourOf(column, record)
                }
                keepsPlace={column.keepsColourPlace === true}
              >
                {names ? (
                  <span className={recordTableClasses.openingName}>
                    {content}
                  </span>
                ) : (
                  content
                )}
              </ColouredName>
            ) : (
              <FilledInCell column={column} record={record} standIn={standIn} />
            ))}
      </MarkedItem>
    </DraftedItem>
  );
}
