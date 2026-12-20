// SPDX-License-Identifier: Apache-2.0

// One cycle's new length as drafts: those of the patterns that give it, and of the releases and
// features on cycles that move, moved with them; or why the change can't be made, in words.

import {
  cycleLengthMoves,
  cyclesOf,
  longestCycleIn,
  type CycleLengthRequest,
  type CyclePatternLike,
  draftRemoves,
  type Permission,
  type RecordType,
  type ReleaseMove,
  removingProblem,
  samePattern,
  noSuch,
} from "@fathom/shared";
import type { Recorded } from "./draft-records.ts";
import { type RecordsState, shownVersion, stateOf } from "./record-state.ts";
import { changeableRecord, type Wanted } from "./record-drafting.ts";
import {
  endsOnOf,
  laidOutUntil,
  type Planned,
  planned,
  streamPatterns,
} from "./stream-cycles.ts";

type Kept = ReturnType<typeof streamPatterns>;

// The drafts that take a stream's patterns to those wanted: each record keeps its start day, so no
// record takes a day another still holds; the rest are removed, and new days added.
function patternDrafts(
  state: RecordsState,
  streamId: string,
  kept: Kept,
  wanted: readonly CyclePatternLike[],
  newId: () => string,
): Wanted[] {
  const drafts: Wanted[] = [];
  for (const { id, pattern } of kept) {
    const same = wanted.find(({ startsOn }) => startsOn === pattern.startsOn);
    if (same !== undefined && samePattern(same, pattern)) continue;
    const record = changeableRecord(state, "cycle-pattern", id);
    drafts.push({
      type: "cycle-pattern",
      id,
      record: same === undefined ? undefined : { ...record, ...same },
    });
  }
  for (const pattern of wanted) {
    if (kept.some((old) => old.pattern.startsOn === pattern.startsOn)) continue;
    drafts.push({
      type: "cycle-pattern",
      id: newId(),
      record: { streamId, ...pattern },
    });
  }
  return drafts;
}

// A feature moved with its cycles: its start to the first, and its target to the last.
const featureMoved = (
  record: Recorded,
  to: { firstCycle: string; lastCycle: string },
): Recorded => ({
  ...record,
  ...(record.startCycle == null ? {} : { startCycle: to.firstCycle }),
  ...(record.targetCycle == null ? {} : { targetCycle: to.lastCycle }),
});

// The drafts that move releases and features with their cycles, a feature from its start cycle to
// its target cycle.
const movingDrafts = (
  state: RecordsState,
  moves: readonly ReleaseMove<Planned>[],
): Wanted[] =>
  moves.map(({ release: { type, id, record }, ...to }) => {
    changeableRecord(state, type, id);
    return {
      type,
      id,
      record:
        type === "release" ? { ...record, ...to } : featureMoved(record, to),
    };
  });

const nameOf = (state: RecordsState, streamId: string): string =>
  String(shownVersion(state, "release-stream", streamId)?.name);

// A pattern, release or feature someone else holds throws, as changeableRecord does.
export function cycleLengthChange(
  state: RecordsState,
  streamId: string,
  startsOn: string,
  request: CycleLengthRequest,
  {
    today,
    permissions,
    newId,
  }: {
    today: string;
    permissions: readonly Permission[];
    newId: () => string;
  },
): { drafts: Wanted[] } | { missing: string } | { refusal: string } {
  const kept = streamPatterns(state, streamId);
  const patterns = kept.map(({ pattern }) => pattern);
  const endsOn = endsOnOf(state, streamId);
  const until = laidOutUntil(state, streamId, today);
  const cycles = cyclesOf(patterns, until, endsOn);
  if (!cycles.some((cycle) => cycle.startsOn === startsOn)) {
    return { missing: noSuch("cycle in this schedule") };
  }
  const { unit } = patterns
    .filter((pattern) => pattern.startsOn <= startsOn)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    // A cycle starts on that day, so a pattern makes it.
    .at(-1) as CyclePatternLike;
  if (request.length > longestCycleIn(unit)) {
    return { refusal: "A cycle can be at most two years long." };
  }
  const change = cycleLengthMoves(
    { name: nameOf(state, streamId), patterns, cycles, until, endsOn },
    { startsOn, ...request },
    planned(state, streamId),
    permissions,
  );
  if ("problem" in change) return { refusal: change.problem };
  const removing = (type: RecordType, id: string) =>
    draftRemoves({ draft: stateOf(state, type).drafts.get(id) });
  const problem = removingProblem(
    kept.map(({ id, pattern }) => ({
      ...pattern,
      removing: removing("cycle-pattern", id),
    })),
    change.patterns,
    change.moves.map(({ release: { type, id, name, lastCycle } }) => ({
      type,
      name,
      lastCycle,
      removing: removing(type, id),
    })),
    permissions,
  );
  if (problem !== undefined) return { refusal: problem };
  return {
    drafts: [
      ...patternDrafts(state, streamId, kept, change.patterns, newId),
      ...movingDrafts(state, change.moves),
    ],
  };
}
