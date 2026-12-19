// SPDX-License-Identifier: Apache-2.0

// Adding, changing and deleting a table's added columns in the column dialog, and discarding or
// sending again a column's draft.

import { type AskDiscard, discardAsking } from "./discard-draft.tsx";
import type {
  ClassAccess,
  ColumnTable,
  PlanColumns,
  Field,
  List,
  Tier,
} from "@fathom/shared";
import { useState } from "react";
import { ColumnDialog } from "./column-dialog.tsx";
import type { ColumnPlace } from "./column-places.ts";
import {
  changesQuestion,
  newRecordQuestion,
  useEscapeLeaves,
  useDiscardQuestion,
} from "./discard-question.tsx";
import { useDialogState, AppDialog } from "./dialog-actions.tsx";
import { columnHeadingId } from "./column-header.tsx";
import { focusIdSoon, focusSoon } from "./focus.ts";
import { tableCellOrHeading } from "./grid-row.tsx";
import { liveFields } from "./live-records.ts";
import { MoveClassModal, showMoved } from "./move-class-dialog.tsx";
import { discardColumnDraft, resubmitColumnDraft } from "./column-requests.ts";
import {
  type AskRemoval,
  removalQuestion,
  removedWords,
  useRemovalQuestion,
} from "./removal-question.tsx";
import type { useSaving } from "./saving.ts";
import type { OwnDay } from "./calculation-fields.tsx";

type Dialog =
  | { kind: "new" }
  | { kind: "edit"; field: Field }
  | { kind: "move"; field: Field; from: Tier };

type TableColumns = Pick<PlanColumns, "fields" | "order">;

// What a page's saving gives the columns' changes.
type ColumnSaving<Data> = Pick<
  ReturnType<typeof useSaving<Data>>,
  "save" | "shown" | "undoable" | "done"
>;

// Closed, focus goes back to the column's heading, found by its field, since saving may draw it anew
// under another name; a new column's dialog goes back to what opened it.
export function useColumnDialog() {
  const state = useDialogState<Dialog>();
  return {
    ...state,
    open: (next: Dialog, whereBack?: () => void) => {
      state.open(
        next,
        whereBack ??
          (next.kind === "new"
            ? undefined
            : () => {
                focusIdSoon(columnHeadingId(next.field.id), tableCellOrHeading);
              }),
      );
    },
  };
}

// A column's draft discarded shows the column as it is live at once, gone where the draft adds it.
export function columnDraftActions<Data>(
  table: ColumnTable,
  { save, undoable, done }: ColumnSaving<Data>,
  askDiscard: AskDiscard,
  withColumns: WithColumns<Data>,
) {
  return {
    discardColumn: (field: Pick<Field, "id" | "name" | "draft">) => {
      discardAsking(
        askDiscard,
        {
          draft: field.draft,
          target: { kind: "column", id: field.id, table },
          name: field.name,
        },
        {
          save: (failure, onSaved) => {
            save({
              next: (data) =>
                withColumns(data, ({ fields }) => ({
                  fields: fields.flatMap((other) =>
                    other.id === field.id ? liveFields([other]) : [other],
                  ),
                })),
              save: () => discardColumnDraft(field.id, table),
              failure,
              onSaved,
            });
          },
          done,
        },
      );
    },
    resubmitColumn: (id: string) => {
      save({
        next: (data) => data,
        save: () => resubmitColumnDraft(id, table),
        failure: "Fathom could not send the draft for approval again.",
        onSaved: (changeSetId, before) => {
          undoable(changeSetId, before);
        },
      });
    },
  };
}

export type WithColumns<Data> = (
  data: Data,
  change: (columns: TableColumns) => Partial<TableColumns>,
) => Data;

// Removes a column, showing the data without it at once, then saying so, with Undo; removed is called
// once it's gone from view, to move focus. Given a way to ask, it asks first, and kept is called when
// the column is kept.
export function columnRemover<Data>(
  place: Pick<ColumnPlace<Data>, "remove">,
  { save, done }: Pick<ColumnSaving<Data>, "save" | "done">,
  withColumns: WithColumns<Data>,
  ask?: AskRemoval,
) {
  return (
    field: Field,
    { removed, kept }: { removed: () => void; kept?: () => void },
  ) => {
    const column = { kind: "column", name: field.name };
    const go = () => {
      save({
        next: (data) =>
          withColumns(data, ({ fields: shown }) => ({
            fields: shown.filter((other) => other.id !== field.id),
          })),
        save: () => place.remove(field),
        failure: `Fathom could not remove ${field.name}.`,
        onSaved: (changeSetId, before) => {
          done(removedWords(column), changeSetId, before);
        },
      });
      removed();
    };
    if (ask === undefined) go();
    else ask(removalQuestion(column), go, kept);
  };
}

export function ColumnModal<Data>({
  state,
  place,
  fields,
  order,
  lists,
  access,
  saving: { save, shown, undoable, done },
  withColumns,
  newColumnButton,
  ownDays,
}: {
  state: ReturnType<typeof useColumnDialog>;
  // The table's own dates a calculated column may use, such as People's Start and End.
  ownDays?: readonly OwnDay[];
  place: ColumnPlace<Data>;
  fields: Field[];
  // The table's order of its columns, by which the dialog names a column's left-most follower.
  order: readonly string[];
  lists: List[];
  // The role's access, which decides the classes a column may be moved to and the tables it may
  // link to.
  access: ClassAccess;
  saving: ColumnSaving<Data>;
  withColumns: WithColumns<Data>;
  // The button focus returns to once a new column is saved, or one is removed.
  newColumnButton: string;
}) {
  const [busy, setBusy] = useState(false);
  const { dialog, opened, close, finish, returnFocus } = state;
  // Leaving the dialog with anything changed asks first.
  const [changed, setChanged] = useState(false);
  const question = useDiscardQuestion();
  const removal = useRemovalQuestion();
  const asked =
    dialog?.kind === "new"
      ? newRecordQuestion("column")
      : changesQuestion("column");
  const leave = () => {
    question.ask(changed ? asked : undefined, () => {
      setChanged(false);
      close();
    });
  };
  // The dialog saved the column itself, so the page shows it at once, then reloads once no other
  // change is saving.
  const saved = (field: Field, changeSetId: string | null) => {
    close();
    shown(
      (data) =>
        withColumns(data, ({ fields: listed, order }) => ({
          fields: listed.some((other) => other.id === field.id)
            ? listed.map((other) => (other.id === field.id ? field : other))
            : [...listed, field],
          order: order.includes(field.id) ? order : [...order, field.id],
        })),
      changeSetId,
      (_saved, before) => {
        undoable(changeSetId, before, newColumnButton);
      },
    );
  };
  const moved = (
    field: Field,
    visibility: Field["visibility"],
    changeSetId: string | null,
  ) => {
    showMoved(
      { shown, undoable },
      { ...field, undoes: place.savesAtOnce },
      (data) =>
        withColumns(data, ({ fields: listed }) => ({
          fields: listed.map((other) =>
            other.id === field.id ? { ...other, visibility } : other,
          ),
        })),
      changeSetId,
    );
  };
  const moving = dialog?.kind === "move" ? dialog : undefined;
  const onEscape = useEscapeLeaves({
    leave,
    busy,
    opened:
      opened && moving === undefined && !question.asking && !removal.asking,
  });
  const removeColumn = columnRemover(
    place,
    { save, done },
    withColumns,
    place.savesAtOnce ? removal.ask : undefined,
  );
  const remove = (field: Field) => {
    removeColumn(field, {
      removed: () => {
        // The heading the dialog was opened from has gone with the column.
        finish(() => {
          focusSoon(newColumnButton);
        });
      },
    });
  };
  return (
    <>
      <MoveClassModal
        moving={
          moving && {
            name: moving.field.name,
            from: moving.from,
            move: (to) => place.moveClass(moving.field, to),
            moved: (to, changeSetId) => {
              moved(moving.field, to, changeSetId);
            },
          }
        }
        opened={opened && moving !== undefined}
        permissions={access.permissions}
        onClose={close}
        returnFocus={returnFocus}
      />
      <AppDialog
        opened={opened && moving === undefined}
        onClose={leave}
        returnFocus={returnFocus}
        closeOnEscape={false}
        onKeyDown={onEscape}
        busy={busy}
        title={dialog?.kind === "new" ? "New column" : "Edit column"}
      >
        {dialog && dialog.kind !== "move" && (
          <ColumnDialog
            place={place}
            {...(dialog.kind === "edit" ? { field: dialog.field } : {})}
            fields={fields}
            order={order}
            lists={lists}
            onSaved={saved}
            onDelete={
              dialog.kind === "edit" && dialog.field.id === place.kept
                ? undefined
                : remove
            }
            onCancel={leave}
            onBusy={setBusy}
            onChanged={setChanged}
            access={access}
            {...(ownDays === undefined ? {} : { ownDays })}
          />
        )}
      </AppDialog>
      {question.dialog}
      {removal.dialog}
    </>
  );
}
