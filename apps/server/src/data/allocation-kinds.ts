// SPDX-License-Identifier: Apache-2.0

// Allocations as a kind of the plan's records, checked by the rules records.ts applies to every
// kind.

import { allocations } from "@fathom/db";
import {
  allocatedRefusal,
  allocationMonthsSchema,
  capitalized,
  changedMonthsInWords,
  type ClassAccess,
  monthInWords,
} from "@fathom/shared";
import type { Recorded } from "./draft-records.ts";
import {
  type RecordKind,
  type RecordsState as State,
  shownIds,
  shownVersion,
  subjectFor,
  type Touched,
  versionOf,
} from "./record-state.ts";
import { activityKind } from "./activity-kinds.ts";
import { featureKind } from "./release-kinds.ts";

export const allocationFields = [
  "personId",
  "plannedHireId",
  "featureId",
  "activityId",
  "months",
] as const;

// The kind of the feature or activity an allocation, or a change to one, is to, with its identifier.
export const workOf = (allocation: {
  featureId?: unknown;
  activityId?: unknown;
}): { kind: RecordKind; id: string } =>
  typeof allocation.featureId === "string"
    ? { kind: featureKind, id: allocation.featureId }
    : { kind: activityKind, id: String(allocation.activityId) };

// The allocations to a feature or an activity, as their drafts make them, those drafted to be
// removed left out.
const allocationsTo = (state: State, work: ReturnType<typeof workOf>) =>
  shownIds(state, "allocation").filter((id) => {
    // Every allocation listed is shown, live or as its draft makes it.
    const { kind, id: workId } = workOf(
      shownVersion(state, "allocation", id) as Recorded,
    );
    return kind === work.kind && workId === work.id;
  });

// Named by its feature or activity, as the Drafts page and refusals name records, and, in the
// change history, by who it puts on which, such as "Alex Kim on Offline Sync", seen there only by
// roles that get Allocations.
// The months an allocation's change gives another percentage, with no side before where it has none.
const changedMonths = (before: unknown, after: unknown) =>
  changedMonthsInWords(
    allocationMonthsSchema.nullish().parse(before),
    allocationMonthsSchema.parse(after),
    { month: monthInWords },
  );

export const allocationKind: RecordKind = {
  type: "allocation",
  table: allocations,
  fields: allocationFields,
  links: { featureId: "feature", activityId: "activity" },
  readWith: ["allocations:view"],
  view: "allocations",
  unseenSubject: "an allocation",
  historyName: {
    fields: ["personId", "plannedHireId", "featureId", "activityId"],
    name: ({ personId, plannedHireId, featureId, activityId }) => {
      const assignee = personId ?? plannedHireId;
      const work = featureId ?? activityId;
      return assignee === undefined || work === undefined
        ? undefined
        : `${assignee} on ${work}`;
    },
  },
  // A change to an allocation's months, a line for each month it gives another percentage.
  changeInLines: (field, oldValue, newValue) =>
    field === "months"
      ? changedMonths(oldValue, newValue).map(({ month, before, after }) => ({
          column: month,
          oldValue: before,
          newValue: after,
        }))
      : undefined,
  // One side of a change to its months, where it is set beside another change, each month it
  // changes as the percentage in force from it, such as 75% from Jan 2027.
  valueInWords: (field, value, _name, other) =>
    field === "months"
      ? changedMonths(other, value).map(
          ({ month, after }) => `${after} from ${month}`,
        )
      : undefined,
  subject: (state, id, access) => {
    // A record named is always shown, live or as its draft makes it.
    const work = workOf(shownVersion(state, "allocation", id) as Recorded);
    return `an allocation to ${subjectFor(work.kind, state, work.id, access)}`;
  },
};

// A feature or activity removed while it still has allocations. The count is left out, since it can
// include people the editor does not see. The work is named only to a role that reads its kind.
export function allocationProblem(
  state: State,
  touched: readonly Touched[],
  access: ClassAccess,
): string | undefined {
  const kinds = [featureKind, activityKind];
  for (const { type, id } of touched) {
    const kind = kinds.find((one) => one.type === type);
    if (
      kind !== undefined &&
      versionOf(state, type, id) === undefined &&
      allocationsTo(state, { kind, id }).length > 0
    ) {
      return allocatedRefusal(
        capitalized(subjectFor(kind, state, id, access)),
        type,
      );
    }
  }
  return undefined;
}
