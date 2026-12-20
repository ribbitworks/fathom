// SPDX-License-Identifier: Apache-2.0

// Integration tests for the release streams routes against a PostgreSQL server: changing one
// cycle's length, and what moves with it.

import { changes, releaseStreams } from "@fathom/db";
import { type ReleaseStream } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  test,
  configurer,
  planner,
  featureLead,
  quarters,
  readStream,
  draftStream,
  draftPattern,
  draftRelease,
  decide,
  approveAll,
  liveStream,
  closeReleaseTests,
  startReleaseTests,
} from "./test-releases.ts";

beforeAll(startReleaseTests);
afterAll(closeReleaseTests);

describe("changing one cycle's length", () => {
  const changeLength = (
    streamId: string,
    startsOn: string,
    body: object,
    cookie = configurer.cookie,
  ) =>
    test.request(
      cookie,
      "PUT",
      `/api/release-streams/${streamId}/cycles/${startsOn}/length`,
      body,
    );

  const spans = (stream: ReleaseStream | undefined) =>
    stream?.cycles
      .slice(0, 5)
      .map(({ startsOn, endsOn }) => `${startsOn} to ${endsOn}`);

  // A live stream of quarters from 2027, with a live release on its third and fourth cycles.
  async function withRelease(shipsOn: string | null = null) {
    const stream = await liveStream();
    await draftRelease(stream.id, {
      name: "Fictional Later",
      firstCycle: "2027-07-01",
      lastCycle: "2027-10-01",
      shipsOn,
    });
    await approveAll((await readStream(stream.id)) as ReleaseStream);
    return (await readStream(stream.id)) as ReleaseStream;
  }

  it("moves the cycles after it, and the releases on them, in one change set", async () => {
    const stream = await withRelease();
    const response = await changeLength(stream.id, "2027-04-01", {
      length: 2,
      later: "move",
    });
    expect(response.statusCode).toBe(200);
    const { stream: drafted, changeSetId } = response.json<{
      stream: ReleaseStream;
      changeSetId: string;
    }>();
    expect(spans(drafted)).toEqual([
      "2027-01-01 to 2027-03-31",
      "2027-04-01 to 2027-05-31",
      "2027-06-01 to 2027-08-31",
      "2027-09-01 to 2027-11-30",
      "2027-12-01 to 2028-02-29",
    ]);
    expect(drafted.releases[0]).toMatchObject({
      firstCycle: "2027-06-01",
      lastCycle: "2027-09-01",
    });
    const recorded = await test.connection
      .selectDistinct({ type: changes.recordType })
      .from(changes)
      .where(eq(changes.changeSetId, changeSetId));
    expect(recorded.map(({ type }) => type).sort()).toEqual([
      "cycle-pattern",
      "release",
    ]);
  });

  it("holds a length set back to live while another's new one waits", async () => {
    // Given one account's waiting change of a cycle's length
    const { id } = await liveStream();
    const shorter = { length: 2, later: "move" };
    await changeLength(id, "2027-04-01", shorter);
    const waiting = spans(await readStream(id));

    // When another sets the length back and submits
    const { cookie } = await test.signedIn("workforce-administrator");
    const live = { length: 3, later: "move" };
    const setBack = await changeLength(id, "2027-04-01", live, cookie);
    expect(setBack.statusCode, setBack.body).toBe(200);

    // Then the change of length still waits
    expect(spans(await readStream(id))).toEqual(waiting);
    await test.request(cookie, "POST", "/api/unpublished/discard");
  });

  it("publishes the releases it moves with the cycles, as the role that changed them, without Edit Features", async () => {
    // Given a release on the cycles a Workforce Administrator moves, unpublished
    const stream = await withRelease();
    const response = await test.request(
      configurer.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/cycles/2027-04-01/length`,
      { length: 2, later: "move" },
      { publish: false },
    );
    expect(response.statusCode).toBe(200);

    // When they publish it
    const published = await test.request(
      configurer.cookie,
      "POST",
      "/api/unpublished/publish",
      undefined,
      { publish: false },
    );

    // Then the cycles and the release go together, none left
    const { total, left } = published.json<{ total: number; left: number }>();
    expect([total > 1, left]).toEqual([true, 0]);
  });

  it("is approved whole when any of its drafts is", async () => {
    const stream = await withRelease();
    const drafted = (
      await changeLength(stream.id, "2027-04-01", { length: 2, later: "move" })
    ).json<{ stream: ReleaseStream }>().stream;
    const approved = await decide("approval", {
      records: [{ type: "release", id: drafted.releases[0]?.id }],
    });
    expect(approved.statusCode).toBe(200);
    const live = await readStream(stream.id);
    expect(spans(live)).toEqual(spans(drafted));
    expect(
      [...(live?.patterns ?? []), ...(live?.releases ?? [])].filter(
        ({ draft }) => draft !== undefined,
      ),
    ).toEqual([]);
  });

  // The drafts of a new length for the second cycle of a stream with a release after it.
  async function draftedChange() {
    const stream = await withRelease();
    const drafted = (
      await changeLength(stream.id, "2027-04-01", { length: 2, later: "move" })
    ).json<{ stream: ReleaseStream }>().stream;
    return {
      stream,
      patterns: drafted.patterns
        .filter(({ draft }) => draft !== undefined)
        .map(({ id }) => ({ type: "cycle-pattern", id })),
      release: { type: "release", id: String(drafted.releases[0]?.id) },
    };
  }

  it.each([
    ["Approve Plan", ["plan:approve", "features:view"]],
    ["Approve Configuration", ["configuration:approve", "configuration:view"]],
  ] as const)(
    "refuses one holding %s alone approving it while it moves a release, leaving it a draft",
    async (_name, permissions) => {
      const { stream, patterns, release } = await draftedChange();
      const decider = await test.signedIn([...permissions]);

      const response = await test.request(
        decider.cookie,
        "POST",
        "/api/drafts/approval",
        { records: [...patterns, release] },
      );

      expect(response.statusCode).toBe(403);
      const waiting = await readStream(stream.id);
      expect(waiting?.patterns.some(({ draft }) => draft !== undefined)).toBe(
        true,
      );
      expect(waiting?.releases[0]?.draft).toBeDefined();
    },
  );

  it("refuses rejecting part of it", async () => {
    const { patterns, release } = await draftedChange();
    const reason = "Not yet";
    expect([
      (await decide("rejection", { records: patterns, reason })).statusCode,
      (await decide("rejection", { records: [release], reason })).statusCode,
    ]).toEqual([409, 409]);
  });

  it("is rejected whole", async () => {
    const { patterns, release } = await draftedChange();
    const response = await decide("rejection", {
      records: [...patterns, release],
      reason: "Not yet",
    });
    expect(response.statusCode).toBe(200);
  });

  it("may start a pattern on the day a later one moves away from", async () => {
    const stream = await draftStream();
    await draftPattern(stream.id);
    await draftPattern(stream.id, {
      ...quarters,
      startsOn: "2027-07-01",
      length: 6,
    });
    await approveAll((await readStream(stream.id)) as ReleaseStream);
    const response = await changeLength(stream.id, "2027-01-01", {
      length: 6,
      later: "move",
    });
    expect(response.statusCode).toBe(200);
    expect(
      spans(response.json<{ stream: ReleaseStream }>().stream)?.slice(0, 3),
    ).toEqual([
      "2027-01-01 to 2027-06-30",
      "2027-07-01 to 2027-09-30",
      "2027-10-01 to 2028-03-31",
    ]);
  });

  it("refuses cycles changing on a day a drafted change moves away from, until it is approved", async () => {
    // Given live cycles changing to six months from July, and a draft moving that change earlier
    const stream = await draftStream();
    await draftPattern(stream.id);
    await draftPattern(stream.id, {
      ...quarters,
      startsOn: "2027-07-01",
      length: 6,
    });
    await approveAll((await readStream(stream.id)) as ReleaseStream);
    const moved = await changeLength(stream.id, "2027-04-01", {
      length: 2,
      later: "move",
    });
    expect(moved.statusCode, moved.body).toBe(200);

    // When the cycles are to change on July's first day again
    const response = await draftPattern(stream.id, {
      ...quarters,
      startsOn: "2027-07-01",
      length: 4,
    });

    // Then the refusal names the draft to approve first
    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      "This schedule's cycles change on that day until the draft changing them is approved.",
    );
  });

  it("binds a change of cycles to removing a release they no longer make", async () => {
    const stream = await withRelease();
    const releaseId = String(stream.releases[0]?.id);
    await test.request(
      planner.cookie,
      "DELETE",
      `/api/release-streams/${stream.id}/releases/${releaseId}`,
    );
    const changed = await test.request(
      configurer.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/patterns/${String(stream.patterns[0]?.id)}`,
      { ...quarters, length: 2 },
    );
    expect(
      changed.json<{ stream: ReleaseStream }>().stream.patterns[0]?.draft?.uses,
    ).toContainEqual({ type: "release", id: releaseId });
  });

  it("refuses discarding it to someone who may not change cycles", async () => {
    const { release } = await draftedChange();
    const response = await test.request(
      featureLead.cookie,
      "DELETE",
      `/api/records/release/${release.id}/draft`,
    );
    expect(response.statusCode).toBe(403);
    expect(response.json<{ error: string }>().error).toBe(
      "Only a role that changes cycles can discard this draft.",
    );
  });

  it("moves a release someone else is changing, unpublished", async () => {
    const stream = await withRelease();
    await test.request(
      planner.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/releases/${String(stream.releases[0]?.id)}`,
      {
        name: "Fictional Renamed",
        firstCycle: "2027-07-01",
        lastCycle: "2027-10-01",
      },
      { publish: false },
    );
    const response = await changeLength(stream.id, "2027-04-01", {
      length: 2,
      later: "move",
    });
    expect(response.statusCode, response.body).toBe(200);
    await test.request(planner.cookie, "POST", "/api/unpublished/discard");
  });

  it("is discarded whole from any of its drafts", async () => {
    const stream = await withRelease();
    const drafted = (
      await changeLength(stream.id, "2027-04-01", { length: 2, later: "move" })
    ).json<{ stream: ReleaseStream }>().stream;
    const response = await test.request(
      configurer.cookie,
      "DELETE",
      `/api/records/cycle-pattern/${String(drafted.patterns.find(({ draft }) => draft !== undefined)?.id)}/draft`,
    );
    expect(response.statusCode).toBe(200);
    const after = await readStream(stream.id);
    expect(spans(after)).toEqual(spans(stream));
    expect(
      [...(after?.patterns ?? []), ...(after?.releases ?? [])].filter(
        ({ draft }) => draft !== undefined,
      ),
    ).toEqual([]);
  });

  it("lets another role that changes cycles discard it, though they didn't change it", async () => {
    // Given a change of one cycle's length a Workforce Administrator made
    const stream = await withRelease();
    const drafted = (
      await changeLength(stream.id, "2027-04-01", { length: 2, later: "move" })
    ).json<{ stream: ReleaseStream }>().stream;

    // When a Product Manager, who changes cycles too, discards it
    const response = await test.request(
      planner.cookie,
      "DELETE",
      `/api/records/cycle-pattern/${String(drafted.patterns.find(({ draft }) => draft !== undefined)?.id)}/draft`,
    );

    // Then it is discarded
    expect(response.statusCode).toBe(200);
  });

  it("gives nothing back when someone who changed the release it moves discards it", async () => {
    // Given a Workforce Administrator's change of length, and a Product Manager's rename of the
    // release it moves, each submitted
    const stream = await withRelease();
    const moved = (
      await changeLength(stream.id, "2027-04-01", { length: 2, later: "move" })
    ).json<{ stream: ReleaseStream }>().stream.releases[0];
    const renamed = await test.request(
      planner.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/releases/${String(moved?.id)}`,
      {
        name: "Fictional Renamed",
        firstCycle: moved?.firstCycle,
        lastCycle: moved?.lastCycle,
      },
    );
    expect(renamed.statusCode, renamed.body).toBe(200);

    // When the Product Manager discards the release's draft
    const response = await test.request(
      planner.cookie,
      "DELETE",
      `/api/records/release/${String(moved?.id)}/draft`,
    );
    expect(response.statusCode, response.body).toBe(200);

    // Then the Workforce Administrator gets none of it back
    const after = await readStream(stream.id, configurer.cookie);
    expect(
      [...(after?.patterns ?? []), ...(after?.releases ?? [])].filter(
        ({ draft }) => draft !== undefined,
      ),
    ).toEqual([]);
  });

  it("marks a change of cycles, and the release it moves, discardable for another role that changes cycles", async () => {
    // Given a change of one cycle's length a Workforce Administrator made, moving a release
    const { stream } = await draftedChange();

    // When a Product Manager, who changes cycles too, reads the schedule
    const seen = await readStream(stream.id, planner.cookie);

    // Then they may discard both drafts
    expect([
      seen?.patterns.find(({ draft }) => draft !== undefined)?.draft
        ?.discardable,
      seen?.releases[0]?.draft?.discardable,
    ]).toEqual([true, true]);
  });

  it("offers no discarding of a release moved under a change of cycles to one who may not change cycles, as the server refuses it", async () => {
    // Given a Workforce Administrator's rename of a schedule's cycles, and a Feature Lead's move of
    // a release on them, which binds the two
    const stream = await withRelease();
    await test.request(
      configurer.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/patterns/${String(stream.patterns[0]?.id)}`,
      { ...quarters, naming: "Q{N} {YYYY}" },
    );
    const releaseId = String(stream.releases[0]?.id);
    await test.request(
      featureLead.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/releases/${releaseId}`,
      {
        name: "Fictional Later",
        firstCycle: "2027-04-01",
        lastCycle: "2027-07-01",
      },
    );

    // When the Feature Lead reads the release, and discards its draft
    const seen = (await readStream(stream.id, featureLead.cookie))?.releases[0]
      ?.draft;
    const response = await test.request(
      featureLead.cookie,
      "DELETE",
      `/api/records/release/${releaseId}/draft`,
    );

    // Then it is bound to the change of cycles, not marked discardable, and refused
    expect(seen?.uses).toContainEqual({
      type: "cycle-pattern",
      id: String(stream.patterns[0]?.id),
    });
    expect(seen?.discardable).toBeUndefined();
    expect([
      response.statusCode,
      response.json<{ error: string }>().error,
    ]).toEqual([
      403,
      "Only a role that changes cycles can discard this draft.",
    ]);
  });

  it("refuses moving a release's first cycle after its Ships on day", async () => {
    const stream = await withRelease("2027-07-15");
    const response = await changeLength(stream.id, "2027-04-01", {
      length: 4,
      later: "move",
    });
    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      "Fictional Later would start after it ships on 2027-07-15.",
    );
  });

  it("names no release when refusing a move after its Ships on day to one who doesn't see features", async () => {
    const stream = await withRelease("2027-07-15");
    const editor = await test.signedIn([
      "configuration:view",
      "configuration:edit",
    ]);

    const response = await changeLength(
      stream.id,
      "2027-04-01",
      { length: 4, later: "move" },
      editor.cookie,
    );

    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      "Work planned on these cycles would start after the day it ships.",
    );
  });

  it("names no release it moves among the unpublished changes of one who doesn't see features", async () => {
    const stream = await withRelease();
    const editor = await test.signedIn([
      "configuration:view",
      "configuration:edit",
    ]);

    await test.request(
      editor.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/cycles/2027-04-01/length`,
      { length: 2, later: "move" },
      { publish: false },
    );
    const unpublished = await test.request(
      editor.cookie,
      "GET",
      "/api/unpublished",
    );

    const subjects = unpublished
      .json<{ changes: { subject: string }[] }>()
      .changes.map(({ subject }) => subject);
    expect(subjects).toContain("a release");
    expect(subjects.join(" ")).not.toContain("Fictional Later");
  });

  it("names no release it moves when refusing to publish the change to one who doesn't see features", async () => {
    const stream = await withRelease();
    const editor = await test.signedIn([
      "configuration:view",
      "configuration:edit",
    ]);
    await test.request(
      editor.cookie,
      "PUT",
      `/api/release-streams/${stream.id}/cycles/2027-04-01/length`,
      { length: 2, later: "move" },
      { publish: false },
    );
    await test.connection
      .update(releaseStreams)
      .set({ endsOn: "2027-05-31" })
      .where(eq(releaseStreams.id, stream.id));

    const response = await test.request(
      editor.cookie,
      "POST",
      "/api/unpublished/publish",
    );

    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      `The cycles of ${stream.name} from Apr 1, 2027: Work planned on these cycles would no longer fit the schedule's cycles.`,
    );
  });

  it("refuses a day no cycle of the stream starts on", async () => {
    const stream = await liveStream();
    const response = await changeLength(stream.id, "2027-04-02", {
      length: 2,
      later: "move",
    });
    expect(response.statusCode).toBe(404);
  });

  it("refuses the length the cycle has now", async () => {
    const stream = await liveStream();
    const response = await changeLength(stream.id, "2027-04-01", {
      length: 3,
      later: "move",
    });
    expect(response.statusCode).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      "Choose a new length.",
    );
  });
});
