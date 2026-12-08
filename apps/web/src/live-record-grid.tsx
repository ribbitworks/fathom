// SPDX-License-Identifier: Apache-2.0

// The shared table of records changed only in their dialogs, never in the table, with no drafts, as
// Accounts' and Roles' are, with one record's details beside it, where the table shows them.

import { focusWhereOpened } from "./details-focus.ts";
import { RecordGrid } from "./record-grid.tsx";
import {
  type GridRecord,
  noRecordActions,
  type RecordTable,
} from "./record-table.ts";
import type { SidePanel } from "./side-panel.tsx";
import type { SavedViews } from "./views-menu.tsx";
import type { TableTimeline } from "./table-timeline.ts";
import { TableTips } from "./table-tips.tsx";
import type { View } from "./table-view.ts";

// A record's details beside the table: the record shown, by its identifier, how another or none is
// shown, and its details, given what closes them.
interface ShownDetails<Rec extends GridRecord> {
  open: string | undefined;
  onOpen: (id: string | undefined) => void;
  details: (record: Rec, onClose: () => void) => SidePanel;
}

export function LiveRecordGrid<Rec extends GridRecord>({
  records,
  table,
  order,
  view,
  onView,
  saved,
  shown,
  timeline,
}: {
  records: Rec[];
  table: RecordTable<Rec, never, undefined>;
  order: string[];
  view: View;
  onView: (view: View, replace?: boolean) => void;
  saved: SavedViews | undefined;
  // The record whose details are shown beside the table, where the table shows them.
  shown?: ShownDetails<Rec> | undefined;
  timeline?: TableTimeline | undefined;
}) {
  // The details shown beside the table, and how they close.
  const beside = (details: ShownDetails<Rec>) => {
    const close = (id: string) => {
      focusWhereOpened(id, table.nameColumn);
      details.onOpen(undefined);
    };
    const record = records.find(({ id }) => id === details.open);
    return {
      close,
      panels:
        record === undefined
          ? []
          : [
              details.details(record, () => {
                close(record.id);
              }),
            ],
    };
  };
  const { close, panels } =
    shown === undefined ? { close: undefined, panels: [] } : beside(shown);
  return (
    <TableTips>
      <RecordGrid
        records={records}
        table={table}
        fields={[]}
        order={order}
        lists={[]}
        canEdit={false}
        canAdd={false}
        rowActions={false}
        canEditColumns={false}
        actions={noRecordActions<Rec, never, undefined>()}
        view={view}
        onView={onView}
        saved={saved}
        panels={panels}
        selected={shown?.open}
        closeSelected={close}
        withDrafts={false}
        timeline={timeline}
      />
    </TableTips>
  );
}
