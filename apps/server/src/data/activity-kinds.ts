// SPDX-License-Identifier: Apache-2.0

// Activities as a kind of the plan's records, each of one project or one release, drafted and read
// with Features' permissions. Part of the data access layer.

import { activities } from "@fathom/db";
import {
  type AllocatedActivity,
  activityOwnerSubject,
  changedTogether,
  projectSubjects,
} from "@fathom/shared";
import {
  planningAdded,
  planningRefers,
  releaseCalled,
} from "./release-kinds.ts";
import type { Recorded } from "./draft-records.ts";
import {
  liveOnly,
  type RecordKind,
  type RecordsState,
  shownVersion,
  withDraftsWhere,
} from "./record-state.ts";

const ownerId = (id: unknown) => (typeof id === "string" ? id : null);

// What an activity belongs to: its release, with its schedule, since releases are seen with
// Features; its project by name only to a reader of the plan, else as a decision names it.
export const activityOwnerCalled = (
  state: RecordsState,
  activity: Recorded,
  readsPlan: boolean,
) => {
  const projectId = ownerId(activity.projectId);
  return projectId !== null && readsPlan
    ? String(shownVersion(state, "project", projectId)?.name)
    : activityOwnerSubject(
        { projectId, releaseId: ownerId(activity.releaseId) },
        (releaseId) => releaseCalled(state, releaseId),
      );
};

// What an activity belongs to, by its identifier, as its drafts make it, and where that differs, as it
// is live and with rejected drafts taken back.
export function activityOwnersCalled(state: RecordsState, readsPlan: boolean) {
  const live = liveOnly(state);
  const applied = withDraftsWhere(state, (draft) => draft.state !== "rejected");
  return (id: string): Pick<AllocatedActivity, "owner" | "owners"> => {
    const ownerIn = (seen: RecordsState) => {
      const activity = shownVersion(seen, "activity", id) as Recorded;
      const { projectId, releaseId } = activity;
      // Its project or release may be only drafted to be added, by a draft since rejected.
      const held =
        typeof projectId === "string"
          ? shownVersion(seen, "project", projectId)
          : shownVersion(seen, "release", String(releaseId));
      return held === undefined
        ? undefined
        : activityOwnerCalled(seen, activity, readsPlan);
    };
    const owner = String(ownerIn(state));
    const liveOwner = String(ownerIn(live));
    const owners = { live: liveOwner, applied: ownerIn(applied) ?? liveOwner };
    return owners.live === owner && owners.applied === owner
      ? { owner }
      : { owner, owners };
  };
}

// An activity holds a feature's planning fields and refers to the same lists and feature teams; its
// name is unique within its project or its release.
export const activityKind: RecordKind = {
  type: "activity",
  table: activities,
  fields: [
    "projectId",
    "releaseId",
    "name",
    "statusId",
    "priorityId",
    "sizeId",
    "riskId",
    "startMonth",
    "neededBy",
    "estimateHours",
    "featureTeamId",
    "description",
    "note",
  ],
  links: { projectId: "project", releaseId: "release" },
  refers: planningRefers,
  added: planningAdded,
  addedColumns: { owner: "activity", table: "activities" },
  changedTogether: changedTogether.activity,
  unique: [
    {
      field: "name",
      within: "projectId",
      message: "This project already has an activity with that name",
    },
    {
      field: "name",
      within: "releaseId",
      message: "This release already has an activity with that name",
    },
  ],
  readWith: ["features:view"],
  unseenSubject: "an activity",
  subject: (state, id) => {
    // The activity is always shown when its draft or a rule names it.
    const activity = shownVersion(state, "activity", id) as Recorded;
    return projectSubjects.activity(
      String(activity.name),
      // A subject is the same for every reader, so it names no project.
      activityOwnerCalled(state, activity, false),
    );
  },
};
