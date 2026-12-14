// SPDX-License-Identifier: Apache-2.0

// Work rows grouped by project and by release: a feature under each project needing it and under
// the release of the cycle it targets, an activity under its project or its release.

import {
  type Allocations,
  byName,
  type ReleaseStream,
  type Show,
} from "@fathom/shared";
import { byChoices } from "./choice-grouping.ts";
import { cycleChoiceId, identifiedLabel, releaseGroups } from "./projects.ts";
import type { RowGrouping } from "./record-table.ts";
import { streamsShown } from "./releases.ts";
import { rankOfNone } from "./row-groups.ts";
import type { WorkRow } from "./work-rows.ts";

export function byProject(
  projects: NonNullable<Allocations["projects"]>,
): RowGrouping<WorkRow> {
  return byChoices({
    key: "project",
    label: "Project",
    holds: "names",
    choices: projects
      .map((project) => ({ id: project.id, name: identifiedLabel(project) }))
      .sort(byName)
      .map(({ id, name }) => ({ id, label: name })),
    chosenIn: ({ work }) => work.projectIds ?? [],
  });
}

// A heading per release, as Features' By Release names and orders them, in the streams as the
// Draft menu shows them.
export function byRelease(
  streams: readonly ReleaseStream[],
  show: Show,
): RowGrouping<WorkRow> {
  const { ofCycle, ofRelease } = releaseGroups(streamsShown(streams, show));
  return {
    key: "release",
    label: "Release",
    holds: "time",
    of: ({ work: { target, releaseId } }) => [
      (target === undefined || target === null
        ? ofRelease.get(releaseId ?? "")
        : ofCycle.get(cycleChoiceId(target.streamId, target.startsOn))) ?? {
        key: "no-release",
        label: "No release",
        rank: rankOfNone,
      },
    ],
  };
}
