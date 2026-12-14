// SPDX-License-Identifier: Apache-2.0

// Where each feature and activity sits, as Capacity's Features groups them by project and by
// release: the projects needing a feature or holding an activity, the cycle a feature targets, and
// an activity's release, each as drafts make it. Part of the data access layer.

import type { AllocatedFeature, Allocations } from "@fathom/shared";
import type { Recorded } from "./draft-records.ts";
import { type RecordsState, shownIds, shownVersion } from "./record-state.ts";
import { text } from "./reporting.ts";

type WorkPlace = Pick<AllocatedFeature, "projectIds" | "target" | "releaseId">;

// Where the work of the state sits, with the projects it names, to a reader who reads projects or
// not: only one who does is told which projects.
export function workPlaces(state: RecordsState, readsPlan: boolean) {
  const projects = readsPlan
    ? shownIds(state, "project").map((id) => ({
        id,
        // Every project listed is shown, live or as its draft makes it.
        record: shownVersion(state, "project", id) as Recorded,
      }))
    : [];
  const needing = new Map<string, string[]>();
  for (const { id, record } of projects) {
    // A project always lists the features it needs, if none.
    for (const featureId of record.featureIds as string[]) {
      needing.set(featureId, [...(needing.get(featureId) ?? []), id]);
    }
  }
  const named = new Set<string>();
  const projectIdsOf = (ids: string[]) => {
    for (const id of ids) named.add(id);
    return readsPlan ? { projectIds: ids } : {};
  };
  return {
    // A feature's projects and the cycle it targets, none in Later.
    feature: (id: string): WorkPlace => {
      // Every feature named is shown, live or as its draft makes it.
      const feature = shownVersion(state, "feature", id) as Recorded;
      const streamId = text(feature.targetStreamId);
      const startsOn = text(feature.targetCycle);
      return {
        ...projectIdsOf(needing.get(id) ?? []),
        target:
          streamId === null || startsOn === null
            ? null
            : { streamId, startsOn },
      };
    },
    // An activity's project, or its release.
    activity: (activity: Recorded): WorkPlace => {
      const projectId = text(activity.projectId);
      return projectId === null
        ? { releaseId: String(activity.releaseId) }
        : projectIdsOf([projectId]);
    },
    // The projects the work asked about so far names, by name and ID.
    projects: (): Pick<Allocations, "projects"> =>
      readsPlan
        ? {
            projects: projects
              .filter(({ id }) => named.has(id))
              .map(({ id, record }) => ({
                id,
                name: String(record.name),
                externalId: text(record.externalId),
              })),
          }
        : {},
  };
}
