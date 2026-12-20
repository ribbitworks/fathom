// SPDX-License-Identifier: Apache-2.0

// Drafting activities added and changed. Part of the data access layer; the caller checks
// the actor may change activities.

import type { Database } from "@fathom/db";
import { activityOwnerProblem, type ActivityRequest } from "@fathom/shared";
import type { Actor } from "../access.ts";
import { BadRequestError } from "../errors.ts";
import type { Saved, Transaction } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";
import {
  planningReads,
  type ColumnReads,
  planningRecord,
  readsChanging,
} from "./planning-records.ts";
import { addingPlan, changingPlan } from "./projects.ts";
import type { PlanRecords } from "./project-reads.ts";
import { changeableRecord, saveRecordDraft } from "./record-drafting.ts";
import { refuseFeatureFieldChanges } from "./feature-field-editors.ts";

// An activity as a request makes it, belonging to the release or project its reads were checked to
// name; moving it to another clears the one it had.
async function activityRecord(
  reads: ColumnReads,
  request: ActivityRequest,
  current?: Recorded,
): Promise<Recorded> {
  await reads.team(request.featureTeamId);
  return {
    ...(await planningRecord(reads, request, current)),
    startMonth: request.startMonth,
    releaseId: request.releaseId,
    projectId: request.projectId,
  };
}

// Refuses an activity that doesn't belong to exactly one release or one project.
function refuseOwner(request: ActivityRequest): void {
  const problem = activityOwnerProblem(request);
  if (problem !== undefined) throw new BadRequestError(problem);
}

// Adds activities, all in one change set or none.
export const addActivities = (
  database: Database,
  maker: Actor,
  requests: readonly ActivityRequest[],
) =>
  addingPlan(
    database,
    maker,
    "activity",
    requests,
    async (transaction, adder, asked) => {
      const reads = await planningReads(
        transaction,
        adder,
        "activities",
        asked,
      );
      return async (request) => {
        refuseOwner(request);
        const record = await activityRecord(reads, request);
        refuseFeatureFieldChanges(adder, undefined, record, "activity");
        return record;
      };
    },
  );

export async function changeActivity(
  database: Database,
  maker: Actor,
  id: string,
  request: ActivityRequest,
): Promise<Saved<PlanRecords>> {
  return changingPlan(database, maker, async (transaction, state) => {
    const activity = changeableRecord(state, "activity", id);
    refuseOwner(request);
    const record = await activityRecord(
      readsChanging(
        await planningReads(transaction, maker, "activities", [request]),
        state,
        "activity",
        id,
      ),
      request,
      activity,
    );
    refuseFeatureFieldChanges(maker, activity, record, "activity");
    return saveRecordDraft(transaction, maker, state, "activity", id, record);
  });
}
