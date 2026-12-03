// SPDX-License-Identifier: Apache-2.0

// What a private page's table does to its rows and columns.

import { allOf, type PrivatePage, privateRowSchema } from "@fathom/shared";
import { withCellChange } from "./added-columns.ts";
import { columnRemoval } from "./column-editing.tsx";
import type { CellChange } from "./cell-kinds.tsx";
import {
  addPrivateRow,
  changePrivateRow,
  removePrivateColumn,
  removePrivateRow,
  type SavedPage,
} from "./private-pages.ts";
import type { PrivateRecord } from "./private-table.ts";
import { noRecordActions, type RecordActions } from "./record-table.ts";
import { type RemovalQuestion, removalQuestion } from "./removal-question.tsx";
import type { RecordSaving, Saved } from "./saving.ts";

const noValues = { values: {}, links: {} };

// A row as the table shows it with a change applied, before the change is saved.
const changedRow = (
  row: Pick<PrivateRecord, "id" | "key" | "values" | "links">,
  change: CellChange,
): PrivateRecord =>
  privateRowSchema.parse({
    id: row.id,
    key: row.key,
    ...withCellChange(row, change),
  });

const withRows = (
  page: PrivatePage,
  rows: (shown: PrivatePage["rows"]) => PrivatePage["rows"],
): PrivatePage => ({ ...page, rows: rows(page.rows) });

// A save's answer, with the page as it now is, shown without reading it again.
const pageSaved = ({
  page,
  changeSetId,
}: SavedPage): Saved<never, PrivatePage> => ({ changeSetId, data: page });

export function privateRowActions({
  pageId,
  changes: { save, undoable, done },
  nameOf,
  ask,
}: {
  pageId: string;
  changes: RecordSaving<PrivatePage>;
  nameOf: (row: PrivateRecord) => string;
  ask: (question: RemovalQuestion, go: () => void, kept?: () => void) => void;
}): RecordActions<PrivateRecord, CellChange, CellChange> {
  const removeColumn = columnRemoval<PrivatePage>(
    async (field) => pageSaved(await removePrivateColumn(pageId, field.id)),
    { save, done },
    (page, field) => ({
      ...page,
      columns: page.columns.filter(({ id }) => id !== field.id),
    }),
  );
  return {
    ...noRecordActions<PrivateRecord, CellChange, CellChange>(),
    // Rows are added one after another, each in its order, so the page reads as typed. Several,
    // as pasted, are kept all or none: if one is refused, those already saved are removed again.
    // Undo takes back the last, the change it offers, leaving the others.
    add: (added, onAdded, onFailed, onRefused) => {
      const adding = added.map(({ id, request }) =>
        changedRow({ id, key: null, ...noValues }, request),
      );
      // The page as saved just before the last row was added, which Undo shows at once.
      let beforeLast: PrivatePage | undefined;
      save({
        next: (page) => withRows(page, (rows) => [...rows, ...adding]),
        save: async () => {
          const ids: string[] = [];
          let answer: Saved<never, PrivatePage> = { changeSetId: null };
          try {
            for (const { request } of added) {
              const saved = await addPrivateRow(pageId, request);
              // Rows are read in the order added, so the row added is the last.
              ids.push(...saved.page.rows.slice(-1).map(({ id }) => id));
              if (ids.length < added.length) beforeLast = saved.page;
              answer = pageSaved(saved);
            }
          } catch (error) {
            // Each is removed whatever becomes of the others, and the failure named is the add's.
            await Promise.allSettled(
              ids.map((id) => removePrivateRow(pageId, id)),
            );
            throw error;
          }
          onAdded(ids);
          return answer;
        },
        failure: `Fathom could not add ${allOf(adding.map(nameOf))}. Try again in a moment.`,
        onFailed,
        onRefused,
        onSaved: (changeSetId, before) => {
          undoable(changeSetId, beforeLast ?? before);
        },
      });
    },
    update: (row, change) => {
      save({
        next: (page) =>
          withRows(page, (rows) =>
            rows.map((other) =>
              other.id === row.id ? changedRow(other, change) : other,
            ),
          ),
        save: async () =>
          pageSaved(await changePrivateRow(pageId, row.id, change)),
        failure: `Fathom could not change ${nameOf(row)}.`,
        onSaved: undoable,
      });
    },
    // Removing a row takes it out of view, so a notification says so, with Undo.
    remove: (row) => {
      save({
        next: (page) =>
          withRows(page, (rows) => rows.filter(({ id }) => id !== row.id)),
        save: async () => pageSaved(await removePrivateRow(pageId, row.id)),
        failure: `Fathom could not remove ${nameOf(row)}.`,
        onSaved: (changeSetId, before) => {
          done(`Removed ${nameOf(row)}.`, changeSetId, before);
        },
      });
    },
    // A column takes every row's value in it away, so it is removed only once asked, then says
    // so, with Undo.
    removeColumnAsks: true,
    removeColumn: (field, { removed, kept }) => {
      ask(
        removalQuestion({ kind: "column", name: field.name }),
        () => {
          removeColumn(field, { removed });
        },
        kept,
      );
    },
  };
}
