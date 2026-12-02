// SPDX-License-Identifier: Apache-2.0

// Tests for deciding a plan record's draft from its table or details panel.

import { approvableKinds, type Field, type ProjectPlan } from "@fathom/shared";
import { describe, expect, it, vi } from "vitest";
import type { Decision } from "./draft-decisions.ts";
import { noDrafts } from "./drafts.ts";
import { planRecordActions } from "./plan-record-actions.ts";
import { activity } from "./test-projects-page.tsx";
import { draftToDecide, featureDraft, noPlanColumns } from "./test-support.tsx";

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
    const plan: ProjectPlan = {
      customers: [],
      projects: [],
      proposals: [],
      proposalColumns: noPlanColumns,
      features: [],
      featureColumns: noPlanColumns,
      activities: [drafted],
      activityColumns: { ...noPlanColumns, fields: [effort] },
      canEdit: true,
      canEditFeatures: true,
    };
    const decisions: Decision[] = [];
    const { decide } = planRecordActions({
      changes: { save: vi.fn(), undoable: vi.fn(), done: vi.fn() },
      plan,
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
        included: ["the column Fictional Effort"],
      },
    ]);
  });
});
