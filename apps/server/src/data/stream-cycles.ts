// SPDX-License-Identifier: Apache-2.0

// What is on a release stream's cycles as drafts make them: its patterns, releases and features, its
// last day, how far its cycles are laid out, and which drafts of its cycles a record's draft uses.

import {
  type Cycle,
  type CyclePatternLike,
  cycleUnitSchema,
  cyclesOf,
  featureCycles,
  horizonFrom,
  type RecordRef,
} from "@fathom/shared";
import type { Recorded } from "./draft-records.ts";
import { text } from "./reporting.ts";
import {
  keptVersion,
  type RecordsState,
  shownIds,
  shownVersion,
  stateOf,
  versionOf,
} from "./record-state.ts";

// A feature's cycles as a release's, from its start cycle to its target cycle, either alone being
// both, so a release's rules for cycles hold for it.
export const featureAsCycles = (feature: Recorded): Recorded => {
  const cycles = featureCycles({
    startStreamId: text(feature.startStreamId),
    startCycle: text(feature.startCycle),
    targetStreamId: text(feature.targetStreamId),
    targetCycle: text(feature.targetCycle),
  });
  return cycles ?? { streamId: null, firstCycle: null, lastCycle: null };
};

// The kinds of record on a stream's cycles, each as a release's cycles.
export const onCycles = [
  { type: "release", cycles: (release: Recorded) => release },
  { type: "feature", cycles: featureAsCycles },
] as const;

export type OnCyclesType = (typeof onCycles)[number]["type"];

// A pattern as the cycles are worked out from it.
export const asPattern = (record: Recorded): CyclePatternLike => ({
  startsOn: String(record.startsOn),
  length: Number(record.length),
  unit: cycleUnitSchema.catch("months").parse(record.unit),
  naming: String(record.naming),
});

const patternIds = (state: RecordsState, streamId: string) =>
  shownIds(state, "cycle-pattern").filter(
    (id) => shownVersion(state, "cycle-pattern", id)?.streamId === streamId,
  );

export const patternDrafts = (
  state: RecordsState,
  streamId: string,
): RecordRef[] =>
  patternIds(state, streamId)
    .filter((id) => stateOf(state, "cycle-pattern").drafts.has(id))
    .map((id) => ({ type: "cycle-pattern", id }));

// A stream's patterns as their drafts make them, those drafted to be removed left out unless the
// removal was rejected.
export function streamPatterns(
  state: RecordsState,
  streamId: string,
): { id: string; pattern: CyclePatternLike }[] {
  return patternIds(state, streamId).flatMap((id) => {
    const version = keptVersion(state, "cycle-pattern", id);
    return version === undefined ? [] : [{ id, pattern: asPattern(version) }];
  });
}

export function livePatterns(
  state: RecordsState,
  streamId: string,
): CyclePatternLike[] {
  return [...state["cycle-pattern"].live.values()]
    .filter((pattern) => pattern.streamId === streamId)
    .map(asPattern);
}

// The records of a kind on a stream's cycles as their drafts make them, those drafted to be removed
// left out unless the removal was rejected.
export const onStream = (
  state: RecordsState,
  type: OnCyclesType,
  streamId: string,
  cycles: (record: Recorded) => Recorded,
): { id: string; record: Recorded }[] =>
  shownIds(state, type).flatMap((id) => {
    const record = keptVersion(state, type, id);
    return record !== undefined && cycles(record).streamId === streamId
      ? [{ id, record }]
      : [];
  });

// The features that target a stream's cycles, as their drafts make them.
export const streamFeatures = (state: RecordsState, streamId: string) =>
  onStream(state, "feature", streamId, featureAsCycles);

// A stream's releases as their drafts make them, in the order of their cycles, those drafted to be
// removed left out unless the removal was rejected.
export function streamReleases(
  state: RecordsState,
  streamId: string,
): { id: string; release: Recorded }[] {
  return onStream(state, "release", streamId, (release) => release)
    .map(({ id, record }) => ({ id, release: record }))
    .sort((a, b) =>
      String(a.release.firstCycle).localeCompare(String(b.release.firstCycle)),
    );
}

// The releases and features on a stream's cycles, as their drafts make them, a feature as a release
// from its start cycle to its target cycle.
export const planned = (state: RecordsState, streamId: string) => [
  ...streamReleases(state, streamId).map(({ id, release }) => ({
    type: "release" as const,
    id,
    record: release,
    name: String(release.name),
    firstCycle: String(release.firstCycle),
    lastCycle: String(release.lastCycle),
    shipsOn: typeof release.shipsOn === "string" ? release.shipsOn : null,
  })),
  ...streamFeatures(state, streamId).map(({ id, record }) => ({
    type: "feature" as const,
    id,
    record,
    name: String(record.name),
    firstCycle: String(featureAsCycles(record).firstCycle),
    lastCycle: String(featureAsCycles(record).lastCycle),
    shipsOn: null,
  })),
];

export type Planned = ReturnType<typeof planned>[number];

// A schedule's last day, from its record, or null while it keeps going.
export const endsOnIn = (stream: Recorded): string | null =>
  typeof stream.endsOn === "string" ? stream.endsOn : null;

// A schedule's last day, as its draft, if any, makes it.
export const endsOnOf = (
  state: RecordsState,
  streamId: string,
): string | null =>
  // A schedule is never removed, so what belongs to it always has one.
  endsOnIn(versionOf(state, "release-stream", streamId) ?? {});

// The day the last cycle anything on a schedule's cycles includes starts, as drafts make them, or
// none when nothing is on them: how far its cycles must be worked out to judge them, since Fathom
// lays them out ahead from today.
export const reachOf = (state: RecordsState, streamId: string): string =>
  onCycles
    .flatMap(({ type, cycles: asCycles }) =>
      onStream(state, type, streamId, asCycles).map(({ record }) =>
        String(asCycles(record).lastCycle),
      ),
    )
    .sort()
    .at(-1) ?? "";

// How far a schedule's cycles are laid out: two years from today, or further, to the cycle the
// furthest record on them includes, such as one a change of cycles moved past that day.
export function laidOutUntil(
  state: RecordsState,
  streamId: string,
  today: string,
): string {
  const horizon = horizonFrom(today);
  const reach = reachOf(state, streamId);
  return reach > horizon ? reach : horizon;
}

// Whether a release's first and last cycles are cycles of its stream, in order.
export function releaseFits(
  cycles: readonly Cycle[],
  release: Recorded,
): boolean {
  const starts = new Set(cycles.map(({ startsOn }) => startsOn));
  return (
    starts.has(String(release.firstCycle)) &&
    starts.has(String(release.lastCycle)) &&
    String(release.firstCycle) <= String(release.lastCycle)
  );
}

export const cyclesChanged = (version: Recorded, live: Recorded) =>
  version.streamId !== live.streamId ||
  version.firstCycle !== live.firstCycle ||
  version.lastCycle !== live.lastCycle;

// The drafts of a stream's cycles that a record's draft uses: those of its stream when it moves to
// other cycles, or, when added, is on a cycle only those drafts make.
export function draftsOfCycles(
  state: RecordsState,
  version: Recorded,
  live: Recorded | undefined,
): RecordRef[] {
  const streamId = String(version.streamId);
  const bound =
    live === undefined
      ? !releaseFits(
          cyclesOf(livePatterns(state, streamId), String(version.lastCycle)),
          version,
        )
      : cyclesChanged(version, live);
  return bound ? patternDrafts(state, streamId) : [];
}

// Whether two releases of one schedule include a same cycle.
export const sharesCycles = (first: Recorded, second: Recorded) =>
  String(first.firstCycle) <= String(second.lastCycle) &&
  String(second.firstCycle) <= String(first.lastCycle);

// The drafts taking other releases off cycles a release's draft puts it on, without which the others
// still hold those cycles live.
export function draftsLeavingCycles(
  state: RecordsState,
  id: string,
  version: Recorded,
): RecordRef[] {
  const { live, drafts } = stateOf(state, "release");
  const holds = (release: Recorded | undefined) =>
    release !== undefined &&
    release.streamId === version.streamId &&
    sharesCycles(release, version);
  return [...drafts.keys()].flatMap((other): RecordRef[] =>
    other !== id &&
    holds(live.get(other)) &&
    !holds(keptVersion(state, "release", other))
      ? [{ type: "release", id: other }]
      : [],
  );
}
