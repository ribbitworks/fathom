// SPDX-License-Identifier: Apache-2.0

// The plan as the Projects, Features and Activities pages show it while a change to its records or
// the columns added to its tables is saved.

import {
  type Activity,
  changedTogether,
  type ColumnValueMap,
  type PlanColumns,
  planColumnsIn,
  type PlanTable,
  ownersAfter,
  type ProjectPlan,
  withPlanColumnsIn,
} from "@fathom/shared";
import { withPendingChange } from "./pending-changes.ts";
import { noValues, withCellChange } from "./added-columns.ts";
import type { CellChange, CellSource } from "./cell-kinds.tsx";
import { pendingDraft, unsavedKeyNumber } from "./drafts.ts";
import { discardedRecord } from "./live-records.ts";
import { livePlanRecords, type PlanChange } from "./plan-table.tsx";
import {
  namersIn,
  type PlanRecord,
  type PlanRecordKind,
  withNamers,
} from "./projects.ts";
import { operationsOf } from "./plan-record-operations.ts";

// The plan with the columns added to one of its tables changed.
export const withPlanColumns =
  (table: PlanTable) =>
  (
    plan: ProjectPlan,
    change: (columns: PlanColumns) => Partial<PlanColumns>,
  ): ProjectPlan => {
    const columns = planColumnsIn(plan, table);
    return withPlanColumnsIn(plan, table, { ...columns, ...change(columns) });
  };

// A draft waiting for the server to save it, holding no live values.
const pending = (action: "created" | "deleted") => ({
  ...pendingDraft(action, noValues()),
  uses: [],
});

// A record holding added columns' values with a change applied: the change's maps of values are
// replaced by those it makes of the record's.
const withValuesChanged = <
  Valued extends Pick<CellSource, "values" | ColumnValueMap>,
>(
  record: Valued,
  change: CellChange,
): Valued => ({ ...record, ...change, ...withCellChange(record, change) });

// A record being added, as the table shows it before it is saved: a draft adding it.
export function adding(
  kind: PlanRecordKind,
  id: string,
  request: CellChange,
): PlanRecord {
  return {
    ...withValuesChanged(operationsOf(kind).blank, request),
    id,
    keyNumber: unsavedKeyNumber,
    draft: pending("created"),
  };
}

// The plan with a record of a kind changed, or taken out when the change gives none.
export function withRecord(
  plan: ProjectPlan,
  kind: PlanRecordKind,
  id: string,
  change: (record: PlanRecord) => PlanRecord | undefined,
): ProjectPlan {
  const { all, withAll } = operationsOf(kind);
  return withAll(
    plan,
    all(plan).flatMap((record) => {
      if (record.id !== id) return [record];
      const next = change(record);
      return next === undefined ? [] : [next];
    }),
  );
}

export function withAdded(
  plan: ProjectPlan,
  kind: PlanRecordKind,
  added: readonly PlanRecord[],
): ProjectPlan {
  const { all, withAll } = operationsOf(kind);
  return withAll(plan, [...all(plan), ...added]);
}

// A record with a change applied, as the table shows it before it is saved.
const withChange = (
  record: PlanRecord,
  change: PlanChange,
  type: PlanRecordKind,
): PlanRecord =>
  withPendingChange(
    record,
    { ...record, ...change, ...withCellChange(record, change) },
    change,
    type in changedTogether
      ? changedTogether[type as keyof typeof changedTogether]
      : [],
  );

// The plan with a change to a record applied, as the table shows it before it is saved: the
// projects and proposals that name a feature hold it, rather than the feature.
export function withRecordChange(
  plan: ProjectPlan,
  type: PlanRecordKind,
  id: string,
  change: PlanChange,
): ProjectPlan {
  const { namers, own } = namersIn(change);
  // Moving an activity clears what it leaves, as the server does.
  const moved = (record: PlanRecord): PlanChange => {
    if (type !== "activity" || !("releaseId" in own || "projectId" in own)) {
      return own;
    }
    const { releaseId, projectId } = record as Activity;
    return {
      ...own,
      ...ownersAfter({ releaseId, projectId }, own as Partial<Activity>),
    };
  };
  return withNamers(
    withRecord(plan, type, id, (shown) =>
      withChange(shown, moved(shown), type),
    ),
    id,
    namers,
  );
}

export const removing = (record: PlanRecord): PlanRecord => ({
  ...record,
  draft: pending("deleted"),
});

export const discarded = (record: PlanRecord): PlanRecord | undefined =>
  discardedRecord(record, livePlanRecords);
