// SPDX-License-Identifier: Apache-2.0

// Integration tests for the features routes against a PostgreSQL server: features' start and target
// cycles, and what happens to them when their schedule's cycles change or the schedule is retired.

import { changes, cyclePatterns, releaseStreams } from "@fathom/db";
import {
  type ChangeHistory,
  defaultClasses,
  type ReleaseStream,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { StoredChange } from "./data/changes.ts";
import { shownChanges } from "./data/change-history.ts";
import { errorOf, missingRecord, publishKeeping, unique } from "./test-app.ts";
import {
  test,
  approved,
  featureLead,
  planner,
  configurer,
  post,
  put,
  decide,
  featureRecords,
  draftFeature,
  liveFeature,
  shown,
  closeFeatureTests,
  startFeatureTests,
} from "./test-features.ts";

const cycle = {
  first: "2027-01-01",
  second: "2027-04-01",
  third: "2027-07-01",
  fourth: "2027-10-01",
};

// A live schedule of quarters from the start of 2027, ending on the day given, if any, its cycles
// named as given.
async function liveStream(
  endsOn: string | null = null,
  naming = "{YY}.{N}",
): Promise<string> {
  const id = randomUUID();
  await test.connection.insert(releaseStreams).values({
    id,
    name: unique("Fictional Stream"),
    endsOn,
  });
  await test.connection.insert(cyclePatterns).values({
    streamId: id,
    startsOn: cycle.first,
    length: 3,
    unit: "months",
    naming,
  });
  return id;
}

const target = (streamId: string, day = cycle.third) => ({
  target: { streamId, cycle: day },
});

// A change of a feature's field, as the history holds one, in the change set given.
const changeOf = (
  recordId: string,
  changeSetId: string,
  field: string,
  oldValue: string,
  newValue: string,
  id = 0,
): StoredChange => ({
  id,
  changeSetId,
  recordType: "feature",
  recordId,
  action: "changed",
  field,
  tier: "general",
  oldValue,
  newValue,
  draft: true,
  keepsDraft: false,
  takesBackOwn: false,
  takesBack: null,
  peopleDays: null,
});

const plannerActor = () => ({
  user: { id: planner.id, name: "Fictional", email: "" },
  roleId: null,
  dataClasses: defaultClasses,
  permissions: ["features:view" as const, "plan:view" as const],
});

// The words the planner reads for the new side of a target cycle's change alone.
async function targetInWords(change: StoredChange): Promise<unknown> {
  const shown = await shownChanges(
    test.connection,
    plannerActor(),
    [change],
    new Map(),
  );
  return shown.get(change)?.newValue;
}

beforeAll(startFeatureTests);
afterAll(closeFeatureTests);

describe("target cycles", () => {
  it("are shown in the change history by their names, each on its own side's schedule", async () => {
    // Given a live target on one schedule, drafted onto another schedule's cycle
    const [from, to] = [
      await liveStream(),
      await liveStream(null, "FA{YY}.{N}"),
    ];
    const feature = await liveFeature(target(from));
    await put(feature.id, { name: feature.name, ...target(to, cycle.second) });

    // When the change history is read
    const response = await test.request(planner.cookie, "GET", "/api/changes");

    // Then each side's cycle is named as its schedule names it
    const fields = response
      .json<ChangeHistory>()
      .entries.flatMap(({ records }) => records)
      .filter((record) => record.name === feature.name)
      .flatMap((record) => record.fields);
    expect(fields).toContainEqual({
      field: "targetCycle",
      oldValue: "27.3",
      newValue: "FA27.2",
    });
  });

  it("are named on each side of a choice by that side's own schedule", async () => {
    // Given a choice between the user's later cycle on one schedule and another's on a second
    const [from, to] = [
      await liveStream(),
      await liveStream(null, "FA{YY}.{N}"),
    ];
    const { id } = await liveFeature(target(from));
    const side = (
      changeSetId: string,
      field: string,
      oldValue: string,
      newValue: string,
    ) => changeOf(id, changeSetId, field, oldValue, newValue);
    const mine = side("mine", "targetCycle", cycle.third, cycle.fourth);
    const theirs = side("theirs", "targetCycle", cycle.third, cycle.second);

    // When the choice is put in words
    const shown = await shownChanges(
      test.connection,
      plannerActor(),
      [
        side("mine", "targetStreamId", from, from),
        mine,
        side("theirs", "targetStreamId", from, to),
        theirs,
      ],
      new Map(),
    );

    // Then each side's cycle is named as its own schedule names it
    expect([shown.get(mine)?.newValue, shown.get(theirs)?.newValue]).toEqual([
      "27.4",
      "FA27.2",
    ]);
  });

  it("are named by no schedule the reader may not see", async () => {
    // Given a live target, and another account's private draft moving it to another schedule
    const [live, other] = [
      await liveStream(),
      await liveStream(null, "FA{YY}.{N}"),
    ];
    const { id, name } = await liveFeature(target(live));
    const who = await test.signedIn("product-manager");
    const kept = await test.request(
      who.cookie,
      "PUT",
      `/api/features/${id}`,
      { name, ...target(other, cycle.second) },
      { publish: false },
    );
    expect(kept.statusCode, kept.body).toBe(200);

    // When a change of the cycle alone is put in words for the planner
    const words = await targetInWords(
      changeOf(id, "alone", "targetCycle", cycle.third, cycle.fourth),
    );

    // Then the cycle is named by the live schedule
    expect(words).toBe("27.4");
  });

  it("are named by the schedule as it was when the change was made", async () => {
    // Given a live target whose schedule was later moved
    const [first, later] = [
      await liveStream(),
      await liveStream(null, "FA{YY}.{N}"),
    ];
    const { id, name } = await liveFeature(target(first));
    const [made] = await test.connection
      .select({ id: changes.id, changeSetId: changes.changeSetId })
      .from(changes)
      .where(
        and(eq(changes.recordId, id), eq(changes.field, "targetStreamId")),
      );
    await put(id, { name, ...target(later, cycle.second) });
    await approved(id);

    // When a change of the cycle alone, made with the first schedule, is put in words
    const words = await targetInWords(
      changeOf(
        id,
        String(made?.changeSetId),
        "targetCycle",
        cycle.third,
        cycle.fourth,
        Number(made?.id),
      ),
    );

    // Then the cycle is named by the schedule of its time
    expect(words).toBe("27.4");
  });

  it("are named by the day they start where no schedule is known", async () => {
    // Given a target that was cleared, and a feature with no recorded change
    const { id, name } = await liveFeature(target(await liveStream()));
    await put(id, { name, target: null });
    await approved(id);

    // When a change of the cycle alone is put in words for each
    const words = [
      await targetInWords(
        changeOf(id, "alone", "targetCycle", cycle.third, cycle.fourth),
      ),
      await targetInWords(
        changeOf(
          randomUUID(),
          "alone",
          "targetCycle",
          cycle.third,
          cycle.fourth,
        ),
      ),
    ];

    // Then each reads as the day it starts
    expect(words).toEqual([cycle.fourth, cycle.fourth]);
  });

  it("targets one of its stream's cycles", async () => {
    const streamId = await liveStream();
    expect(await draftFeature(target(streamId))).toMatchObject({
      targetStreamId: streamId,
      targetCycle: cycle.third,
    });
  });

  it("refuses a day that starts none of the schedule's cycles", async () => {
    const response = await post({
      name: unique("Fictional Feature"),
      ...target(await liveStream(), "2027-02-01"),
    });
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe("Choose a cycle of the feature's schedule.");
  });

  it("refuses a stream that does not exist", async () => {
    const response = await post({
      name: unique("Fictional Feature"),
      ...target(missingRecord),
    });
    expect(response.statusCode).toBe(404);
  });

  it("shows the live stream and cycle together when only the cycle changes", async () => {
    const streamId = await liveStream();
    const feature = await liveFeature(target(streamId));
    await put(feature.id, {
      name: feature.name,
      ...target(streamId, cycle.fourth),
    });
    expect((await shown(feature.id)).draft).toMatchObject({
      changed: ["targetStreamId", "targetCycle"],
      live: { targetStreamId: streamId, targetCycle: cycle.third },
    });
    const { draft } = await shown(feature.id);
    expect(draft?.changedBy?.targetStreamId).toBe(
      draft?.changedBy?.targetCycle,
    );
    expect(draft?.changedBy?.targetStreamId).not.toBeNull();
  });

  it("keeps a private target whole where a rejected draft chose another schedule", async () => {
    // Given a live target, another account's waiting one on another schedule, and a private one on
    // the live schedule
    const [live, other] = [await liveStream(), await liveStream()];
    const { id, name } = await liveFeature(target(live));
    await put(id, { name, ...target(other, cycle.first) });
    const mine = { name, ...target(live, cycle.fourth) };
    const url = `/api/features/${id}`;
    const who = await test.signedIn("product-manager");
    const kept = await test.request(who.cookie, "PUT", url, mine, {
      publish: false,
    });
    expect(kept.statusCode, kept.body).toBe(200);

    // When that draft is rejected, then submitted again and approved
    const records = featureRecords(id);
    await decide("rejection", { records, reason: "Fictional reason" });
    await test.request(planner.cookie, "POST", "/api/unpublished/publish");
    await approved(id);

    // Then submitting the private change asks which to keep, and kept, it makes the target it chose,
    // schedule and cycle
    const asked = await publishKeeping(
      (body) =>
        test.request(who.cookie, "POST", "/api/unpublished/publish", body),
      "mine",
    );
    expect(asked.statusCode, asked.body).toBe(200);
    expect(await shown(id)).toMatchObject({
      targetStreamId: live,
      targetCycle: cycle.fourth,
    });
  });

  it("goes back to Later when its target is cleared", async () => {
    const feature = await liveFeature(target(await liveStream()));
    await put(feature.id, { name: feature.name, target: null });
    expect(await shown(feature.id)).toMatchObject({
      targetStreamId: null,
      targetCycle: null,
    });
  });
});

// A start cycle and target cycle, both of the stream given.
const span = (streamId: string, start: string, end: string) => ({
  start: { streamId, cycle: start },
  ...target(streamId, end),
});

describe("start cycles", () => {
  it("starts in a cycle of its target's schedule, before its target", async () => {
    const streamId = await liveStream();
    expect(
      await draftFeature(span(streamId, cycle.second, cycle.third)),
    ).toMatchObject({
      startStreamId: streamId,
      startCycle: cycle.second,
      targetCycle: cycle.third,
    });
  });

  it("keeps a start with no target, in any schedule's cycle", async () => {
    const streamId = await liveStream();
    expect(
      await draftFeature({ start: { streamId, cycle: cycle.second } }),
    ).toMatchObject({
      startStreamId: streamId,
      startCycle: cycle.second,
      targetStreamId: null,
    });
  });

  it("is empty unless given", async () => {
    expect(await draftFeature(target(await liveStream()))).toMatchObject({
      startStreamId: null,
      startCycle: null,
    });
  });

  it("refuses a start after the target", async () => {
    const response = await post({
      name: unique("Fictional Feature"),
      ...span(await liveStream(), cycle.fourth, cycle.third),
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe("Start cycle is after the Target cycle.");
  });

  it("refuses moving the target before the start", async () => {
    const streamId = await liveStream();
    const feature = await liveFeature(
      span(streamId, cycle.second, cycle.third),
    );
    const response = await put(feature.id, {
      name: feature.name,
      ...span(streamId, cycle.second, cycle.first),
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe("Target cycle is before the Start cycle.");
  });

  it("refuses a start of another schedule than its target's", async () => {
    const response = await post({
      name: unique("Fictional Feature"),
      start: { streamId: await liveStream(), cycle: cycle.first },
      ...target(await liveStream()),
    });
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe("Choose a cycle of the feature's schedule.");
  });

  it("refuses a start day that starts none of the schedule's cycles", async () => {
    const streamId = await liveStream();
    const response = await post({
      name: unique("Fictional Feature"),
      ...span(streamId, "2027-02-01", cycle.third),
    });
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe("Choose a cycle of the feature's schedule.");
  });

  it("shows the live start's stream and cycle together when only the cycle changes", async () => {
    const streamId = await liveStream();
    const feature = await liveFeature(
      span(streamId, cycle.second, cycle.fourth),
    );
    await put(feature.id, {
      name: feature.name,
      ...span(streamId, cycle.third, cycle.fourth),
    });
    expect((await shown(feature.id)).draft).toMatchObject({
      changed: ["startStreamId", "startCycle"],
      live: { startStreamId: streamId, startCycle: cycle.second },
    });
  });
});

describe("when a stream's cycles change", () => {
  const changeLength = (streamId: string, startsOn: string, length: number) =>
    test.request(
      configurer.cookie,
      "PUT",
      `/api/release-streams/${streamId}/cycles/${startsOn}/length`,
      { length, later: "move" },
    );

  const patternDrafts = async (streamId: string) =>
    (
      (await test.request(configurer.cookie, "GET", "/api/release-streams"))
        .json<{ streams: ReleaseStream[] }>()
        .streams.find(({ id }) => id === streamId) as ReleaseStream
    ).patterns.flatMap(({ id, draft }) =>
      draft === undefined ? [] : [{ type: "cycle-pattern", id }],
    );

  it("moves features on the cycles that move, in the same drafts", async () => {
    const streamId = await liveStream();
    const feature = await liveFeature(target(streamId));
    expect((await changeLength(streamId, cycle.second, 2)).statusCode).toBe(
      200,
    );
    expect((await shown(feature.id)).targetCycle).toBe("2027-06-01");
    expect((await shown(feature.id)).draft?.uses).toEqual(
      await patternDrafts(streamId),
    );
  });

  it("approves the moved features with the cycles' drafts", async () => {
    const streamId = await liveStream();
    const feature = await liveFeature(target(streamId));
    await changeLength(streamId, cycle.second, 2);
    const response = await decide("approval", {
      records: await patternDrafts(streamId),
    });
    expect(response.statusCode).toBe(200);
    const after = await shown(feature.id);
    expect(after.targetCycle).toBe("2027-06-01");
    expect(after.draft).toBeUndefined();
  });

  it("refuses rejecting a moved feature's cycles without the feature", async () => {
    const streamId = await liveStream();
    await liveFeature(target(streamId));
    await changeLength(streamId, cycle.second, 2);
    const response = await decide("rejection", {
      records: await patternDrafts(streamId),
      reason: "Fictional reason",
    });
    expect(response.statusCode).toBe(409);
  });

  it("moves a feature's start and target with their cycles", async () => {
    const streamId = await liveStream();
    const feature = await liveFeature(
      span(streamId, cycle.third, cycle.fourth),
    );
    await changeLength(streamId, cycle.second, 2);
    expect(await shown(feature.id)).toMatchObject({
      startCycle: "2027-06-01",
      targetCycle: "2027-09-01",
    });
  });

  it("refuses a change that would push a feature past the day its schedule ends", async () => {
    const streamId = await liveStream("2027-10-15");
    const feature = await liveFeature(target(streamId, cycle.fourth));
    const response = await changeLength(streamId, cycle.second, 6);
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toContain(`${feature.name} would move past`);
  });

  it("names no feature a new pattern would leave off a cycle to one who doesn't see features", async () => {
    const streamId = await liveStream();
    await liveFeature(target(streamId, cycle.third));
    const editor = await test.signedIn([
      "configuration:view",
      "configuration:edit",
    ]);

    const response = await test.request(
      editor.cookie,
      "POST",
      `/api/release-streams/${streamId}/patterns`,
      { startsOn: cycle.second, length: 2, unit: "months", naming: "{YY}.{N}" },
    );

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "Work planned on these cycles would no longer fit the schedule's cycles.",
    );
  });

  it("names no feature it moves among the unpublished changes of one who doesn't see features", async () => {
    const streamId = await liveStream();
    const feature = await liveFeature(target(streamId, cycle.third));
    const editor = await test.signedIn([
      "configuration:view",
      "configuration:edit",
    ]);
    await test.request(
      editor.cookie,
      "PUT",
      `/api/release-streams/${streamId}/cycles/${cycle.second}/length`,
      { length: 2, later: "move" },
      { publish: false },
    );

    const response = await test.request(
      editor.cookie,
      "GET",
      "/api/unpublished",
    );

    const subjects = response
      .json<{ changes: { subject: string }[] }>()
      .changes.map(({ subject }) => subject);
    expect(subjects).toContain("a feature");
    expect(subjects.join(" ")).not.toContain(feature.name);
  });

  const movedFeature = async () => {
    const streamId = await liveStream();
    const feature = await liveFeature(target(streamId));
    await changeLength(streamId, cycle.second, 2);
    return { streamId, feature };
  };

  const discardDraft = (id: string, cookie: string) =>
    test.request(cookie, "DELETE", `/api/records/feature/${id}/draft`);

  it("refuses discarding a moved feature to one who cannot change cycles", async () => {
    const { feature } = await movedFeature();
    const response = await discardDraft(feature.id, featureLead.cookie);
    expect(response.statusCode).toBe(403);
    expect((await shown(feature.id)).draft).toBeDefined();
  });

  it("discards a moved feature together with the cycles' drafts", async () => {
    const { streamId, feature } = await movedFeature();
    const editor = await test.signedIn("engineering-director");
    expect((await discardDraft(feature.id, editor.cookie)).statusCode).toBe(
      200,
    );
    expect((await shown(feature.id)).draft).toBeUndefined();
    expect(await patternDrafts(streamId)).toEqual([]);
  });

  it.each([
    ["Approve Plan", ["plan:approve", "plan:view", "features:view"]],
    [
      "Approve Configuration",
      ["configuration:approve", "configuration:view", "features:view"],
    ],
    ["Approve Features", ["features:approve", "features:view"]],
  ] as const)(
    "refuses approving a moved feature with %s alone, leaving it and the cycles drafts",
    async (_name, permissions) => {
      const { streamId, feature } = await movedFeature();
      const decider = await test.signedIn([...permissions]);
      const response = await test.request(
        decider.cookie,
        "POST",
        "/api/drafts/approval",
        { records: featureRecords(feature.id) },
      );
      expect(response.statusCode).toBe(403);
      expect((await shown(feature.id)).draft).toBeDefined();
      expect(await patternDrafts(streamId)).not.toEqual([]);
    },
  );
});

describe("a retired stream's cycles", () => {
  const retireStream = (streamId: string) =>
    test.connection
      .update(releaseStreams)
      .set({ retired: true })
      .where(eq(releaseStreams.id, streamId));

  it("refuses a feature onto a retired stream's cycle", async () => {
    const streamId = await liveStream();
    await retireStream(streamId);
    const [stream] = await test.connection
      .select()
      .from(releaseStreams)
      .where(eq(releaseStreams.id, streamId));
    const response = await post({
      name: unique("Fictional Feature"),
      ...target(streamId),
    });
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      `${String(stream?.name)} is retired, so its cycles take no new features.`,
    );
  });
});
