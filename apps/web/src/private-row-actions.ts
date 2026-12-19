// SPDX-License-Identifier: Apache-2.0

// What a private page's table does to its rows and columns.

import {
  allOf,
  type Permission,
  type PrivatePage,
  privateRowSchema,
} from "@fathom/shared";
import { withCellChange } from "./added-columns.ts";
import { refusedAmong } from "./api.ts";
import { columnRemover, type useColumnDialog } from "./column-editing.tsx";
import type { ColumnPlace } from "./column-places.ts";
import type { CellChange } from "./cell-kinds.tsx";
import {
  addPrivateRow,
  changePrivateRow,
  pageSaved,
  removePrivateRow,
} from "./private-pages.ts";
import { withPageColumns } from "./private-columns.ts";
import type { PrivateRecord } from "./private-table.ts";
import { noRecordActions, type RecordActions } from "./record-table.ts";
import type { AskRemoval } from "./removal-question.tsx";
import { type RecordSaving, type Saved, undoOffered } from "./saving.ts";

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

export function privateRowActions({
  pageId,
  place,
  columnDialog,
  permissions,
  changes: { save, undoable, done },
  nameOf,
  ask,
}: {
  pageId: string;
  place: ColumnPlace<PrivatePage>;
  columnDialog: Pick<ReturnType<typeof useColumnDialog>, "open">;
  permissions: readonly Permission[];
  changes: RecordSaving<PrivatePage>;
  nameOf: (row: PrivateRecord) => string;
  ask: AskRemoval;
}): RecordActions<PrivateRecord, CellChange, CellChange> {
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
            // Each is removed whatever becomes of the others, and the failure named is the add's, of
            // the row after those added.
            await Promise.allSettled(
              ids.map((id) => removePrivateRow(pageId, id)),
            );
            return refusedAmong([ids.length])(error);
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
    update: (row, change, saving) => {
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
        onSaved: undoOffered(undoable, saving),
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
    editColumn: (field) => {
      columnDialog.open({ kind: "edit", field });
    },
    ...(permissions.includes("data:classify")
      ? {
          moveColumnClass: (field, from) => {
            columnDialog.open({ kind: "move", field, from });
          },
        }
      : {}),
    // A column takes every row's value in it away, so it is removed only once asked, then says
    // so, with Undo.
    removeColumnAsks: place.savesAtOnce,
    removeColumn: columnRemover(place, { save, done }, withPageColumns, ask),
  };
}
