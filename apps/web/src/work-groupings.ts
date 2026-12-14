// SPDX-License-Identifier: Apache-2.0

// Capacity's Features grouped by project and by release: a feature under each project that needs
// it and under the release of the cycle it targets, an activity under its project or its release.

import type { Allocations, ReleaseStream, Show } from "@fathom/shared";
import {
  cycleChoiceId,
  identifiedLabel,
  releaseGroupKey,
  releaseOfCycle,
} from "./projects.ts";
import type { RowGrouping } from "./record-table.ts";
import { streamsShown } from "./releases.ts";
import { type RowGroup, rankOfNone } from "./row-groups.ts";
import type { WorkRow } from "./work-rows.ts";

export const projectGrouping = "project";
export const releaseGrouping = "release";

const noProject: RowGroup = {
  key: "no-project",
  label: "No project",
  rank: rankOfNone,
};

const noRelease: RowGroup = {
  key: "no-release",
  label: "No release",
  rank: rankOfNone,
};

// A heading per project, by its ID and name, a feature under each project needing it.
export function byProject(
  projects: NonNullable<Allocations["projects"]>,
): RowGrouping<WorkRow> {
  const groups = new Map(
    projects
      .map((project) => ({ key: project.id, label: identifiedLabel(project) }))
      .sort((one, other) => one.label.localeCompare(other.label))
      .map((group, rank) => [group.key, { ...group, rank }]),
  );
  return {
    key: projectGrouping,
    label: "Project",
    holds: "names",
    of: ({ work }) => {
      const [first = noProject, ...more] = (work.projectIds ?? []).flatMap(
        (id) => groups.get(id) ?? [],
      );
      return [first, ...more];
    },
  };
}

// A heading per release, as Features groups by release, named with its schedule and the day it
// ships, in the streams as the Draft menu shows them.
export function byRelease(
  streams: readonly ReleaseStream[],
  show: Show,
): RowGrouping<WorkRow> {
  const shown = streamsShown(streams, show);
  const ofCycle = releaseOfCycle(shown);
  const ofKey = new Map(
    [...ofCycle.values()].map((group) => [group.key, group]),
  );
  const ofRelease = new Map(
    shown.flatMap((stream) =>
      stream.releases.flatMap(({ id }) => {
        const group = ofKey.get(releaseGroupKey(stream.id, id));
        return group === undefined ? [] : [[id, group] as const];
      }),
    ),
  );
  return {
    key: releaseGrouping,
    label: "Release",
    holds: "time",
    of: ({ work }) => {
      const group =
        work.target === undefined || work.target === null
          ? ofRelease.get(work.releaseId ?? "")
          : ofCycle.get(
              cycleChoiceId(work.target.streamId, work.target.startsOn),
            );
      return [group ?? noRelease];
    },
  };
}
