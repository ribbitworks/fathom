// SPDX-License-Identifier: Apache-2.0

// Entering the values of a record being added, or changed in a dialog, in fields made from its table's
// columns, each number in the unit chosen for it.

import type { FilesPlace } from "./files-field.tsx";
import type { NoteContext, NoteOpening } from "./note-editing.tsx";
import {
  type FormValues,
  newRecordFields,
  newRecordId,
} from "./new-record-panel.tsx";
import {
  type FormUnits,
  type RecordEditingContext,
  unitEntry,
  useRecordEditing,
} from "./record-editing.tsx";
import {
  type Column,
  type GridRecord,
  noOthers,
  type RecordTable,
} from "./record-table.ts";
import type { CellValue } from "./table-view.ts";

export function useNewRecordEditing<Rec extends GridRecord, Change>({
  name = "",
  kind,
  offered,
  given,
  recordProblem,
  leavesRefused = false,
  notes,
  units,
  onUnits,
  onValue,
  files,
}: {
  // What a note's panel calls the record.
  name?: string;
  kind: string;
  offered: readonly Column<Rec, Change>[];
  // The values so far, given the columns in their units, as a value can depend on its unit.
  given: (columns: readonly Column<Rec, Change>[]) => FormValues;
  recordProblem: RecordTable<Rec, Change, unknown>["recordProblem"];
  leavesRefused?: RecordEditingContext<Rec, Change>["leavesRefused"];
  notes?: NoteOpening;
  units: FormUnits;
  onUnits: (units: FormUnits) => void;
  onValue: (key: string, value: CellValue) => void;
  // Where a saved record being changed in the form keeps its files.
  files?: FilesPlace | undefined;
}) {
  const { inUnits, onUnit } = unitEntry(units, onUnits);
  const inTheirUnits = offered.map((column) => inUnits(column));
  const fields = newRecordFields(inTheirUnits, kind, given(inTheirUnits));
  const { editingOf, ...entry } = useRecordEditing<
    Rec,
    Change,
    NoteContext<Rec, Change>
  >(notes);
  const editing = editingOf({
    id: newRecordId,
    kind,
    name,
    values: fields.values,
    adding: true,
    leavesRefused,
    others: noOthers,
    recordProblem,
    save: (_change, column, value) => {
      onValue(column.key, value);
    },
    onUnit,
    ...(files === undefined ? {} : { files }),
  });
  return { ...fields, ...entry, inTheirUnits, editing };
}
