// SPDX-License-Identifier: Apache-2.0

// The fields of a feature or an activity that only the editors of another kind may change.

import type { DraftKind } from "@fathom/shared";
import type { Actor } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import { type Recorded, same } from "./draft-records.ts";
import { editsDraft } from "./draft-editors.ts";

export const customersNeedPlan =
  "This role can't change which customers a feature is for.";

export const featureTeamNeedsTeamEditors =
  "This role can't change a feature's feature team.";

export const activityTeamNeedsTeamEditors =
  "This role can't change an activity's feature team.";

export const colourNeedsTeamEditors =
  "This role can't choose a feature's colour.";

type Guarded = "feature" | "activity";

type GuardedField = "customerIds" | "featureTeamId" | "colour";

// Whether a field differs between two versions of a record; a draft removing the record, with no
// version, changes none.
const changesField =
  (field: GuardedField, empty: unknown) =>
  (before: Recorded | undefined, after: Recorded | undefined): boolean =>
    after !== undefined &&
    // Only the fixed field names below are read.
    // eslint-disable-next-line security/detect-object-injection
    !same(before?.[field] ?? empty, after[field] ?? empty);

export const changesCustomers = changesField("customerIds", []);

// Which customers a feature is for is the plan's call, as the projects and proposals that name it
// are, and which team builds a feature or an activity, and the colour a feature is given on adding
// it, are feature teams'. An activity's colour is its editors' own. Adding, changing, discarding and
// resubmitting are all checked, since each can change a field.
const guardedFields: readonly {
  changes: (
    before: Recorded | undefined,
    after: Recorded | undefined,
  ) => boolean;
  editedWith: DraftKind;
  refusals: Readonly<Partial<Record<Guarded, string>>>;
}[] = [
  {
    changes: changesCustomers,
    editedWith: "project",
    refusals: { feature: customersNeedPlan },
  },
  {
    changes: changesField("featureTeamId", null),
    editedWith: "feature-team",
    refusals: {
      feature: featureTeamNeedsTeamEditors,
      activity: activityTeamNeedsTeamEditors,
    },
  },
  {
    changes: changesField("colour", null),
    editedWith: "feature-team",
    refusals: { feature: colourNeedsTeamEditors },
  },
];

export function refuseFeatureFieldChanges(
  actor: Actor,
  before: Recorded | undefined,
  after: Recorded | undefined,
  type: Guarded,
): void {
  for (const { changes, editedWith, refusals } of guardedFields) {
    // The type is one of the two above.
    // eslint-disable-next-line security/detect-object-injection
    const refusal = refusals[type];
    if (
      refusal !== undefined &&
      changes(before, after) &&
      !editsDraft(actor, editedWith)
    ) {
      throw new ForbiddenError(refusal);
    }
  }
}
