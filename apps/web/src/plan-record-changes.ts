// SPDX-License-Identifier: Apache-2.0

// The plan as the Projects, Features and Activities pages show it while a change to its records is
// saved.

import {
  type ColumnValueMap,
  type PlanColumns,
  noColumnValues,
  type ProjectPlan,
} from "@fathom/shared";
import { withCellChange } from "./added-columns.ts";
import type { CellChange, CellSource } from "./cell-kinds.tsx";
import { pendingDraft, unsavedKeyNumber } from "./drafts.ts";
import { livePlanRecords, type PlanChange } from "./plan-table.tsx";
import {
  holdsValues,
  namersIn,
  type PlanRecord,
  type PlanRecordKind,
  withNamers,
} from "./projects.ts";
import { operationsOf } from "./plan-record-operations.ts";

// The plan with the columns of one of its tables of planned work changed.
const withPlannedColumns =
  (key: "featureColumns" | "activityColumns") =>
  (
    plan: ProjectPlan,
    change: (columns: PlanColumns) => Partial<PlanColumns>,
  ): ProjectPlan => ({
    ...plan,
    // The key is always one of the two fixed ones.
    // eslint-disable-next-line security/detect-object-injection
    [key]: { ...plan[key], ...change(plan[key]) },
  });

export const withFeatureColumns = withPlannedColumns("featureColumns");
export const withActivityColumns = withPlannedColumns("activityColumns");

// A draft waiting for the server to save it, holding no live values; one of a record holding added
// columns' values holds none of those either.
const pending = (action: "created" | "deleted") => ({
  ...pendingDraft(action, {}),
  uses: [],
});

const pendingWithValues = (action: "created" | "deleted") => ({
  ...pendingDraft(action, { values: {}, ...noColumnValues() }),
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
  const blank = operationsOf(kind).blank;
  const shown = { id, keyNumber: unsavedKeyNumber };
  return "values" in blank
    ? {
        ...withValuesChanged(blank, request),
        ...shown,
        draft: pendingWithValues("created"),
      }
    : { ...blank, ...request, ...shown, draft: pending("created") };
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
const withChange = (record: PlanRecord, change: PlanChange): PlanRecord => ({
  ...record,
  ...change,
  ...(holdsValues(record) ? withCellChange(record, change) : {}),
});

// The plan with a change to a record applied, as the table shows it before it is saved: the
// projects and proposals that name a feature hold it, rather than the feature.
export function withRecordChange(
  plan: ProjectPlan,
  type: PlanRecordKind,
  id: string,
  change: PlanChange,
): ProjectPlan {
  const { namers, own } = namersIn(change);
  return withNamers(
    withRecord(plan, type, id, (shown) => withChange(shown, own)),
    id,
    namers,
  );
}

export const removing = (record: PlanRecord): PlanRecord =>
  holdsValues(record)
    ? { ...record, draft: pendingWithValues("deleted") }
    : { ...record, draft: pending("deleted") };

export const discarded = (record: PlanRecord): PlanRecord | undefined =>
  record.draft?.action === "created"
    ? undefined
    : livePlanRecords([record]).at(0);
