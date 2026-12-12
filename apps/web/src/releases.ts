// SPDX-License-Identifier: Apache-2.0

// Release streams, their cycle patterns and their releases through the server's API, with their
// cycles and drafts.

import {
  changeSetIdSchema,
  featureCycles,
  type Cycle,
  cycleLengthMoves,
  type CycleLengthRequest,
  type CyclePattern,
  type CyclePatternRequest,
  daysBetween,
  draftRemoves,
  type Feature,
  knownColour,
  type PaletteColour,
  type Permission,
  type PlannedWork,
  planSubjects,
  type RecordRef,
  type Release,
  type ColumnValuesRequest,
  type PlanColumns,
  type ReleaseAdding,
  type ReleaseStreamAdding,
  type ReleaseStream,
  type ReleaseStreams,
  releaseStreamSchema,
  releaseStreamsSchema,
  removedWhenApplied,
  removingProblem,
  type PlanAnswer,
  planAnswerSchema,
  savedSchema,
  type Show,
  withSchedule,
} from "@fathom/shared";
import { queryOptions } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { z } from "zod";
import { getJson, sendDeleteFor, sendJsonFor } from "./api.ts";
import { colourVariable, colourWords } from "./colours.ts";
import {
  type AnyRecordDraft,
  type RecordNode,
  recordNode,
} from "./record-drafts.ts";
import { withRetiring } from "./lists.ts";
import {
  discardedRecord,
  keptWhenApplied,
  liveRecordsOf,
  undoDrafts,
  withDraftsUndone,
  withRecordChanged,
} from "./live-records.ts";
import type { CellRecord, GridRecord } from "./record-table.ts";
import { withCellChange } from "./added-columns.ts";
import type { CellChange } from "./cell-kinds.tsx";
import { recordMark } from "./draft-marks.ts";

export const releaseStreamsQuery = queryOptions({
  queryKey: ["release-streams"],
  queryFn: async () => getJson("/api/release-streams", releaseStreamsSchema),
});

const streamPath = (id: string) =>
  `/api/release-streams/${encodeURIComponent(id)}`;
const streamResponse = z.object({
  stream: releaseStreamSchema,
  changeSetId: changeSetIdSchema,
});

export type SavedStream = z.infer<typeof streamResponse>;

export const createStream = (
  request: ReleaseStreamAdding,
): Promise<SavedStream> =>
  sendJsonFor("POST", "/api/release-streams", request, streamResponse);

// Drafts a schedule's values in added columns, each column named replaced.
export const saveScheduleValues = (
  id: string,
  change: ColumnValuesRequest,
): Promise<SavedStream> =>
  sendJsonFor("PUT", `${streamPath(id)}/values`, change, streamResponse);

export const renameStream = (id: string, name: string): Promise<SavedStream> =>
  sendJsonFor("PUT", streamPath(id), { name }, streamResponse);

export const setStreamRetired = (
  id: string,
  retired: boolean,
): Promise<SavedStream> =>
  sendJsonFor("PUT", `${streamPath(id)}/retired`, { retired }, streamResponse);

export const setStreamEnd = (
  id: string,
  endsOn: string | null,
): Promise<SavedStream> =>
  sendJsonFor("PUT", `${streamPath(id)}/ends-on`, { endsOn }, streamResponse);

type Member = "patterns" | "releases";

const memberPath = (streamId: string, member: Member, id?: string) =>
  `${streamPath(streamId)}/${member}${id === undefined ? "" : `/${encodeURIComponent(id)}`}`;

// Adds a pattern or release to a stream, or, given its id, changes it.
export function savePattern(
  streamId: string,
  request: CyclePatternRequest,
  id?: string,
): Promise<SavedStream> {
  return sendJsonFor(
    id === undefined ? "POST" : "PUT",
    memberPath(streamId, "patterns", id),
    request,
    streamResponse,
  );
}

export function saveRelease(
  streamId: string,
  request: ReleaseAdding,
  id?: string,
): Promise<SavedStream> {
  return sendJsonFor(
    id === undefined ? "POST" : "PUT",
    memberPath(streamId, "releases", id),
    request,
    streamResponse,
  );
}

// Drafts a release's note; an empty one removes it.
export const saveReleaseNote = (
  streamId: string,
  id: string,
  note: string,
): Promise<SavedStream> =>
  sendJsonFor(
    "PUT",
    `${memberPath(streamId, "releases", id)}/note`,
    { note: note === "" ? null : note },
    streamResponse,
  );

// Drafts a release's values in added columns, each column named replaced.
export const saveReleaseValues = (
  streamId: string,
  id: string,
  change: ColumnValuesRequest,
): Promise<SavedStream> =>
  sendJsonFor(
    "PUT",
    `${memberPath(streamId, "releases", id)}/values`,
    change,
    streamResponse,
  );

// Drafts removing a pattern or release; removing one only drafted to be added discards it.
export async function removeFromStream(
  streamId: string,
  member: Member,
  id: string,
): Promise<string | null> {
  return (await sendDeleteFor(memberPath(streamId, member, id), savedSchema))
    .changeSetId;
}

// Drafts one cycle's new length, which moves the releases on cycles that move.
export const changeCycleLength = (
  streamId: string,
  startsOn: string,
  request: CycleLengthRequest,
): Promise<SavedStream> =>
  sendJsonFor(
    "PUT",
    `${streamPath(streamId)}/cycles/${encodeURIComponent(startsOn)}/length`,
    request,
    streamResponse,
  );

// The names of what moves with its cycles.
export interface MovedNames {
  releases: string[];
  features: string[];
}

const nothingMoved: MovedNames = { releases: [], features: [] };

// The features on a stream's cycles, from their start to their target, as their drafts make them.
const featuresOn = (stream: ReleaseStream, features: readonly Feature[]) =>
  features.flatMap((feature) => {
    const cycles = featureCycles(feature);
    return cycles?.streamId === stream.id && !removedWhenApplied(feature)
      ? [
          {
            name: feature.name,
            firstCycle: cycles.firstCycle,
            lastCycle: cycles.lastCycle,
            removing: draftRemoves(feature),
          },
        ]
      : [];
  });

// The releases and features on a stream's cycles, as their drafts make them, as the server judges a
// change of its last day.
export const plannedOnStream = (
  stream: ReleaseStream,
  features: readonly Feature[] = [],
): PlannedWork[] => [
  ...keptReleases(stream).map(({ name, lastCycle }) => ({
    type: "release" as const,
    name,
    lastCycle,
  })),
  ...featuresOn(stream, features).map(({ name, lastCycle }) => ({
    type: "feature" as const,
    name,
    lastCycle,
  })),
];

// What a new length for one cycle makes of its stream, as the server would draft it: the cycles
// from that one on, the names of the releases and features that move with their cycles, the new
// ship dates of releases that ship when their last cycle ends, and why it cannot be made, if it
// cannot. Cycles the length cannot make are shown as they are now.
export function lengthChangeOf(
  stream: ReleaseStream,
  startsOn: string,
  request: CycleLengthRequest,
  permissions: readonly Permission[],
  features: readonly Feature[] = [],
): {
  cycles: Cycle[];
  moved: MovedNames;
  ships: { name: string; on: string }[];
  problem?: string;
} {
  const from = (cycles: readonly Cycle[]) =>
    cycles.filter((cycle) => cycle.startsOn >= startsOn);
  const kept = keptReleases(stream);
  const change = cycleLengthMoves(
    {
      name: stream.name,
      patterns: keptPatterns(stream),
      cycles: stream.cycles,
      until: stream.cyclesUntil,
      endsOn: stream.endsOn,
    },
    { startsOn, ...request },
    [
      ...kept.map((release) => ({
        ...release,
        type: "release" as const,
        removing: draftRemoves(release),
      })),
      ...featuresOn(stream, features).map(
        ({ name, firstCycle, lastCycle, removing }) => ({
          type: "feature" as const,
          name,
          firstCycle,
          lastCycle,
          shipsOn: null,
          removing,
        }),
      ),
    ],
    permissions,
  );
  if ("problem" in change) {
    return {
      cycles: from(change.cycles ?? stream.cycles),
      moved: nothingMoved,
      ships: [],
      problem: change.problem,
    };
  }
  const { cycles, moved, moves } = change;
  const removing = removingProblem(
    keptPatterns(stream).map((pattern) => ({
      ...pattern,
      removing: draftRemoves(pattern),
    })),
    change.patterns,
    moves.map(({ release }) => release),
    permissions,
  );
  if (removing !== undefined) {
    return {
      cycles: from(cycles),
      moved: nothingMoved,
      ships: [],
      problem: removing,
    };
  }
  // Every release's last cycle is still made, or moving it would have been refused above.
  const ships = kept.flatMap(({ name, lastCycle, shipsOn }) => {
    const last = moved.get(lastCycle);
    const on = (cycles.find((cycle) => cycle.startsOn === last) as Cycle)
      .endsOn;
    return shipsOn === null && on !== lastCycleEnd(stream, lastCycle)
      ? [{ name, on }]
      : [];
  });
  const names = (wanted: (move: (typeof moves)[number]) => boolean) =>
    moves.filter(wanted).map(({ release }) => release.name);
  return {
    cycles: from(cycles),
    moved: {
      releases: names(({ release }) => release.type === "release"),
      features: names(({ release }) => release.type === "feature"),
    },
    ships,
  };
}

const draftPath = ({ type, id }: RecordRef) =>
  `/api/records/${type}/${encodeURIComponent(id)}/draft`;

// Discards a record's draft, so the record is as it is live, or, if the draft added it, gone, with
// what was drafted to be added to it.
export const discardRecordDraft = (ref: RecordRef): Promise<PlanAnswer> =>
  sendDeleteFor(draftPath(ref), planAnswerSchema);

// Sends a rejected draft for approval again, unchanged.
export const resubmitRecordDraft = (ref: RecordRef): Promise<PlanAnswer> =>
  sendDeleteFor(`${draftPath(ref)}/rejection`, planAnswerSchema);

// What each row shows of its record, each marked by its own dot where a draft changes it.
export const streamRowFields = new Set(["name"]);
export const releaseRowFields = new Set([
  "name",
  "colour",
  "firstCycle",
  "lastCycle",
  "shipsOn",
]);

const movedFields = ["firstCycle", "lastCycle"];

// A record's draft as its marks show it: saying when it retires or restores a stream, as a list's
// does, or, when it changes only a release's first and last cycles, that it moves the release.
export function markedDraft(
  draft: AnyRecordDraft | undefined,
  retired?: boolean,
): (AnyRecordDraft & { retiring?: boolean; moved?: boolean }) | undefined {
  if (draft === undefined) return undefined;
  const moves =
    draft.action === "changed" &&
    draft.changed.length === movedFields.length &&
    movedFields.every((field) => draft.changed.includes(field));
  if (moves) return { ...draft, moved: true };
  return retired === undefined ? draft : withRetiring({ retired, draft });
}

// A record's own mark, in its row's slot: its draft, unless the draft only changes values the row
// shows, other than a release's move, which its Moved box says.
export function slotDraft(
  draft: AnyRecordDraft | undefined,
  shown: ReadonlySet<string>,
  retired?: boolean,
) {
  const marked = markedDraft(draft, retired);
  return marked?.moved === true ? marked : recordMark(marked, shown);
}

const everyDraft = () => true;
const rejected = ({ state }: { state: string }) => state === "rejected";

// Schedules or releases with the drafts chosen undone, by their own fields' keys, their values in
// added columns put back too.
const undoing =
  (ownKeys: readonly string[]) =>
  <Rec extends CellRecord>(
    records: readonly Rec[],
    undone: (draft: NonNullable<Rec["draft"]>) => boolean,
  ): Rec[] =>
    withDraftsUndone(records, undone, (each) => liveRecordsOf(each, ownKeys));

const undoStreams = undoing(["name", "retired", "endsOn"]);
const undoReleases = undoing([
  "name",
  "firstCycle",
  "lastCycle",
  "shipsOn",
  "colour",
  "note",
]);

// Every stream as it is live, without drafts, as Live only shows them.
export const liveStreams = (
  streams: readonly ReleaseStream[],
): ReleaseStream[] =>
  undoStreams(streams, everyDraft).map((stream) => ({
    ...stream,
    patterns: undoDrafts(stream.patterns, everyDraft),
    cycles: stream.liveCycles ?? stream.cycles,
    releases: undoReleases(stream.releases, everyDraft),
  }));

// The streams as their drafts will make them once approved, as Drafts applied shows them: rejected
// drafts taken back, and what drafts remove left out.
export const draftedStreams = (
  streams: readonly ReleaseStream[],
): ReleaseStream[] =>
  keptWhenApplied(undoStreams(streams, rejected)).map((stream) => ({
    ...stream,
    patterns: keptWhenApplied(undoDrafts(stream.patterns, rejected)),
    releases: keptWhenApplied(undoReleases(stream.releases, rejected)),
  }));

const discarding =
  <Rec extends GridRecord & { draft?: { live: object } | undefined }>(
    liveRecords: (records: readonly Rec[]) => Rec[],
  ) =>
  (records: readonly Rec[], id: string): Rec[] =>
    withRecordChanged(records, id, (record) =>
      discardedRecord(record, liveRecords),
    );

const discardedStreams = discarding<ReleaseStream>((streams) =>
  undoStreams(streams, everyDraft),
);
const discardedPatterns = discarding<CyclePattern>((patterns) =>
  undoDrafts(patterns, everyDraft),
);
const discardedReleases = discarding<Release>((releases) =>
  undoReleases(releases, everyDraft),
);

// A release as the published draft under the user's private change makes it, from the release as
// it is live, where the user has a private change over one.
export const sharedRelease = (
  live: Release,
  draft: Release["draft"],
): Release | undefined => {
  if (draft?.unpublished !== true || draft.shared === undefined) {
    return undefined;
  }
  const { shared } = draft;
  return undoReleases(
    [
      {
        ...live,
        draft: {
          ...draft,
          action: "changed",
          changed: shared.changed,
          live: shared.fields,
        },
      },
    ],
    everyDraft,
  )[0];
};

// The schedules once the user discards a record's draft, shown at once as the server will answer.
// Cycles are worked out by the server, so they follow on the next read.
export const withDraftDiscarded = (
  data: ReleaseStreams,
  { type, id }: RecordRef,
): ReleaseStreams => {
  const has = (records: readonly { id: string }[]) =>
    records.some((record) => record.id === id);
  const inHolder = (
    holds: (stream: ReleaseStream) => boolean,
    change: (stream: ReleaseStream) => ReleaseStream,
  ): ReleaseStreams => ({
    ...data,
    streams: data.streams.map((stream) =>
      holds(stream) ? change(stream) : stream,
    ),
  });
  if (type === "release-stream") {
    return { ...data, streams: discardedStreams(data.streams, id) };
  }
  if (type === "cycle-pattern") {
    return inHolder(
      ({ patterns }) => has(patterns),
      (stream) => ({
        ...stream,
        patterns: discardedPatterns(stream.patterns, id),
      }),
    );
  }
  return inHolder(
    ({ releases }) => has(releases),
    (stream) => ({
      ...stream,
      releases: discardedReleases(stream.releases, id),
    }),
  );
};

const namedOfKind = (
  streams: readonly ReleaseStream[],
  type: RecordRef["type"],
): readonly { id: string; name: string }[] => {
  if (type === "release-stream") return streams;
  return type === "release" ? streams.flatMap(({ releases }) => releases) : [];
};

// The name of the schedule or release that discarding its draft takes out of view: one the user's
// private draft alone adds, which says so, since nothing in view shows it went. A published addition
// stays under the discard, which is seen in place.
export function nameTakenAway(
  data: ReleaseStreams,
  ref: RecordRef,
): string | undefined {
  const named = (streams: readonly ReleaseStream[]) =>
    namedOfKind(streams, ref.type).find(({ id }) => id === ref.id);
  const before = named(data.streams);
  return before !== undefined &&
    named(withDraftDiscarded(data, ref).streams) === undefined
    ? before.name
    : undefined;
}

// The tables sent with the schedules that take added columns, by where the data holds them.
const columnsHeldAs = {
  releases: "releaseColumns",
  schedules: "scheduleColumns",
} as const;

export type StreamColumnTable = keyof typeof columnsHeldAs;

// The schedules' data with the columns added to one of its tables changed.
export const withStreamColumns =
  (table: StreamColumnTable) =>
  (
    data: ReleaseStreams,
    change: (columns: PlanColumns) => Partial<PlanColumns>,
  ): ReleaseStreams => {
    // The table is always one of the two above.
    // eslint-disable-next-line security/detect-object-injection
    const held = columnsHeldAs[table];
    return {
      ...data,
      // eslint-disable-next-line security/detect-object-injection
      [held]: { ...data[held], ...change(data[held]) },
    };
  };

// The schedules' data with a schedule's values in added columns changed, as shown before it's saved.
export const withScheduleValues = (
  data: ReleaseStreams,
  id: string,
  change: CellChange,
): ReleaseStreams => ({
  ...data,
  streams: data.streams.map((stream) =>
    stream.id === id
      ? { ...stream, ...withCellChange(stream, change) }
      : stream,
  ),
});

// The schedules' data with a release's values in added columns changed, as shown before it's saved.
export const withReleaseValues = (
  data: ReleaseStreams,
  id: string,
  change: CellChange,
): ReleaseStreams => ({
  ...data,
  streams: data.streams.map((stream) => ({
    ...stream,
    releases: stream.releases.map((release) =>
      release.id === id
        ? { ...release, ...withCellChange(release, change) }
        : release,
    ),
  })),
});

// The columns added to the two tables sent with the schedules.
export const columnsWithReleases = ({
  releaseColumns,
  scheduleColumns,
}: Pick<ReleaseStreams, "releaseColumns" | "scheduleColumns">) => [
  { table: "releases" as const, columns: releaseColumns },
  { table: "schedules" as const, columns: scheduleColumns },
];

// Each stream's, pattern's and release's draft, whatever the view, by its record, for its marks.
export const draftsById = (
  streams: readonly ReleaseStream[],
): ReadonlyMap<string, AnyRecordDraft> =>
  new Map(
    streams.flatMap((stream) =>
      [stream, ...stream.patterns, ...stream.releases].flatMap(
        ({ id, draft }): [string, AnyRecordDraft][] =>
          draft === undefined ? [] : [[id, draft]],
      ),
    ),
  );

// The fields of a release that place it on a timeline.
export const placingFields: readonly string[] = [
  "firstCycle",
  "lastCycle",
  "shipsOn",
];

// The streams as a Draft view shows them, from every stream with its drafts.
export const streamsShown = (
  streams: readonly ReleaseStream[],
  show: Show,
): readonly ReleaseStream[] =>
  show === "live"
    ? liveStreams(streams)
    : show === "drafts"
      ? draftedStreams(streams)
      : streams;

// The streams named, in the order first named, such as by the rows a table shows.
export const inShownOrder = (
  streams: readonly ReleaseStream[],
  ids: readonly string[],
): ReleaseStream[] =>
  [...new Set(ids)].flatMap((id) =>
    streams.filter((stream) => stream.id === id),
  );

// The cycle that starts on a day, by name, or the day itself when the stream has no such cycle.
export function cycleNamed(stream: ReleaseStream, startsOn: string): string {
  return (
    stream.cycles.find((cycle) => cycle.startsOn === startsOn)?.name ?? startsOn
  );
}

// A stream's releases, leaving out those a draft removes, unless the removal was rejected, and those
// whose waiting addition the user's private discard takes back.
export const keptReleases = (stream: Pick<ReleaseStream, "releases">) =>
  keptWhenApplied(stream.releases);

// A stream's patterns, leaving out those a draft removes, unless the removal was rejected, and those
// whose waiting addition the user's private discard takes back.
export const keptPatterns = (
  stream: Pick<ReleaseStream, "patterns">,
): CyclePattern[] => keptWhenApplied(stream.patterns);

// The patterns a change of cycles starts among: the stream's kept patterns but the one changed.
export const otherPatterns = (
  stream: Pick<ReleaseStream, "patterns">,
  pattern: Pick<CyclePattern, "id"> | undefined,
): CyclePattern[] =>
  keptPatterns(stream).filter((other) => other.id !== pattern?.id);

// Whether a release includes the cycle that starts on a day.
export const includesCycle = (
  release: Pick<Release, "firstCycle" | "lastCycle">,
  startsOn: string,
): boolean => release.firstCycle <= startsOn && startsOn <= release.lastCycle;

// The end of a release's last cycle, when it ships unless given another day.
export const lastCycleEnd = (
  stream: ReleaseStream,
  lastCycle: string,
): string | undefined =>
  stream.cycles.find(({ startsOn }) => startsOn === lastCycle)?.endsOn;

// The day a release ships: its own, or the end of its last cycle.
export const releaseDate = (
  stream: ReleaseStream,
  release: { lastCycle: string; shipsOn: string | null },
): string | undefined =>
  release.shipsOn ?? lastCycleEnd(stream, release.lastCycle);

// Whether a release has shipped by a day, having shipped on an earlier one; until then it is to come.
export const hasShipped = (
  stream: ReleaseStream,
  release: { lastCycle: string; shipsOn: string | null },
  day: string,
): boolean => (releaseDate(stream, release) ?? day) < day;

// How far a release's own day is from the end of its last cycle, in words, such as "31 days after
// 26.4 ends", or undefined when it ships when that cycle ends.
export function shipsOffCycle(
  stream: ReleaseStream,
  release: { lastCycle: string; shipsOn: string | null },
): string | undefined {
  const end = lastCycleEnd(stream, release.lastCycle);
  if (release.shipsOn === null || end === undefined) return undefined;
  const days = daysBetween(end, release.shipsOn);
  if (days === 0) return undefined;
  const count = Math.abs(days);
  return `${String(count)} ${count === 1 ? "day" : "days"} ${days > 0 ? "after" : "before"} ${cycleNamed(stream, release.lastCycle)} ends`;
}

// The colour a release with none is shown in: the accent, which the palette leaves out.
export const defaultColour = "sea";

// A release's colour as the theme names it.
export const shownColour = (colour: PaletteColour | null): string =>
  colour ?? defaultColour;

// A colour's name in words, such as "Grape", or "Sea" for a release with none.
export const colourName = (colour: unknown): string =>
  colourWords(shownColour(knownColour(colour)));

// The style that draws a release, and its Ships on marker, in its colour.
export const releaseColourStyle = (
  colour: PaletteColour | null,
): CSSProperties =>
  ({
    "--release-filled": colourVariable(shownColour(colour), "filled"),
  }) as CSSProperties;

// A cycle or release named with its schedule, such as "Platform: 27.1", where nothing around it says
// which schedule it is in.

// A run of cycles in words, from the first's name to the last's, such as "26.1 to 26.2", or the one
// cycle's name.
export const cycleRunWords = (first: string, last: string): string =>
  first === last ? first : `${first} to ${last}`;

// A release's cycles, in words, such as "26.1 to 26.2", or the one cycle's name.
export const releaseCycles = (
  stream: ReleaseStream,
  release: { firstCycle: string; lastCycle: string },
): string =>
  cycleRunWords(
    cycleNamed(stream, release.firstCycle),
    cycleNamed(stream, release.lastCycle),
  );

// How many times each name is in a list of names, none for a name not in it.
export function nameCounts(names: readonly string[]): (name: string) => number {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return (name) => counts.get(name) ?? 0;
}

// What a schedule is called, one and several, wherever a table names its kind.
export const streamNames = {
  one: "schedule",
  noun: "schedules",
} as const;

// How a list of things in schedules names each, given every name in it: by its name, with its
// schedule's before it where another thing in the list has the same name.
export function scheduledNames(
  names: readonly string[],
): (stream: { name: string }, named: { name: string }) => string {
  const uses = nameCounts(names);
  return (stream, { name }) =>
    uses(name) > 1 ? withSchedule(stream, name) : name;
}

// How a list of every release names each.
export const releaseListNames = (streams: readonly ReleaseStream[]) =>
  scheduledNames(
    streams.flatMap(({ releases }) => releases.map(({ name }) => name)),
  );

// How decisions name a stream, a change of its cycles, and a release.
export const recordSubjects = {
  stream: (stream: ReleaseStream) => planSubjects.stream(stream.name),
  pattern: (stream: ReleaseStream, pattern: { startsOn: string }) =>
    planSubjects.pattern(stream.name, pattern.startsOn),
  release: (stream: ReleaseStream, release: { name: string }) =>
    planSubjects.release(release.name, stream.name),
};

// Every stream, pattern, and release, named as decisions name them.
export function recordNodes(streams: readonly ReleaseStream[]): RecordNode[] {
  return streams.flatMap((stream) => [
    recordNode("release-stream", stream, recordSubjects.stream(stream)),
    ...stream.patterns.map((pattern) =>
      recordNode(
        "cycle-pattern",
        pattern,
        recordSubjects.pattern(stream, pattern),
      ),
    ),
    ...stream.releases.map((release) =>
      recordNode("release", release, recordSubjects.release(stream, release)),
    ),
  ]);
}
