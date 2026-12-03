// SPDX-License-Identifier: Apache-2.0

// A release's or schedule's values in the columns added to its table, in its details.

import { type PlanColumns, type Show } from "@fathom/shared";
import { addedColumnsOf } from "./added-columns.ts";
import type { CellChange } from "./cell-kinds.tsx";
import { shownSchema } from "./live-records.ts";
import type { NoteOpening } from "./note-editing.tsx";
import { PlanRecordDetails } from "./plan-record-details.tsx";
import type { GridRecord } from "./record-table.ts";
import type { View } from "./table-view.ts";

// The columns as the Draft view shows them.
export const addedAsShown = (added: PlanColumns, show: Show): PlanColumns => ({
  ...added,
  ...shownSchema(show, added.fields, added.lists),
});

export function AddedValues({
  added,
  view,
  ...details
}: {
  added: PlanColumns;
  view: Pick<View, "show" | "units" | "places">;
  record: GridRecord & { name: string };
  // The record's draft, whatever the Draft view.
  ownDraft: GridRecord["draft"];
  canEdit: boolean;
  onChange: (change: CellChange) => void;
  notes: NoteOpening;
}) {
  const columns = addedColumnsOf<never, CellChange>(
    addedAsShown(added, view.show),
  );
  return (
    columns.length > 0 && (
      <PlanRecordDetails
        {...details}
        columns={columns}
        units={view}
        sections={[]}
      />
    )
  );
}
