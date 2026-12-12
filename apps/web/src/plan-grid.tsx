// SPDX-License-Identifier: Apache-2.0

// One of the plan's tables on its page, with the columns added to it and the dialog that sets them
// up.

import { useAskDiscard } from "./discard-draft.tsx";
import type { ClassAccess, List, PlanTable, ProjectPlan } from "@fathom/shared";
import {
  columnDraftActions,
  ColumnModal,
  columnRemover,
  type useColumnDialog,
} from "./column-editing.tsx";
import { tablePlace } from "./column-places.ts";
import { MadeGrid, type MadeGridProps } from "./made-grid.tsx";
import { newColumnId } from "./plan-page-heading.tsx";
import type { PlanColumnTable } from "./plan-page-settings.ts";
import type { PlanChange } from "./plan-table.tsx";
import type { ValuedRecords } from "./projects.ts";
import type { useSaving } from "./saving.ts";
import { TableTips } from "./table-tips.tsx";

export function PlanGrid<
  Table extends PlanTable,
  Request,
  Handlers extends object,
>({
  columnsOf,
  plan,
  changes,
  columnDialog,
  listsToOffer,
  access,
  actions,
  ...props
}: Omit<
  MadeGridProps<ValuedRecords[Table], PlanChange, Request, Handlers>,
  "fields" | "order" | "lists"
> & {
  columnsOf: PlanColumnTable<Table>;
  plan: ProjectPlan;
  changes: ReturnType<typeof useSaving<ProjectPlan>>;
  columnDialog: ReturnType<typeof useColumnDialog>;
  // Every list a new column could draw on, once read; the plan holds only those columns already do.
  listsToOffer: List[] | undefined;
  access: ClassAccess;
}) {
  const askDiscard = useAskDiscard();
  const { table, withColumns } = columnsOf;
  const { fields, order, lists } = columnsOf.columns(plan);
  return (
    <>
      <TableTips>
        <MadeGrid
          {...props}
          actions={{
            ...actions,
            ...columnDraftActions(table, changes, askDiscard, withColumns),
            editColumn: (field) => {
              columnDialog.open({ kind: "edit", field });
            },
            removeColumn: columnRemover(
              tablePlace(table),
              changes,
              withColumns,
            ),
          }}
          fields={fields}
          order={order}
          lists={lists}
        />
      </TableTips>
      <ColumnModal<ProjectPlan>
        state={columnDialog}
        place={tablePlace(table)}
        fields={fields}
        order={order}
        lists={listsToOffer ?? lists}
        saving={changes}
        access={access}
        withColumns={withColumns}
        newColumnButton={newColumnId}
      />
    </>
  );
}
