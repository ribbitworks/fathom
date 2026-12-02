// SPDX-License-Identifier: Apache-2.0

// Approving and rejecting allocation drafts on Capacity's Allocations, for a role that approves
// them: a row's from its menu and the Draft menu, as on every table, and one allocation's from its
// details.

import type {
  Allocation,
  AllocationMonths,
  Asking,
  DecidedKind,
} from "@fathom/shared";
import { useMemo } from "react";
import type { AllocationRow } from "./allocation-rows.ts";
import { useDecisionDialog } from "./decision-dialog.tsx";
import { decisionFor } from "./draft-decisions.ts";
import { decidable, type DraftSelection, noDrafts } from "./drafts.ts";
import type { PanelMenus } from "./panel-menu.tsx";
import { recordNode } from "./record-drafts.ts";
import { DecideItems, draftItemLabel } from "./row-menus.tsx";
import { readOnlyMonthActions } from "./team-months.tsx";

// One of someone's allocations, by its work's name as the Draft view shows it, with the months it
// holds as drafted.
export interface HeldAllocation {
  workId: string;
  name: string;
  months: AllocationMonths;
  allocation: Allocation;
}

const selectionOf = (
  allocations: readonly Pick<Allocation, "id">[],
): DraftSelection => ({
  ...noDrafts(),
  records: allocations.map(({ id }) => ({ type: "allocation" as const, id })),
});

const allocationsIn = (held: readonly HeldAllocation[]) =>
  held.map(({ allocation }) => allocation);

const nameOf = (held: readonly HeldAllocation[]) =>
  held.length === 1 ? held[0]?.name : undefined;

// The work a row shows a line of in any month, as drafted or live, so work a draft takes off counts
// too: under Allocated to, its own alone, and under a manager or feature team, only what that
// group's months hold.
const worksShown = (row: AllocationRow) =>
  new Set(
    [row, row.live].flatMap((side) =>
      side === undefined
        ? []
        : [...side.allocated.values()].flatMap((lines) =>
            lines.map(({ workId }) => workId),
          ),
    ),
  );

export function useAllocationDeciding<Table extends object>({
  table,
  records,
  allocatedBy,
  approves,
}: {
  table: Table | undefined;
  records: readonly AllocationRow[];
  // Each person's and planned hire's allocations, by whom they are for.
  allocatedBy: ReadonlyMap<string, readonly HeldAllocation[]> | undefined;
  approves: readonly DecidedKind[];
}) {
  const decision = useDecisionDialog();
  // Each allocation as a draft names it, such as "Casey Fictional on Checkout".
  const nodes = useMemo(() => {
    const names = new Map(
      records.map((row) => [row.personId, row.madeName ?? row.name]),
    );
    return [...(allocatedBy ?? [])].flatMap(([holder, held]) =>
      held.map(({ allocation, name }) => {
        const who = names.get(holder);
        return recordNode(
          "allocation",
          {
            ...allocation,
            // An allocation's draft changes its months alone, and uses no other draft, since work
            // only drafted to be added can't be allocated.
            draft: allocation.draft && {
              ...allocation.draft,
              changed: ["months"],
              uses: [],
              live: {},
            },
          },
          who === undefined ? name : `${who} on ${name}`,
        );
      }),
    );
  }, [allocatedBy, records]);
  const decide = (asking: Asking, chosen: DraftSelection, all?: boolean) => {
    decision.open(
      decisionFor(
        asking,
        chosen,
        approves,
        [],
        { fields: [], records: nodes },
        all,
      ),
    );
  };
  // A row's allocations whose drafts can be decided now. Named for every reader, so the shared
  // menus offer deciding them only to a role that approves allocations.
  const decidedBy = (row: AllocationRow) => {
    const shown = worksShown(row);
    return (allocatedBy?.get(row.personId) ?? []).filter(
      ({ workId, allocation }) => shown.has(workId) && decidable(allocation),
    );
  };
  const decidingTable = useMemo(
    () =>
      table && {
        ...table,
        // Each draft once, though several of someone's rows show it.
        drafts: (ids: string[]) =>
          selectionOf([
            ...new Map(
              records
                .filter(({ id }) => ids.includes(id))
                .flatMap((row) => allocationsIn(decidedBy(row)))
                .map((allocation) => [allocation.id, allocation]),
            ).values(),
          ]),
        decidable: (row: AllocationRow) => decidedBy(row).length > 0,
        // Approve sends only the drafts another approver needn't approve; each item names the work
        // where the row decides one allocation's draft.
        menuDecides: (row: AllocationRow) => {
          const decided = decidedBy(row);
          return {
            approved: selectionOf(
              allocationsIn(decided).filter(
                ({ draft }) => draft?.needsOtherApprover !== true,
              ),
            ),
            approvedOf: nameOf(decided),
            rejectedOf: nameOf(decided),
          };
        },
      },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, records, allocatedBy],
  );
  const actions = useMemo(
    () => ({ ...readOnlyMonthActions, decide }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodes, approves],
  );
  // The details' ⋯ for an allocation whose draft the reader's role may decide now, the only panel
  // whose menus these are.
  const detailsMenu = (shown: Allocation): PanelMenus | undefined =>
    approves.includes("allocation") && decidable(shown)
      ? () => (
          <DecideItems
            approve={draftItemLabel("Approve", undefined)}
            reject={draftItemLabel("Reject", undefined)}
            othersApprove={shown.draft?.needsOtherApprover === true}
            onDecide={(asking) => {
              decide(asking, selectionOf([shown]));
            }}
          />
        )
      : undefined;
  return { table: decidingTable, actions, detailsMenu, modal: decision.modal };
}
