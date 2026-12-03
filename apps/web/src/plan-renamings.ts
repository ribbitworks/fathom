// SPDX-License-Identifier: Apache-2.0

// The drafts changing what the plan's records and releases are called, which mark the values naming
// them.

import {
  type Activity,
  type Customer,
  type Feature,
  type Project,
  type Proposal,
  type ReleaseStream,
  type Show,
  withSchedule,
} from "@fathom/shared";
import { changedValue, type DraftLike } from "./draft-marks.ts";
import { type Renaming, renamingOf } from "./grid-drafts.ts";
import { renamedFrom } from "./identified.ts";
import {
  identifiedLabel,
  releaseGroupKey,
  releaseOfCycle,
  streamOfReleaseGroup,
} from "./projects.ts";
import { liveStreams, streamsShown } from "./releases.ts";

interface Named {
  projects: readonly Project[];
  proposals: readonly Proposal[];
  customers: readonly Customer[];
  features: readonly Feature[];
  activities: readonly Activity[];
}

const changedMark = (draft: DraftLike): DraftLike => ({
  action: "changed",
  state: draft.state,
  reason: draft.reason,
  unpublished: draft.unpublished,
});

// The releases renamed, by their own draft or their schedule's, for values naming one, such as an
// activity's.
const releaseRenamings = (
  streams: readonly ReleaseStream[],
): [string, Renaming][] =>
  streams.flatMap((stream) =>
    stream.releases.flatMap((release): [string, Renaming][] => {
      const draft =
        changedValue(release.draft, "name") ??
        changedValue(stream.draft, "name");
      if (draft === undefined) return [];
      const live = withSchedule(
        { name: renamedFrom(stream) ?? stream.name },
        renamedFrom(release) ?? release.name,
      );
      return [[release.id, { draft, by: undefined, live }]];
    }),
  );

// The drafts changing the release each cycle is in, or what it's called, by the cycle's choice, as a
// Draft view shows it, or, as it's live, as it will be once approved.
export function releaseChanges(
  streams: readonly ReleaseStream[],
  show: Show,
): ReadonlyMap<string, Renaming> {
  const live = releaseOfCycle(liveStreams(streams));
  const releases = new Map(
    streams.flatMap((stream) =>
      stream.releases.map((release) => [
        releaseGroupKey(stream.id, release.id),
        release,
      ]),
    ),
  );
  const ofSchedule = new Map(streams.map(({ id, draft }) => [id, draft]));
  const naming = (key: string) =>
    changedValue(releases.get(key)?.draft, "name") ??
    ofSchedule.get(streamOfReleaseGroup(key));
  return new Map(
    [
      ...releaseOfCycle(
        streamsShown(streams, show === "both" ? show : "drafts"),
      ),
    ].flatMap(([cycle, group]): [string, Renaming][] => {
      const was = live.get(cycle);
      if (
        was === undefined ||
        (was.key === group.key && was.name === group.name)
      ) {
        return [];
      }
      // A cycle is in another release only where the draft of the one it's in, or left, moves it.
      const drafts =
        was.key === group.key
          ? [naming(group.key)]
          : [releases.get(group.key)?.draft, releases.get(was.key)?.draft];
      return drafts
        .filter((draft) => draft !== undefined)
        .slice(0, 1)
        .map((draft) => [
          cycle,
          {
            draft: changedMark(draft),
            by: undefined,
            live: was.name,
            was: was.name,
          },
        ]);
    }),
  );
}

// Each record a draft renames, by its identifier, with its live name as its ID and name.
export const planRenamings = (
  { projects, proposals, customers, features, activities }: Named,
  streams: readonly ReleaseStream[],
): ReadonlyMap<string, Renaming> =>
  new Map([
    ...[
      ...projects,
      ...proposals,
      ...customers,
      ...features,
      ...activities,
    ].flatMap((record): [string, Renaming][] => {
      const name = renamedFrom(record);
      const renaming =
        name === undefined
          ? undefined
          : renamingOf(
              record.draft,
              "name",
              identifiedLabel({ ...record, name }),
            );
      return renaming === undefined ? [] : [[record.id, renaming]];
    }),
    ...releaseRenamings(streams),
  ]);
