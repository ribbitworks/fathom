// SPDX-License-Identifier: Apache-2.0

// Where each feature and activity sits: the projects needing a feature or holding an activity, the
// cycle a feature targets and an activity's release, as the reader's drafts make them, as live, and
// with rejected drafts taken back. Part of the data access layer.

import type {
  AllocatedFeature,
  Allocations,
  ProjectNaming,
  WorkPlace,
} from "@fathom/shared";
import { isDeepStrictEqual } from "node:util";
import type { Recorded } from "./draft-records.ts";
import {
  type DraftSides,
  linkingTo,
  type RecordsState,
  shownVersion,
} from "./record-state.ts";
import { text } from "./reporting.ts";

type Placed = WorkPlace & { places?: { live: WorkPlace; applied: WorkPlace } };

// The shown value, with the live and applied ones beside it where either is another.
function sided<Value>(
  [shown, live, applied]: readonly [Value, Value, Value],
  key: string,
): Value | (Value & Record<string, { live: Value; applied: Value }>) {
  return isDeepStrictEqual(live, shown) && isDeepStrictEqual(applied, shown)
    ? shown
    : { ...shown, [key]: { live, applied } };
}

// Only a reader who reads projects is told which projects.
export function workPlaces(
  state: RecordsState,
  { live, applied }: DraftSides,
  readsPlan: boolean,
) {
  const sides = [state, live, applied].map((seen) => ({
    seen,
    needing: readsPlan
      ? linkingTo(seen, "project", "featureIds")
      : new Map<string, string[]>(),
  }));
  const eachSide = <Value>(valueIn: (side: (typeof sides)[number]) => Value) =>
    sides.map(valueIn) as unknown as readonly [Value, Value, Value];
  const projectIds = (ids: string[]) => (readsPlan ? { projectIds: ids } : {});
  // Work only drafted to be added is listed once an allocation names it. With no live version, it
  // sits on every side where its draft puts it.
  const versionIn = (
    seen: RecordsState,
    type: "feature" | "activity",
    id: string,
  ): Recorded =>
    shownVersion(seen, type, id) ?? (shownVersion(state, type, id) as Recorded);
  return {
    feature: (id: string): Placed =>
      sided(
        eachSide(({ seen, needing }) => {
          const feature = versionIn(seen, "feature", id);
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
        "places",
      ),
    activity: (id: string): Placed =>
      sided(
        eachSide(({ seen }): WorkPlace => {
          const activity = versionIn(seen, "activity", id);
          const projectId = text(activity.projectId);
          // An activity is of a project or a release.
          return projectId === null
            ? { releaseId: String(activity.releaseId) }
            : projectIds([projectId]);
        }),
        "places",
      ),
    // The projects the work's places name, by name and ID as each side has them.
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
          const namingIn = (seen: RecordsState): ProjectNaming | undefined => {
            const project = shownVersion(seen, "project", id);
            return project === undefined
              ? undefined
              : {
                  name: String(project.name),
                  externalId: text(project.externalId),
                };
          };
          // Each side's projects are among the reader's own, live or drafted, and one only drafted
          // to be added keeps its drafted name on the sides without it.
          const shown = namingIn(state) as ProjectNaming;
          const [onLive, onApplied] = [live, applied].map(
            (seen) => namingIn(seen) ?? shown,
          ) as [ProjectNaming, ProjectNaming];
          return {
            id,
            ...sided([shown, onLive, onApplied], "names"),
          };
        }),
      };
    },
  };
}
