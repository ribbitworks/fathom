// SPDX-License-Identifier: Apache-2.0

// Tests for deciding a plan record's draft from its table or details panel, and the columns added
// to every table of the plan.

import {
  approvableKinds,
  decidedKinds,
  type Field,
  type ProjectPlan,
  planTables,
  withPlanColumnsIn,
} from "@fathom/shared";
import { describe, expect, it, vi } from "vitest";
import type { Decision } from "./draft-decisions.ts";
import { type DraftSelection, noDrafts } from "./drafts.ts";
import { planRecordActions } from "./plan-record-actions.ts";
import type { RecordSaving } from "./saving.ts";
import { activity, plan, proposal } from "./test-projects-page.tsx";
import {
  draftToDecide,
  featureDraft,
  noPlanColumns,
  recordDraft,
} from "./test-support.tsx";

describe("approving an activity's draft", () => {
  it("names the activity, and takes along a column only drafted that it fills", () => {
    // Given an activity filling a column drafted to be added to Activities
    const effort: Field = {
      id: "f7",
      keyNumber: 7,
      name: "Fictional Effort",
      type: "number",
      listId: null,
      visibility: "general",
      multiple: false,
      required: false,
      table: "activities",
      draft: { ...draftToDecide, action: "created", changed: [], live: {} },
    };
    const drafted = activity({ draft: featureDraft({ changed: [effort.id] }) });
    const shown: ProjectPlan = {
      customers: [],
      projects: [],
      proposals: [],
      customerColumns: noPlanColumns,
      projectColumns: noPlanColumns,
      milestoneColumns: noPlanColumns,
      proposalColumns: noPlanColumns,
      features: [],
      featureColumns: noPlanColumns,
      activities: [drafted],
      activityColumns: { ...noPlanColumns, fields: [effort] },
      canEdit: true,
      canEditFeatures: true,
      canColourFeatures: false,
    };
    const decisions: Decision[] = [];
    const { decide } = planRecordActions({
      changes: { save: vi.fn(), undoable: vi.fn(), done: vi.fn() },
      askDiscard: vi.fn(),
      plan: shown,
      streams: [],
      approves: approvableKinds(["features:approve", "people:view"]),
      onDecision: (decision) => decisions.push(decision),
    });

    // When its draft is approved
    decide("approve", {
      ...noDrafts(),
      records: [{ type: "activity", id: drafted.id }],
    });

    // Then the decision names it, with the column
    expect(decisions).toMatchObject([
      {
        named: ["the activity Fictional Migration of a project"],
        included: ["adding the column Fictional Effort"],
      },
    ]);
  });
});

const draftedColumn = (table: Field["table"]): Field => ({
  id: "10000000-0000-4000-8000-0000000000d1",
  keyNumber: 4,
  name: "Fictional Effort",
  type: "number",
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
  table,
  draft: { ...recordDraft({ action: "created" }), live: {} },
});

const decided = (shown: ReturnType<typeof plan>, chosen: DraftSelection) => {
  const decisions: Decision[] = [];
  planRecordActions({
    changes: {} as RecordSaving<ReturnType<typeof plan>>,
    askDiscard: vi.fn(),
    plan: shown,
    streams: [],
    approves: decidedKinds,
    onDecision: (decision) => {
      decisions.push(decision);
    },
  }).decide("approve", chosen);
  return decisions[0];
};

describe("approving drafts from the plan's pages", () => {
  it.each(planTables)("names a drafted column on %s", (table) => {
    // Given a column only drafted to be added to the table
    const column = draftedColumn(table);
    const shown = withPlanColumnsIn(plan(), table, {
      ...noPlanColumns,
      fields: [column],
    });

    // When its draft is approved
    const decision = decided(shown, { ...noDrafts(), columns: [column.id] });

    // Then the decision names it
    expect(decision?.named).toEqual(["adding the column Fictional Effort"]);
  });

  it("takes along the drafted column a proposal's draft gives a value", () => {
    // Given a proposal whose draft gives a value in a column only drafted to be added
    const column = draftedColumn("proposals");
    const shown = plan({
      proposalColumns: { ...noPlanColumns, fields: [column] },
      proposals: [proposal({ draft: featureDraft({ changed: [column.id] }) })],
    });

    // When its draft is approved
    const decision = decided(shown, {
      ...noDrafts(),
      records: [{ type: "proposal", id: proposal().id }],
    });

    // Then the column is approved with it
    expect(decision?.included).toEqual(["adding the column Fictional Effort"]);
  });
});
