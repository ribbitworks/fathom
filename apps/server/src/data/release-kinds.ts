// SPDX-License-Identifier: Apache-2.0

// Release streams, their cycle patterns, their releases and the features that target their cycles,
// as kinds of the plan's records with rules of their own. Part of the data access layer.

import { cyclePatterns, features, releases, releaseStreams } from "@fathom/db";
import {
  changedTogether,
  type ClassAccess,
  cyclesOf,
  dayInWords,
  knownColour,
  type Permission,
  planSubjects,
  projectSubjects,
  type RecordRef,
  unseenRelease,
  withSchedule,
  nameTaken,
} from "@fathom/shared";
import {
  type RecordKind,
  type RecordsState,
  readsKind,
  type Referred,
  shownVersion,
  stateOf,
  versionOf,
} from "./record-state.ts";
import {
  cyclesChanged,
  draftsLeavingCycles,
  draftsOfCycles,
  onCycles,
  patternDrafts,
  releaseFits,
  streamPatterns,
  featureAsCycles,
} from "./stream-cycles.ts";

const nameIn = (state: RecordsState, id: string): string =>
  // A stream is never removed, so what belongs to it always has one.
  String(shownVersion(state, "release-stream", id)?.name);

// Release streams and cycles are seen with features and releases, and with planning configuration.
const featuresOrConfiguration = [
  "features:view",
  "configuration:view",
] as const;

export const streamKind: RecordKind = {
  type: "release-stream",
  table: releaseStreams,
  fields: ["name", "retired", "endsOn"],
  links: {},
  addedColumns: { owner: "release-stream", table: "schedules" },
  unique: [
    {
      field: "name",
      message: nameTaken("schedule"),
    },
  ],
  readWith: featuresOrConfiguration,
  unseenSubject: "a schedule",
  subject: (state, id) => planSubjects.stream(nameIn(state, id)),
  // A stream added goes at the end of the order.
  added: (rows) => ({
    position:
      Math.max(
        0,
        ...[...rows.values()].map(({ position }) => Number(position)),
      ) + 1,
  }),
};

const patternUnseen = "a change of a schedule's cycles";

export const patternKind: RecordKind = {
  type: "cycle-pattern",
  table: cyclePatterns,
  fields: ["streamId", "startsOn", "length", "unit", "naming"],
  links: { streamId: "release-stream" },
  belongsTo: "streamId",
  unique: [
    {
      field: "startsOn",
      within: "streamId",
      message: "This schedule already has cycles that change on that day.",
      heldMessage:
        "This schedule's cycles change on that day until the draft changing them is approved.",
    },
  ],
  readWith: featuresOrConfiguration,
  unseenSubject: patternUnseen,
  subject: (state, id) => {
    const pattern = shownVersion(state, "cycle-pattern", id);
    if (pattern === undefined) return patternUnseen;
    return planSubjects.pattern(
      nameIn(state, String(pattern.streamId)),
      dayInWords(String(pattern.startsOn)),
    );
  },
  // A stream's drafts of its cycles, and of its releases' cycles, are decided together, so a
  // pattern's draft uses the others' in its stream, and the drafts that move its live releases and
  // features to other cycles, or remove one its drafted cycles no longer make.
  alsoUses: (state, id) => {
    const streamId = String(shownVersion(state, "cycle-pattern", id)?.streamId);
    const drafted = streamPatterns(state, streamId).map(
      ({ pattern }) => pattern,
    );
    const moved = onCycles.flatMap(({ type, cycles }) =>
      [...stateOf(state, type).drafts.keys()].flatMap(
        (recordId): RecordRef[] => {
          const liveRecord = stateOf(state, type).live.get(recordId);
          if (liveRecord === undefined) return [];
          const live = cycles(liveRecord);
          const version = versionOf(state, type, recordId);
          const staying =
            version !== undefined && cycles(version).streamId === streamId;
          const bound = staying
            ? cyclesChanged(cycles(version), live)
            : live.streamId === streamId &&
              !releaseFits(cyclesOf(drafted, String(live.lastCycle)), live);
          return bound ? [{ type, id: recordId }] : [];
        },
      ),
    );
    return [
      ...patternDrafts(state, streamId).filter((pattern) => pattern.id !== id),
      ...moved,
    ];
  },
};

export const releaseKind: RecordKind = {
  type: "release",
  table: releases,
  fields: [
    "streamId",
    "name",
    "firstCycle",
    "lastCycle",
    "shipsOn",
    "colour",
    "note",
  ],
  links: { streamId: "release-stream" },
  addedColumns: { owner: "release", table: "releases" },
  belongsTo: "streamId",
  unique: [
    {
      field: "name",
      within: "streamId",
      message: "This schedule already has a release with that name.",
    },
  ],
  // Releases themselves are seen with features, not with planning configuration, as Roles sets out.
  readWith: ["features:view"],
  unseenSubject: unseenRelease,
  subject: (state, id) => {
    const release = shownVersion(state, "release", id);
    return planSubjects.release(
      String(release?.name),
      nameIn(state, String(release?.streamId)),
    );
  },
  // A release drafted onto other cycles, or onto cycles only the stream's drafted patterns make,
  // uses those patterns' drafts.
  alsoUses: (state, id) => {
    const release = versionOf(state, "release", id);
    if (release === undefined) return [];
    return draftsOfCycles(
      state,
      release,
      stateOf(state, "release").live.get(id),
    );
  },
  approvedAfter: (state, id) => {
    const release = versionOf(state, "release", id);
    return release === undefined ? [] : draftsLeavingCycles(state, id, release);
  },
};

// Who reads projects.
export const projectReaders: readonly Permission[] = ["plan:view"];

// A feature's name as a role is told it, or only its kind to a role that doesn't read features.
export const featureNaming = (
  state: RecordsState,
  id: string,
  access: ClassAccess,
): { name: string } | { unseen: string } =>
  readsKind(featureKind, access)
    ? { name: featureCalled(state, id) }
    : { unseen: featureKind.unseenSubject };

// A release as named beside records of other kinds, with its stream, such as Platform: Harbor 1.
export const releaseCalled = (state: RecordsState, id: string): string => {
  const release = shownVersion(state, "release", id);
  return withSchedule(
    { name: nameIn(state, String(release?.streamId)) },
    String(release?.name),
  );
};

export const featureCalled = (state: RecordsState, id: string): string =>
  String(shownVersion(state, "feature", id)?.name);

export const projectSubject = (state: RecordsState, id: string): string =>
  projectSubjects.project(String(shownVersion(state, "project", id)?.name));

// The lists and feature team a feature's or an activity's planning fields name.
export const planningRefers = {
  featureTeamId: "feature-team",
  statusId: "choice",
  priorityId: "choice",
  sizeId: "choice",
  riskId: "choice",
} as const satisfies Readonly<Record<string, Referred>>;

// A feature or an activity approved is given the colour its draft kept beside its fields, as no
// draft changes a colour.
export const planningAdded: NonNullable<RecordKind["added"]> = (
  _rows,
  version,
) => ({
  colour: knownColour(version.colour),
});

// A feature's stream is the one it starts or ends in, so neither cycle's stream can be removed.
export const featureKind: RecordKind = {
  type: "feature",
  table: features,
  fields: [
    "name",
    "statusId",
    "priorityId",
    "sizeId",
    "riskId",
    "neededBy",
    "customerIds",
    "startStreamId",
    "startCycle",
    "targetStreamId",
    "targetCycle",
    "estimateHours",
    "featureTeamId",
    "description",
    "note",
  ],
  links: {
    startStreamId: "release-stream",
    targetStreamId: "release-stream",
    customerIds: "customer",
  },
  refers: planningRefers,
  added: planningAdded,
  addedColumns: { owner: "feature", table: "features" },
  changedTogether: changedTogether.feature,
  unique: [{ field: "name", message: nameTaken("feature") }],
  readWith: ["features:view"],
  unseenSubject: "a feature",
  // Asked only once a role reads features, so named in full.
  subject: (state, id) => projectSubjects.feature(featureCalled(state, id)),
  // A feature drafted onto another cycle, or onto one only the stream's drafted patterns make, uses
  // those patterns' drafts, as a release does.
  alsoUses: (state, id) => {
    const feature = versionOf(state, "feature", id);
    if (feature === undefined || featureAsCycles(feature).streamId === null) {
      return [];
    }
    const live = stateOf(state, "feature").live.get(id);
    return draftsOfCycles(
      state,
      featureAsCycles(feature),
      live === undefined ? undefined : featureAsCycles(live),
    );
  },
};

export const releaseKinds = [streamKind, patternKind, releaseKind] as const;
