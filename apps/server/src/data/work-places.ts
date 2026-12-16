// SPDX-License-Identifier: Apache-2.0

// Where each feature and activity sits: its feature team, its projects, a feature's target cycle and
// an activity's release, as the reader's drafts make them, as live, and with rejected drafts taken
// back. Part of the data access layer.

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
  versionOnSide,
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
  // A version's feature team and colour, as the reader is told them.
  teamIn: (
    work: { type: "feature" | "activity"; id: string },
    version: Recorded,
  ) => Pick<WorkPlace, "teamId" | "colour">,
) {
  const side = (seen: RecordsState) => ({
    seen,
    needing: readsPlan
      ? linkingTo(seen, "project", "featureIds")
      : new Map<string, string[]>(),
  });
  const sides = [side(state), side(live), side(applied)] as const;
  const eachSide = <Value>(
    valueIn: (side: (typeof sides)[number]) => Value,
  ): readonly [Value, Value, Value] => [
    valueIn(sides[0]),
    valueIn(sides[1]),
    valueIn(sides[2]),
  ];
  const projectIds = (ids: string[]) => (readsPlan ? { projectIds: ids } : {});
  const versionIn = (
    seen: RecordsState,
    type: "feature" | "activity",
    id: string,
  ) => versionOnSide(state, seen, type, id);
  return {
    feature: (id: string): Placed =>
      sided(
        eachSide(({ seen, needing }) => {
          const feature = versionIn(seen, "feature", id);
          const streamId = text(feature.targetStreamId);
          const startsOn = text(feature.targetCycle);
          return {
            ...teamIn({ type: "feature", id }, feature),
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
          return {
            ...teamIn({ type: "activity", id }, activity),
            ...(projectId === null
              ? { releaseId: String(activity.releaseId) }
              : projectIds([projectId])),
          };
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
