// SPDX-License-Identifier: Apache-2.0

// Release streams, their cycle patterns and their releases: reading them as the viewer sees them,
// and drafting changes to them. Part of the data access layer; the caller checks the actor's
// permissions.

import type { Database, Reader } from "@fathom/db";
import type {
  CycleLengthRequest,
  ColumnValuesRequest,
  CyclePatternRequest,
  ReleaseAdding,
  ReleaseRequest,
  ReleaseStream,
  ReleaseStreamAdding,
  ReleaseStreams,
  RecordType,
} from "@fathom/shared";
import { seesColumnTable } from "@fathom/shared";
import { randomUUID } from "node:crypto";
import type { Actor } from "../access.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import type { Saved, Transaction } from "./changes.ts";
import { readColumnsState } from "./column-state.ts";
import { cycleLengthChange } from "./cycle-length-change.ts";
import type { Recorded } from "./draft-records.ts";
import { addedOnly, type RecordsState } from "./record-state.ts";
import {
  changeableRecord,
  notAddedYet,
  drafting,
  saveRecordDraft,
  saveRecordDrafts,
} from "./record-drafting.ts";
import { discardRecordAtOnce } from "./discard-at-once.ts";
import { everything } from "./draft-makers.ts";
import {
  columnReads,
  columnValuesAsked,
  readsChanging,
} from "./planning-records.ts";
import { columnsOutOf, noColumns } from "./project-reads.ts";
import { readRecordMakers } from "./record-makers.ts";
import { releaseKinds } from "./release-kinds.ts";
import {
  keptNote,
  readDraftsAgain,
  readRecordsState,
  recordKinds,
} from "./records.ts";
import { streamAsSeen, streamOut, streamsOut } from "./release-stream-view.ts";
import { readToday } from "./settings.ts";
import { fieldOfValue } from "./values.ts";

// The makers of the drafts of streams, patterns and releases, the only records a stream shows.
const streamMakers = (reader: Reader, state: RecordsState, viewer: Actor) =>
  readRecordMakers(reader, state, viewer, everything, releaseKinds);

export type StreamRecords = Omit<
  ReleaseStreams,
  "canEditStreams" | "canEditReleases"
>;

// Every stream as the viewer sees it, with its patterns, cycles, and releases, and the columns added
// to Schedules, and to Releases for those who see releases.
export async function readReleaseStreams(
  database: Database,
  viewer: Actor,
): Promise<StreamRecords> {
  // Read as of one moment, so an approval saved meanwhile is seen whole or not at all.
  return database.transaction(
    async (transaction) => {
      const state = await readRecordsState(
        transaction,
        viewer.user.id,
        recordKinds,
        { shown: true },
      );
      const columnsOf = columnsOutOf(
        transaction,
        viewer,
        await readColumnsState(transaction, viewer.user.id),
      );
      return {
        streams: streamsOut(
          state,
          await streamMakers(transaction, state, viewer),
          await readToday(transaction),
        ).map(streamAsSeen(viewer)),
        releaseColumns: seesColumnTable(viewer.permissions, "releases")
          ? await columnsOf("releases")
          : noColumns,
        scheduleColumns: await columnsOf("schedules"),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

// Runs a change to a stream or what belongs to it, and answers with the stream as the editor now
// sees it. The change writes only drafts, since the answer reads only them again.
async function changingStream(
  database: Database,
  editor: Actor,
  streamId: string,
  change: (
    transaction: Transaction,
    state: RecordsState,
  ) => Promise<string | null>,
): Promise<Saved<ReleaseStream>> {
  return drafting(database, editor.user.id, async (transaction, state) => {
    const changeSetId = await change(transaction, state);
    const now = await readDraftsAgain(
      transaction,
      editor.user.id,
      state,
      recordKinds,
      { shown: true },
    );
    return {
      result: streamAsSeen(editor)(
        streamOut(
          now,
          await streamMakers(transaction, now, editor),
          streamId,
          await readToday(transaction),
        ),
      ),
      changeSetId,
    };
  });
}

// A schedule's or release's values in added columns, as a request makes them, from the version shown
// of the record it changes, if any.
async function valuesAsked(
  transaction: Transaction,
  maker: Actor,
  table: "releases" | "schedules",
  request: ColumnValuesRequest,
  changing?: {
    state: RecordsState;
    type: RecordType;
    id: string;
    current: Recorded;
  },
): Promise<Recorded> {
  const reads = await columnReads(transaction, maker, table, [request]);
  if (changing === undefined) {
    return columnValuesAsked(reads, request, undefined, undefined);
  }
  const { state, type, id, current } = changing;
  return columnValuesAsked(
    readsChanging(reads, state, type, id),
    request,
    current,
    current,
  );
}

// A record with its values in added columns replaced by those given, kept as it is otherwise.
export const withValues = (record: Recorded, values: Recorded): Recorded => ({
  ...Object.fromEntries(
    Object.entries(record).filter(([field]) => fieldOfValue(field) === null),
  ),
  ...values,
});

// Drafts a schedule, which keeps going until given a last day.
export async function createStream(
  database: Database,
  maker: Actor,
  request: ReleaseStreamAdding,
): Promise<Saved<ReleaseStream>> {
  const id = randomUUID();
  return changingStream(database, maker, id, async (transaction, state) =>
    saveRecordDraft(transaction, maker, state, "release-stream", id, {
      ...(await valuesAsked(transaction, maker, "schedules", request)),
      name: request.name,
      retired: false,
      endsOn: null,
    }),
  );
}

export async function updateStream(
  database: Database,
  maker: Actor,
  id: string,
  change: Partial<{ name: string; retired: boolean; endsOn: string | null }>,
): Promise<Saved<ReleaseStream>> {
  return changingStream(database, maker, id, (transaction, state) => {
    const stream = changeableRecord(state, "release-stream", id);
    if (
      change.retired !== undefined &&
      addedOnly(state, "release-stream", id)
    ) {
      throw notAddedYet("schedule");
    }
    return saveRecordDraft(transaction, maker, state, "release-stream", id, {
      ...stream,
      ...change,
    });
  });
}

// Drafts a schedule's values in added columns, each column named replaced.
export async function changeStreamValues(
  database: Database,
  maker: Actor,
  id: string,
  request: ColumnValuesRequest,
): Promise<Saved<ReleaseStream>> {
  return changingStream(database, maker, id, async (transaction, state) => {
    const stream = changeableRecord(state, "release-stream", id);
    return saveRecordDraft(
      transaction,
      maker,
      state,
      "release-stream",
      id,
      withValues(
        stream,
        await valuesAsked(transaction, maker, "schedules", request, {
          state,
          type: "release-stream",
          id,
          current: stream,
        }),
      ),
    );
  });
}

// Drafts a schedule's last day, or null to keep going.
export const setStreamEnd = (
  database: Database,
  maker: Actor,
  id: string,
  endsOn: string | null,
): Promise<Saved<ReleaseStream>> =>
  updateStream(database, maker, id, { endsOn });

const offSchedule = {
  "cycle-pattern": "Those cycles aren't on this schedule.",
  release: "That release isn't on this schedule.",
};

// A record of a stream to change, refusing one that is not in the stream.
function inStreamRecord(
  state: RecordsState,
  type: keyof typeof offSchedule,
  streamId: string,
  id: string,
): Recorded {
  const record = changeableRecord(state, type, id);
  if (record.streamId !== streamId) {
    // The type is always one of the stream's own kinds.
    // eslint-disable-next-line security/detect-object-injection
    throw new NotFoundError(offSchedule[type]);
  }
  return record;
}

export const patternRecord = (
  streamId: string,
  request: CyclePatternRequest,
) => ({
  streamId,
  startsOn: request.startsOn,
  length: request.length,
  unit: request.unit,
  naming: request.naming,
});

export const releaseRecord = (streamId: string, request: ReleaseRequest) => ({
  streamId,
  name: request.name,
  firstCycle: request.firstCycle,
  lastCycle: request.lastCycle,
  shipsOn: request.shipsOn,
  colour: request.colour,
});

// A pattern or release as changed, keeping what the request does not hold, such as a release's note.
export const changedInStream = (
  kept: Recorded,
  changed: Recorded,
): Recorded => ({ ...kept, ...changed });

// A release with the note given, kept as it is otherwise.
export const notedRelease = (
  release: Recorded,
  note: string | null,
): Recorded => ({ ...release, note });

// Drafts adding a pattern or release to a stream.
export async function addToStream(
  database: Database,
  maker: Actor,
  streamId: string,
  added:
    | { type: "cycle-pattern"; request: CyclePatternRequest }
    | { type: "release"; request: ReleaseAdding },
): Promise<Saved<ReleaseStream>> {
  // Saving refuses a stream that does not exist, as it does any link to a record.
  return changingStream(
    database,
    maker,
    streamId,
    async (transaction, state) => {
      const record =
        added.type === "cycle-pattern"
          ? patternRecord(streamId, added.request)
          : {
              ...(await valuesAsked(
                transaction,
                maker,
                "releases",
                added.request,
              )),
              ...releaseRecord(streamId, added.request),
            };
      return saveRecordDraft(
        transaction,
        maker,
        state,
        added.type,
        randomUUID(),
        record,
      );
    },
  );
}

// Drafts a change to a pattern or release of a stream, keeping what the request does not hold, such
// as a release's note.
export async function changeInStream(
  database: Database,
  maker: Actor,
  streamId: string,
  id: string,
  changed:
    | { type: "cycle-pattern"; request: CyclePatternRequest }
    | { type: "release"; request: ReleaseRequest },
): Promise<Saved<ReleaseStream>> {
  return changingStream(database, maker, streamId, (transaction, state) => {
    const kept = inStreamRecord(state, changed.type, streamId, id);
    const record =
      changed.type === "cycle-pattern"
        ? patternRecord(streamId, changed.request)
        : releaseRecord(streamId, changed.request);
    return saveRecordDraft(
      transaction,
      maker,
      state,
      changed.type,
      id,
      changedInStream(kept, record),
    );
  });
}

// Drafts a release's note, kept exactly as sent, or removed when empty. A note holding anything
// notes do not allow is refused rather than cleaned, so what is kept is what the editor showed.
export async function changeReleaseNote(
  database: Database,
  maker: Actor,
  streamId: string,
  id: string,
  note: string | null,
): Promise<Saved<ReleaseStream>> {
  const kept = keptNote(note);
  return changingStream(database, maker, streamId, (transaction, state) => {
    const release = inStreamRecord(state, "release", streamId, id);
    return saveRecordDraft(
      transaction,
      maker,
      state,
      "release",
      id,
      notedRelease(release, kept),
    );
  });
}

// Drafts a release's values in added columns, each column named replaced.
export async function changeReleaseValues(
  database: Database,
  maker: Actor,
  streamId: string,
  id: string,
  request: ColumnValuesRequest,
): Promise<Saved<ReleaseStream>> {
  return changingStream(
    database,
    maker,
    streamId,
    async (transaction, state) => {
      const release = inStreamRecord(state, "release", streamId, id);
      return saveRecordDraft(
        transaction,
        maker,
        state,
        "release",
        id,
        withValues(
          release,
          await valuesAsked(transaction, maker, "releases", request, {
            state,
            type: "release",
            id,
            current: release,
          }),
        ),
      );
    },
  );
}

// Drafts removing a pattern or release of a stream; removing one only drafted to be added discards
// its draft, as records.ts discards drafts.
export async function removeFromStream(
  database: Database,
  maker: Actor,
  streamId: string,
  type: "cycle-pattern" | "release",
  id: string,
): Promise<string | null> {
  const discards = await drafting(
    database,
    maker.user.id,
    (_transaction, state) => {
      inStreamRecord(state, type, streamId, id);
      return Promise.resolve(addedOnly(state, type, id));
    },
  );
  if (discards) {
    return discardRecordAtOnce(database, maker, type, id);
  }
  return (
    await changingStream(database, maker, streamId, (transaction, state) => {
      inStreamRecord(state, type, streamId, id);
      return saveRecordDraft(transaction, maker, state, type, id, undefined);
    })
  ).changeSetId;
}

// Drafts one cycle's new length, with the patterns that give it, and the releases and features on
// cycles that move, moved with them, all in one change set.
export async function changeCycleLength(
  database: Database,
  maker: Actor,
  streamId: string,
  startsOn: string,
  request: CycleLengthRequest,
): Promise<Saved<ReleaseStream>> {
  return changingStream(
    database,
    maker,
    streamId,
    async (transaction, state) => {
      changeableRecord(state, "release-stream", streamId);
      const change = cycleLengthChange(state, streamId, startsOn, request, {
        today: await readToday(transaction),
        permissions: maker.permissions,
        newId: randomUUID,
      });
      if ("missing" in change) throw new NotFoundError(change.missing);
      if ("refusal" in change) throw new ConflictError(change.refusal);
      return saveRecordDrafts(transaction, maker, state, change.drafts);
    },
  );
}
