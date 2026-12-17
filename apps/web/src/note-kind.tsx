// SPDX-License-Identifier: Apache-2.0

// The note kind of cell in a table of records: how a note is read, shown, pasted, saved and edited.

import { cleanNote, notePlainText, noteProblem } from "@fathom/shared";
import type { CellKind } from "./cell-kinds.tsx";
import {
  NoteCell,
  noteCellChars,
  NotePanel,
  notePreview,
} from "./note-editor.tsx";
import type { CellValue } from "./table-view.ts";

// A note column's cells always hold a note's Markdown, empty for none.
export const noteOf = (value: CellValue): string => value as string;

export const note: CellKind = {
  empty: "",
  // The key is a column's own.
  // eslint-disable-next-line security/detect-object-injection
  read: (source, key) => source.notes?.[key] ?? "",
  inWords: (_column, value) => notePreview(noteOf(value)),
  inDetail: (_column, value) => notePlainText(noteOf(value)),
  problem: (_column, value) => noteProblem(noteOf(value)),
  ownField: {
    read: (held) => (typeof held === "string" ? held : ""),
    save: (value) => (noteOf(value) === "" ? null : noteOf(value)),
  },
  pasted: (_column, content) => ({ value: cleanNote(content) }),
  change: (key, value) => ({
    notes: { [key]: noteOf(value) === "" ? null : noteOf(value) },
  }),
  width: () => noteCellChars,
  measured: false,
  breaksDown: "never",
  inPanel: true,
  Editor: ({
    id,
    column,
    value,
    problem,
    readOnly,
    writes,
    onWriting,
    onChanged,
    onDone,
    onCancel,
  }) => (
    <NotePanel
      id={id}
      title={column.label}
      note={noteOf(value)}
      refused={problem}
      canEdit={!readOnly}
      writes={writes}
      onWriting={onWriting}
      onChanged={onChanged}
      onSave={(saved) => {
        onDone(saved, "leave");
      }}
      onClose={onCancel}
    />
  ),
  Cell: ({ value }) => <NoteCell note={noteOf(value)} />,
};
