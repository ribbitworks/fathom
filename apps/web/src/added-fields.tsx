// SPDX-License-Identifier: Apache-2.0

// A record's values in the columns added to its table, as a dialog that adds or changes the record
// asks for them.

import { Box } from "@mantine/core";
import { type ReactNode, useState } from "react";
import {
  type AddedColumns,
  addedColumnsOf,
  addedColumnsTitle,
  changesTogether,
} from "./added-columns.ts";
import { type CellChange, cellKinds } from "./cell-kinds.tsx";
import { fileIdsIn } from "./file-values.ts";
import type { FilesPlace } from "./files-field.tsx";
import { isEmpty } from "./grid-columns.tsx";
import { newRecordProblems } from "./grid-saving.ts";
import { useNewRecordEditing } from "./new-record-editing.ts";
import {
  type FormValues,
  newRecordFields,
  newRecordId,
} from "./new-record-panel.tsx";
import { RecordSection } from "./record-details.tsx";
import { Row } from "./record-detail-row.tsx";
import classes from "./record-details.module.css";
import type { FormUnits } from "./record-editing.tsx";
import {
  type CellRecord,
  type Column,
  noOthers,
  noRecordProblem,
} from "./record-table.ts";
import type { CellValue } from "./table-view.ts";

// The added columns don't differ by the record's kind.
const anyKind = "";

// A note is written in a side panel, which a dialog covers.
const takenHere = ({ kind }: Pick<Column<never>, "kind">) =>
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  cellKinds[kind].inPanel !== true;

const valueIn = (values: FormValues, { key }: { key: string }) =>
  new Map(Object.entries(values)).get(key) as CellValue;

export interface AddedFields {
  // The Columns section, or nothing while the table has no column the dialog takes.
  section: ReactNode;
  // Why the record can't be saved here, for the dialog's main button: a note it needs is missing.
  turnedOff: string | undefined;
  // Whether any value differs from how the dialog opened, or was refused or is still being entered, so
  // leaving it may ask first.
  changed: boolean;
  // Whether an editor stays open, holding a value it won't give up, so saving waits.
  unfinished: () => boolean;
  // Names what is wrong under each value, with focus on the first if asked, saying whether anything is.
  refuses: (focus: boolean) => boolean;
  // The values changed, as one change to save with the record's own.
  change: () => CellChange;
  // Whether that change takes away a file, which can't be undone.
  removesFiles: boolean;
}

// The dialog gives its fields NewFormEnter, and takes the value being typed with checkTyped before it
// saves, as New forms do.
export function useAddedFields({
  added,
  record,
  notesOn,
  files,
}: {
  // The columns added to the record's table, with the conversions its effort is shown by.
  added: AddedColumns;
  // The record being changed; none for a new one.
  record: CellRecord | undefined;
  // Where notes are added instead, such as the Milestones tab.
  notesOn: string;
  // Where the record being changed keeps its files.
  files?: FilesPlace | undefined;
}): AddedFields {
  const [entered, setEntered] = useState<FormValues>({});
  const [units, setUnits] = useState<FormUnits>();
  const startingIn = (all: readonly Column<CellRecord, CellChange>[]) =>
    record === undefined
      ? {}
      : Object.fromEntries(
          all.map((column) => [column.key, column.value(record)]),
        );
  const {
    columns,
    values,
    inTheirUnits,
    editing,
    refuse,
    refuseEntered,
    withRefused,
    unfinished,
    holdsUnsaved,
  } = useNewRecordEditing<CellRecord, CellChange>({
    kind: anyKind,
    offered: addedColumnsOf(added),
    given: (all) => ({ ...startingIn(all), ...entered }),
    recordProblem: noRecordProblem,
    leavesRefused: true,
    units,
    onUnits: setUnits,
    onValue: (key, value) => {
      setEntered((current) => ({ ...current, [key]: value }));
    },
    files,
  });
  const opening = newRecordFields(
    inTheirUnits,
    anyKind,
    startingIn(inTheirUnits),
  ).values;
  const shown = columns.filter(takenHere);
  const changedColumns = shown.filter(
    (column) =>
      JSON.stringify(valueIn(values, column)) !==
      JSON.stringify(valueIn(opening, column)),
  );
  const noteNeeded = columns.find(
    (column) =>
      !takenHere(column) && column.required && isEmpty(valueIn(values, column)),
  );
  return {
    section: shown.length > 0 && (
      <Box fz="sm" className={classes.inDialog}>
        <RecordSection id="added-fields" title={addedColumnsTitle}>
          {shown.map((column) => (
            <Row
              key={column.key}
              column={column}
              value={valueIn(values, column)}
              editing={editing(column)}
            />
          ))}
        </RecordSection>
      </Box>
    ),
    turnedOff:
      noteNeeded &&
      `${noteNeeded.label} is needed. Notes are added on ${notesOn}.`,
    changed: changedColumns.length > 0 || holdsUnsaved(newRecordId),
    unfinished: () => unfinished(newRecordId),
    refuses: (focus) => {
      const found = withRefused(
        newRecordId,
        shown,
        newRecordProblems(shown, anyKind, values, noRecordProblem, noOthers),
      );
      if (focus && found.length > 0) refuseEntered(newRecordId, found, shown);
      else {
        refuse(
          newRecordId,
          found.map(({ column, message }) => ({ key: column, message })),
        );
      }
      return found.length > 0;
    },
    removesFiles: changedColumns.some((column) => {
      const kept = new Set(fileIdsIn(valueIn(values, column)));
      return fileIdsIn(valueIn(opening, column)).some((id) => !kept.has(id));
    }),
    change: () =>
      changesTogether(
        changedColumns.map((column) => column.change(valueIn(values, column))),
      ),
  };
}
