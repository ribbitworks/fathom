// SPDX-License-Identifier: Apache-2.0

// The data access layer's interface to the columns added to one table of the plan, such as
// Features, each change a draft by those who may set up the table's columns.

import type { Database } from "@fathom/db";
import type { Field, FieldRequest, RecordTable } from "@fathom/shared";
import type { Actor } from "../access.ts";
import type { ChangeSetId, Saved } from "./changes.ts";
import * as columnDrafts from "./column-drafts.ts";
import { columnEditor } from "./column-state.ts";
import { discardAtOnce } from "./discard-at-once.ts";
import { discardWithTakingBack } from "./private-discards.ts";

export interface ColumnAccess {
  create(actor: Actor, request: FieldRequest): Promise<Saved<Field>>;
  update(
    actor: Actor,
    id: string,
    request: FieldRequest,
  ): Promise<Saved<Field>>;
  remove(actor: Actor, id: string): Promise<ChangeSetId>;
  discardDraft(actor: Actor, id: string): Promise<ChangeSetId>;
  resubmitDraft(actor: Actor, id: string): Promise<ChangeSetId>;
}

// People columns are discarded through the people access too, so both tables share this.
export const discardColumn = async (
  database: Database,
  editor: Actor,
  target: columnDrafts.ColumnDraftTarget,
): Promise<ChangeSetId> =>
  discardWithTakingBack(
    database,
    editor,
    { kind: "field", id: target.id },
    () =>
      discardAtOnce(database, editor, (transactor) =>
        columnDrafts.discardColumnDraft(transactor, editor, target),
      ),
  );

export function createColumnAccess(
  database: Database,
  table: RecordTable,
): ColumnAccess {
  const editor = (actor: Actor) => columnEditor(actor, table);
  return {
    create: async (actor, request) =>
      columnDrafts.createField(database, editor(actor), request, table),
    update: async (actor, id, request) =>
      columnDrafts.updateField(database, editor(actor), id, request, table),
    remove: async (actor, id) =>
      columnDrafts.deleteField(database, editor(actor), id, table),
    discardDraft: async (actor, id) =>
      discardColumn(database, editor(actor), { id, table }),
    resubmitDraft: async (actor, id) =>
      columnDrafts.resubmitColumnDraft(database, editor(actor), { id, table }),
  };
}
