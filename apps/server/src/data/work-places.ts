// SPDX-License-Identifier: Apache-2.0

// Where each feature and activity sits: the projects needing a feature or holding an activity, the
// cycle a feature targets and an activity's release, as the reader's drafts make them, as live, and
// with rejected drafts taken back. Part of the data access layer.

import type { AllocatedFeature, Allocations, WorkPlace } from "@fathom/shared";
import { isDeepStrictEqual } from "node:util";
import type { Recorded } from "./draft-records.ts";
import {
  linkingTo,
  liveOnly,
  type RecordsState,
  shownVersion,
  withDraftsWhere,
} from "./record-state.ts";
import { text } from "./reporting.ts";

type Placed = WorkPlace & { places?: { live: WorkPlace; applied: WorkPlace } };

// Only a reader who reads projects is told which projects.
export function workPlaces(state: RecordsState, readsPlan: boolean) {
  const sides = [
    state,
    liveOnly(state),
    withDraftsWhere(state, (draft) => draft.state !== "rejected"),
  ].map((seen) => ({
    seen,
    needing: readsPlan
      ? linkingTo(seen, "project", "featureIds")
      : new Map<string, string[]>(),
  }));
  const projectIds = (ids: string[]) => (readsPlan ? { projectIds: ids } : {});
  const sided = (
    placeIn: (side: (typeof sides)[number]) => WorkPlace,
  ): Placed => {
    const [shown, live, applied] = sides.map(placeIn) as [
      WorkPlace,
      WorkPlace,
      WorkPlace,
    ];
    return isDeepStrictEqual(live, shown) && isDeepStrictEqual(applied, shown)
      ? shown
      : { ...shown, places: { live, applied } };
  };
  return {
    feature: (id: string): Placed =>
      sided(({ seen, needing }) => {
        // Only approved work is listed, so it has a version on every side.
        const feature = shownVersion(seen, "feature", id) as Recorded;
        const streamId = text(feature.targetStreamId);
        const startsOn = text(feature.targetCycle);
        return {
          ...projectIds(needing.get(id) ?? []),
          target:
            streamId === null || startsOn === null
              ? null
              : { streamId, startsOn },
        };
      }),
    activity: (id: string): Placed =>
      sided(({ seen }) => {
        const activity = shownVersion(seen, "activity", id) as Recorded;
        const projectId = text(activity.projectId);
        // An activity is of a project or a release.
        return projectId === null
          ? { releaseId: String(activity.releaseId) }
          : projectIds([projectId]);
      }),
    projects: (
      work: readonly AllocatedFeature[],
    ): Pick<Allocations, "projects"> => {
      if (!readsPlan) return {};
      const named = new Set(
        work.flatMap((one) =>
          [one, one.places?.live, one.places?.applied].flatMap(
            (place) => place?.projectIds ?? [],
          ),
        ),
      );
      return {
        projects: [...named].map((id) => {
          // Each side's projects are among the reader's own, live or drafted.
          const project = shownVersion(state, "project", id) as Recorded;
          return {
            id,
            name: String(project.name),
            externalId: text(project.externalId),
          };
        }),
      };
    },
  };
}
