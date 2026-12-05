// SPDX-License-Identifier: Apache-2.0

// The side panel that shows a private page's row beside its table.

import type { CellChange } from "./cell-kinds.tsx";
import { ColumnDetails, type LinkedPageOf } from "./column-details.tsx";
import type { NoteOpening } from "./note-editing.tsx";
import type { PrivateRecord, PrivateTable } from "./private-table.ts";
import { RecordPanel } from "./record-details.tsx";
import { RecordKey } from "./record-key.tsx";
import type { Column } from "./record-table.ts";
import type { SidePanel } from "./side-panel.tsx";
import type { View } from "./table-view.ts";
import type { Saving } from "./saving.ts";

const panelId = "private-row-panel";
export const privateRowTitleId = `${panelId}-title`;

export function privateRowPanel({
  row,
  table,
  columns,
  units,
  narrow,
  linkedPageOf,
  onChange,
  onClose,
  notes,
}: {
  row: PrivateRecord;
  table: PrivateTable;
  columns: readonly Column<PrivateRecord, CellChange>[];
  units: Pick<View, "units" | "places">;
  narrow: boolean;
  linkedPageOf: LinkedPageOf;
  onChange: (change: CellChange, saving?: Saving) => void;
  onClose: () => void;
  notes: NoteOpening;
}): SidePanel {
  const name = table.nameOf(row);
  const key = table.keyOf?.(row);
  return {
    key: "record",
    id: panelId,
    name: "details",
    node: (
      <RecordPanel
        id={panelId}
        titleId={privateRowTitleId}
        recordId={row.id}
        title={name}
        subtitle={key && <RecordKey record={key} />}
        narrow={narrow}
        onClose={onClose}
      >
        <ColumnDetails
          // Each row's details start in the units the table shows.
          key={row.id}
          columns={columns}
          units={units}
          record={{ ...row, name }}
          ownDraft={undefined}
          canEdit
          linkedPageOf={linkedPageOf}
          onChange={onChange}
          files={{ kind: "row", savesAtOnce: true }}
          sections={[
            {
              title: "Details",
              keys: columns.map(({ key: column }) => column),
            },
          ]}
          notes={notes}
        />
      </RecordPanel>
    ),
  };
}
