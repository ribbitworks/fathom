// SPDX-License-Identifier: Apache-2.0

// Tests for release streams through the server's API, with its answers simulated: where each change
// is sent and what it says, and how streams, their cycles, and their releases are named and dated.

import type { RecordRef } from "@fathom/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createStream,
  cycleNamed,
  discardRecordDraft,
  draftedStreams,
  hasShipped,
  keptPatterns,
  keptReleases,
  lastCycleEnd,
  lengthChangeOf,
  liveStreams,
  markedDraft,
  otherPatterns,
  plannedOnStream,
  releaseRowFields,
  slotDraft,
  streamRowFields,
  recordNodes,
  releaseCycles,
  releaseListNames,
  releaseDate,
  removeFromStream,
  renameStream,
  resubmitRecordDraft,
  savePattern,
  saveRelease,
  saveReleaseNote,
  setStreamRetired,
  setStreamEnd,
  shipsOffCycle,
  cycleRunWords,
  discardNamed,
  withDraftDiscarded,
} from "./releases.ts";
import {
  fictionalPattern,
  fictionalRelease,
  fictionalStream,
  streamId,
} from "./test-releases.ts";
import {
  featureDraft,
  fictionalFeature,
  noPlanColumns,
  recordDraft,
  serverAnswers,
} from "./test-support.tsx";

const changeSetId = "00000000-0000-4000-8000-000000000001";
const stream = fictionalStream();
const streamPath = `/api/release-streams/${streamId}`;
const patternId = fictionalPattern().id;
const releaseId = fictionalRelease().id;

afterEach(() => {
  vi.unstubAllGlobals();
});

// Answers one request with the stream saved, and gives what was sent.
async function sent(
  key: string,
  send: () => Promise<unknown>,
): Promise<{ answer: unknown; body: unknown }> {
  const fetch = serverAnswers({
    [key]: () => Response.json({ stream, changeSetId }),
  });
  const answer = await send();
  const init = fetch.mock.calls[0]?.[1];
  return { answer, body: JSON.parse(init?.body as string) as unknown };
}

describe("changes to release streams sent to the server", () => {
  it("adds a stream by its name", async () => {
    expect(
      await sent("POST /api/release-streams", () =>
        createStream({ name: "Fictional Minors" }),
      ),
    ).toEqual({
      answer: { stream, changeSetId },
      body: { name: "Fictional Minors" },
    });
  });

  it("renames a stream", async () => {
    expect(
      (
        await sent(`PUT ${streamPath}`, () =>
          renameStream(streamId, "Fictional Minors"),
        )
      ).body,
    ).toEqual({ name: "Fictional Minors" });
  });

  it("retires or restores a stream", async () => {
    expect(
      (
        await sent(`PUT ${streamPath}/retired`, () =>
          setStreamRetired(streamId, true),
        )
      ).body,
    ).toEqual({ retired: true });
  });

  it("changes the day a schedule ends", async () => {
    expect(
      (
        await sent(`PUT ${streamPath}/ends-on`, () =>
          setStreamEnd(streamId, "2027-12-31"),
        )
      ).body,
    ).toEqual({ endsOn: "2027-12-31" });
  });

  const pattern = {
    startsOn: "2027-01-01",
    length: 2,
    unit: "weeks" as const,
    naming: "{#}",
  };

  it("adds a change of cycles to a stream", async () => {
    expect(
      (
        await sent(`POST ${streamPath}/patterns`, () =>
          savePattern(streamId, pattern),
        )
      ).body,
    ).toEqual(pattern);
  });

  it("changes a change of cycles by its id", async () => {
    expect(
      (
        await sent(`PUT ${streamPath}/patterns/${patternId}`, () =>
          savePattern(streamId, pattern, patternId),
        )
      ).body,
    ).toEqual(pattern);
  });

  const release = {
    name: "Fictional Two",
    firstCycle: "2027-04-01",
    lastCycle: "2027-07-01",
    shipsOn: null,
    colour: "grape" as const,
  };

  it("adds a release to a stream", async () => {
    expect(
      (
        await sent(`POST ${streamPath}/releases`, () =>
          saveRelease(streamId, release),
        )
      ).body,
    ).toEqual(release);
  });

  it("changes a release by its id", async () => {
    expect(
      (
        await sent(`PUT ${streamPath}/releases/${releaseId}`, () =>
          saveRelease(streamId, release, releaseId),
        )
      ).body,
    ).toEqual(release);
  });
});

describe("a release's note sent to the server", () => {
  it("drafts the note typed", async () => {
    expect(
      (
        await sent(`PUT ${streamPath}/releases/${releaseId}/note`, () =>
          saveReleaseNote(streamId, releaseId, "Fictional words"),
        )
      ).body,
    ).toEqual({ note: "Fictional words" });
  });

  it("drafts removing the note once it is emptied", async () => {
    expect(
      (
        await sent(`PUT ${streamPath}/releases/${releaseId}/note`, () =>
          saveReleaseNote(streamId, releaseId, ""),
        )
      ).body,
    ).toEqual({ note: null });
  });
});

describe("removing from release streams and handling drafts", () => {
  it("removes a release from a stream, giving the change set", async () => {
    const fetch = serverAnswers({
      [`DELETE ${streamPath}/releases/${releaseId}`]: () =>
        Response.json({ changeSetId }),
    });
    expect(await removeFromStream(streamId, "releases", releaseId)).toBe(
      changeSetId,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("discards a record's draft", async () => {
    serverAnswers({
      [`DELETE /api/records/release/${releaseId}/draft`]: () =>
        Response.json({ changeSetId: null }),
    });
    expect(
      await discardRecordDraft({ type: "release", id: releaseId }),
    ).toEqual({ changeSetId: null });
  });

  it("sends a rejected draft for approval again", async () => {
    serverAnswers({
      [`DELETE /api/records/cycle-pattern/${patternId}/draft/rejection`]: () =>
        Response.json({ changeSetId }),
    });
    expect(
      await resubmitRecordDraft({ type: "cycle-pattern", id: patternId }),
    ).toEqual({ changeSetId });
  });
});

describe("cycles and releases by name and day", () => {
  it("names a cycle by the day it starts", () => {
    expect(cycleNamed(stream, "2027-04-01")).toBe("27.2");
  });

  it("gives the day itself when no cycle starts on it", () => {
    expect(cycleNamed(stream, "2031-01-01")).toBe("2031-01-01");
  });

  it("ships a release at the end of its last cycle unless given a day", () => {
    expect(
      releaseDate(stream, { lastCycle: "2027-04-01", shipsOn: null }),
    ).toBe("2027-06-30");
  });

  it("ships a release on its own day when it has one", () => {
    expect(
      releaseDate(stream, { lastCycle: "2027-04-01", shipsOn: "2027-05-15" }),
    ).toBe("2027-05-15");
  });

  it("says how many days after its last cycle ends a release ships", () => {
    expect(
      shipsOffCycle(stream, { lastCycle: "2027-04-01", shipsOn: "2027-07-31" }),
    ).toBe("31 days after 27.2 ends");
  });

  it("says a release ships a day before its last cycle ends", () => {
    expect(
      shipsOffCycle(stream, { lastCycle: "2027-04-01", shipsOn: "2027-06-29" }),
    ).toBe("1 day before 27.2 ends");
  });

  it("says nothing of a release that ships when its last cycle ends", () => {
    expect(
      [null, "2027-06-30"].map((shipsOn) =>
        shipsOffCycle(stream, { lastCycle: "2027-04-01", shipsOn }),
      ),
    ).toEqual([undefined, undefined]);
  });

  it("says nothing of a release whose last cycle the stream does not have", () => {
    expect(
      shipsOffCycle(stream, { lastCycle: "2031-01-01", shipsOn: "2031-02-01" }),
    ).toBeUndefined();
  });

  it("knows no end for a last cycle the stream does not have", () => {
    expect(lastCycleEnd(stream, "2031-01-01")).toBeUndefined();
  });

  it("has shipped a release only once the day it ships has passed", () => {
    const shipping = { lastCycle: "2027-01-01", shipsOn: null };
    expect(
      ["2027-03-31", "2027-04-01"].map((day) =>
        hasShipped(stream, shipping, day),
      ),
    ).toEqual([false, true]);
  });

  it("has not shipped a release whose last cycle the stream does not have", () => {
    expect(
      hasShipped(
        stream,
        { lastCycle: "2031-01-01", shipsOn: null },
        "2032-01-01",
      ),
    ).toBe(false);
  });

  it("names a release's cycles from first to last, or its one cycle", () => {
    expect([
      releaseCycles(stream, {
        firstCycle: "2027-01-01",
        lastCycle: "2027-04-01",
      }),
      releaseCycles(stream, {
        firstCycle: "2027-01-01",
        lastCycle: "2027-01-01",
      }),
    ]).toEqual(["27.1 to 27.2", "27.1"]);
  });

  it("words a run of cycles from first to last, or the one", () => {
    expect([
      cycleRunWords("27.1", "27.3"),
      cycleRunWords("27.1", "27.1"),
    ]).toEqual(["27.1 to 27.3", "27.1"]);
  });

  it("names a release in a list with its schedule only where another of every release shares its name", () => {
    const minors = fictionalStream({
      id: "s2",
      name: "Fictional Minors",
      releases: [
        fictionalRelease({ id: "r2" }),
        fictionalRelease({ id: "r3", name: "Fictional Lone" }),
      ],
    });
    const named = releaseListNames(
      [stream, minors].map((each) =>
        each.id === "s2" ? each : { ...each, releases: [fictionalRelease()] },
      ),
    );
    expect([
      named(minors, { name: "Fictional One" }),
      named(minors, { name: "Fictional Lone" }),
      named(minors, { name: "Fictional Unlisted" }),
    ]).toEqual([
      "Fictional Minors: Fictional One",
      "Fictional Lone",
      "Fictional Unlisted",
    ]);
  });
});

describe("what is planned on a stream's cycles", () => {
  it("holds its releases and features, leaving out other streams' features and those drafted to be removed, unless the removal was rejected", () => {
    const releasing = fictionalStream({
      releases: [
        fictionalRelease({ name: "Fictional Kept", lastCycle: "2027-04-01" }),
        fictionalRelease({
          name: "Fictional Gone",
          draft: recordDraft({ action: "deleted" }),
        }),
      ],
    });
    const targeting = (name: string, more = {}) =>
      fictionalFeature({
        name,
        targetStreamId: streamId,
        targetCycle: "2027-07-01",
        ...more,
      });
    expect(
      plannedOnStream(releasing, [
        targeting("Fictional Targeting"),
        targeting("Fictional Elsewhere", { targetStreamId: "other" }),
        targeting("Fictional Removed", {
          draft: featureDraft({ action: "deleted" }),
        }),
        targeting("Fictional Rejected", {
          draft: featureDraft({ action: "deleted", state: "rejected" }),
        }),
        fictionalFeature({ name: "Fictional Later" }),
      ]),
    ).toEqual([
      { type: "release", name: "Fictional Kept", lastCycle: "2027-04-01" },
      {
        type: "feature",
        name: "Fictional Targeting",
        lastCycle: "2027-07-01",
      },
      {
        type: "feature",
        name: "Fictional Rejected",
        lastCycle: "2027-07-01",
      },
    ]);
  });
});

describe("what stays once drafts are applied", () => {
  const removal = recordDraft({ action: "deleted" });
  const rejectedRemoval = recordDraft({ action: "deleted", state: "rejected" });
  const later = fictionalPattern({ id: "p2", startsOn: "2027-07-01" });
  const ids = (records: readonly { id: string }[]) =>
    records.map(({ id }) => id);

  it("leaves out a pattern drafted to be removed, but keeps one whose removal was rejected", () => {
    // Given a pattern drafted to be removed and one whose removal was rejected
    const changing = fictionalStream({
      patterns: [
        fictionalPattern(),
        { ...later, draft: removal },
        fictionalPattern({
          id: "p3",
          startsOn: "2028-01-01",
          draft: rejectedRemoval,
        }),
      ],
    });

    // When the patterns that stay are taken
    const kept = keptPatterns(changing);

    // Then only the removal waiting for approval leaves its pattern out
    expect(ids(kept)).toEqual([patternId, "p3"]);
  });

  it("leaves out a release drafted to be removed, but keeps one whose removal was rejected", () => {
    // Given a release drafted to be removed and one whose removal was rejected
    const releasing = fictionalStream({
      releases: [
        fictionalRelease({ id: "r1", draft: removal }),
        fictionalRelease({ id: "r2", draft: rejectedRemoval }),
      ],
    });

    // When the releases that stay are taken
    const kept = keptReleases(releasing);

    // Then only the removal waiting for approval leaves its release out
    expect(ids(kept)).toEqual(["r2"]);
  });

  it("gives a pattern's others, those drafted to be removed left out and those whose removal was rejected kept", () => {
    // Given a stream whose other patterns are one drafted to be removed and one whose removal was rejected
    const changing = fictionalStream({
      patterns: [
        fictionalPattern({ draft: rejectedRemoval }),
        { ...later, draft: removal },
        fictionalPattern({ id: "p3", startsOn: "2028-01-01" }),
      ],
    });

    // When the patterns other than the last are taken, and those of a pattern not yet made
    const others = [
      otherPatterns(changing, fictionalPattern({ id: "p3" })),
      otherPatterns(changing, undefined),
    ];

    // Then the rejected removal's pattern is among them
    expect(others.map(ids)).toEqual([[patternId], [patternId, "p3"]]);
  });
});

describe("a new length for one cycle", () => {
  const twoMonths = { length: 2, later: "move" } as const;
  const rejectedRemoval = recordDraft({ action: "deleted", state: "rejected" });

  it("counts a pattern whose removal was rejected, which still makes the cycles", () => {
    // Given a stream whose one pattern's removal was rejected
    const rejecting = fictionalStream({
      patterns: [fictionalPattern({ draft: rejectedRemoval })],
    });

    // When its second cycle is given two months
    const { cycles, problem } = lengthChangeOf(
      rejecting,
      "2027-04-01",
      twoMonths,
      [],
    );

    // Then the cycles are made from that pattern
    expect([problem, cycles[0]?.endsOn]).toEqual([undefined, "2027-05-31"]);
  });

  it("refuses rewriting a pattern whose removal was rejected, as the server does", () => {
    // Given a stream whose one pattern's removal was rejected
    const rejecting = fictionalStream({
      patterns: [fictionalPattern({ draft: rejectedRemoval })],
    });

    // When its first cycle is given two months, keeping the next cycle's end
    const { problem } = lengthChangeOf(
      rejecting,
      "2027-01-01",
      { length: 2, later: "keep" },
      [],
    );

    // Then the change is refused
    expect(problem).toBe(
      "These cycles are drafted to be removed; discard that draft to change them.",
    );
  });

  it("refuses moving a release whose removal was rejected, naming it, as the server does", () => {
    // Given a release on a later cycle whose removal was rejected
    const releasing = fictionalStream({
      releases: [
        fictionalRelease({
          name: "Fictional Rejected",
          firstCycle: "2027-07-01",
          lastCycle: "2027-07-01",
          draft: rejectedRemoval,
        }),
      ],
    });

    // When the cycle before it is given two months
    const { moved, problem } = lengthChangeOf(
      releasing,
      "2027-04-01",
      twoMonths,
      ["features:view"],
    );

    // Then the change is refused, naming the release, and nothing moves
    expect([problem, moved.releases]).toEqual([
      "The release Fictional Rejected is drafted to be removed; discard that draft to move it.",
      [],
    ]);
  });

  it("refuses moving a feature whose removal was rejected, naming it", () => {
    // Given a feature on a later cycle whose removal was rejected
    const rejected = fictionalFeature({
      name: "Fictional Rejected Feature",
      targetStreamId: streamId,
      targetCycle: "2027-07-01",
      draft: featureDraft({ action: "deleted", state: "rejected" }),
    });

    // When the cycle before it is given two months
    const { problem } = lengthChangeOf(
      fictionalStream(),
      "2027-04-01",
      twoMonths,
      ["features:view"],
      [rejected],
    );

    // Then the change is refused, naming the feature
    expect(problem).toBe(
      "The feature Fictional Rejected Feature is drafted to be removed; discard that draft to move it.",
    );
  });
});

describe("the records of release streams", () => {
  it("names every stream, change of cycles, and release as the Drafts page does", () => {
    const draft = recordDraft({ action: "created" });
    const nodes = recordNodes([
      fictionalStream({
        draft,
        releases: [fictionalRelease()],
      }),
    ]);
    expect(nodes).toEqual([
      {
        ref: { type: "release-stream", id: streamId },
        subject: "the schedule Fictional Majors",
        draft,
        values: {},
      },
      {
        ref: { type: "cycle-pattern", id: patternId },
        subject: "the cycles of Fictional Majors from Jan 1, 2027",
        draft: undefined,
      },
      {
        ref: { type: "release", id: releaseId },
        subject: "the release Fictional One in Fictional Majors",
        draft: undefined,
        values: {},
      },
    ]);
  });
});

describe("streams as each Draft view shows them", () => {
  const renamed = fictionalRelease({
    id: "release-renamed",
    name: "Fictional 2 LTS",
    draft: recordDraft({ changed: ["name"], live: { name: "Fictional 2" } }),
  });
  const added = fictionalRelease({
    id: "release-added",
    name: "Fictional 4",
    draft: recordDraft({ action: "created", unpublished: true }),
  });
  const removed = fictionalRelease({
    id: "release-removed",
    name: "Fictional 1",
    draft: recordDraft({ action: "deleted" }),
  });
  const refused = fictionalRelease({
    id: "release-refused",
    name: "Fictional 3 Teal",
    draft: recordDraft({
      state: "rejected",
      changed: ["name"],
      live: { name: "Fictional 3" },
    }),
  });
  const liveCycles = stream.cycles.slice(0, 2);
  const drafted = fictionalStream({
    name: "Fictional Majors Renamed",
    draft: recordDraft({
      changed: ["name"],
      live: { name: "Fictional Majors" },
    }),
    liveCycles,
    releases: [renamed, added, removed, refused],
  });

  it("shows every stream, release and cycle as it is live, live only", () => {
    const [live] = liveStreams([drafted]);
    expect(live?.name).toBe("Fictional Majors");
    expect(live).not.toHaveProperty("draft");
    expect(live?.cycles).toEqual(liveCycles);
    expect(live?.releases.map(({ name }) => name)).toEqual([
      "Fictional 2",
      "Fictional 1",
      "Fictional 3",
    ]);
  });

  it("keeps a stream's cycles when no draft changes them, live only", () => {
    const [live] = liveStreams([fictionalStream()]);
    expect(live?.cycles).toEqual(stream.cycles);
  });

  it("takes back rejected drafts and leaves out removals, with the drafts applied", () => {
    const [shown] = draftedStreams([drafted]);
    expect(shown?.name).toBe("Fictional Majors Renamed");
    expect(shown?.releases.map(({ name }) => name)).toEqual([
      "Fictional 2 LTS",
      "Fictional 4",
      "Fictional 3",
    ]);
  });

  it("leaves out a stream drafted to be removed, with the drafts applied", () => {
    expect(
      draftedStreams([
        fictionalStream({ draft: recordDraft({ action: "deleted" }) }),
      ]),
    ).toEqual([]);
  });
});

describe("streams once a draft is discarded, before the server answers", () => {
  const renamed = fictionalRelease({
    id: "release-renamed",
    name: "Fictional 2 LTS",
    draft: recordDraft({ changed: ["name"], live: { name: "Fictional 2" } }),
  });
  const added = fictionalRelease({
    id: "release-added",
    name: "Fictional 4",
    draft: recordDraft({ action: "created", unpublished: true }),
  });
  const lengthened = fictionalPattern({
    length: 4,
    draft: recordDraft({ changed: ["length"], live: { length: 3 } }),
  });
  const drafted = fictionalStream({
    name: "Fictional Majors Renamed",
    draft: recordDraft({
      changed: ["name"],
      live: { name: "Fictional Majors" },
    }),
    patterns: [lengthened],
    releases: [renamed, added],
  });
  // Holds none of the records discarded, so it stays the same object.
  const other = fictionalStream({
    id: "stream-other",
    name: "Fictional Minors",
    patterns: [],
  });
  const data = {
    streams: [drafted, other],
    releaseColumns: noPlanColumns,
    scheduleColumns: noPlanColumns,
    canEditStreams: true,
    canEditReleases: true,
  };
  const discarded = (type: RecordRef["type"], id: string) =>
    withDraftDiscarded(data, { type, id }).streams;

  it("names a discard by the record's name, or its schedule's for cycles, saying adding where it goes", () => {
    const named = (type: RecordRef["type"], id: string) =>
      discardNamed(data, { type, id });
    expect([
      named("release", renamed.id),
      named("release", added.id),
      named("release-stream", drafted.id),
      named("cycle-pattern", lengthened.id),
      named("release", "release-unknown"),
    ]).toEqual([
      { name: "Fictional 2 LTS", adding: false },
      { name: "Fictional 4", adding: true },
      { name: "Fictional Majors Renamed", adding: false },
      { name: "Fictional Majors Renamed", adding: false },
      { subject: "the draft" },
    ]);
  });

  it("shows a release as it is live once discarded, keeping the rest", () => {
    const [shown, unchanged] = discarded("release", renamed.id);
    expect(
      shown?.releases.map(({ name, draft }) => [name, draft?.action]),
    ).toEqual([
      ["Fictional 2", undefined],
      ["Fictional 4", "created"],
    ]);
    expect(shown?.name).toBe("Fictional Majors Renamed");
    expect(unchanged).toBe(other);
  });

  it("leaves out a release the user's private draft adds", () => {
    expect(discarded("release", added.id)[0]?.releases).toEqual([renamed]);
  });

  it("leaves out a release a published draft adds, which goes for everyone at once", () => {
    const published = fictionalRelease({
      id: "release-published",
      draft: recordDraft({ action: "created" }),
    });
    const [shown] = withDraftDiscarded(
      { ...data, streams: [{ ...drafted, releases: [published] }] },
      { type: "release", id: published.id },
    ).streams;
    expect(shown?.releases).toEqual([]);
  });

  it("shows a cycle pattern as it is live once discarded", () => {
    const [shown] = discarded("cycle-pattern", lengthened.id);
    expect(shown?.patterns.map(({ length, draft }) => [length, draft])).toEqual(
      [[3, undefined]],
    );
    expect(shown?.releases).toEqual([renamed, added]);
    expect(discarded("cycle-pattern", lengthened.id)[1]).toBe(other);
  });

  it("shows a schedule as it is live once discarded, its releases' and patterns' drafts kept", () => {
    const [shown] = discarded("release-stream", streamId);
    expect(shown?.name).toBe("Fictional Majors");
    expect(shown?.draft).toBeUndefined();
    expect(shown?.releases).toEqual([renamed, added]);
    expect(shown?.patterns).toEqual([lengthened]);
  });

  const addingSchedule = (draft: ReturnType<typeof recordDraft>) =>
    withDraftDiscarded(
      { ...data, streams: [fictionalStream({ draft })] },
      { type: "release-stream", id: streamId },
    ).streams;

  it("leaves out a schedule the user's private draft adds", () => {
    expect(
      addingSchedule(recordDraft({ action: "created", unpublished: true })),
    ).toEqual([]);
  });

  it("leaves out a schedule a published draft adds, which goes for everyone at once", () => {
    expect(addingSchedule(recordDraft({ action: "created" }))).toEqual([]);
  });
});

describe("a release record's own mark", () => {
  const moving = recordDraft({ changed: ["firstCycle", "lastCycle"] });

  it("says a release moves when its draft changes only its cycles", () => {
    expect(markedDraft(moving)?.moved).toBe(true);
    expect(
      markedDraft(recordDraft({ changed: ["firstCycle"] }))?.moved,
    ).toBeUndefined();
  });

  it("says whether a stream's draft retires or restores it", () => {
    const retiring = recordDraft({ changed: ["retired"] });
    expect(markedDraft(retiring, true)?.retiring).toBe(true);
    expect(markedDraft(retiring, false)?.retiring).toBe(false);
    expect(markedDraft(retiring)?.retiring).toBeUndefined();
    expect(markedDraft(undefined, true)).toBeUndefined();
  });

  it("leaves the slot empty for values the row shows, but marks a move there", () => {
    const renamed = recordDraft({ changed: ["name"] });
    expect(slotDraft(renamed, streamRowFields)).toBeUndefined();
    expect(slotDraft(moving, releaseRowFields)?.moved).toBe(true);
    expect(
      slotDraft(recordDraft({ action: "created" }), releaseRowFields),
    ).toBeDefined();
  });
});
