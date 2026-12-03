// SPDX-License-Identifier: Apache-2.0

// Integration tests for the release streams routes against a PostgreSQL server: who may read and
// change streams, patterns and releases, by role.

import {
  type ChangeHistory,
  horizonFrom,
  type Permission,
  type ReleaseStream,
  type ReleaseStreams,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  test,
  configurer,
  planner,
  viewer,
  readStream,
  draftRelease,
  approveAll,
  liveStream,
  firstHalf,
  today,
  closeReleaseTests,
  startReleaseTests,
} from "./test-releases.ts";

beforeAll(startReleaseTests);
afterAll(closeReleaseTests);

describe("reading release streams", () => {
  it("is open to those who see the plan, without changing anything", async () => {
    const response = await test.request(
      viewer.cookie,
      "GET",
      "/api/release-streams",
    );
    expect(response.statusCode).toBe(200);
    expect(response.json<ReleaseStreams>()).toMatchObject({
      canEditStreams: false,
      canEditReleases: false,
    });
  });

  it("shows each schedule's cycles, worked out from its patterns, laid out two years from today", async () => {
    const stream = await liveStream();
    expect(stream.cycles.slice(0, 2)).toEqual([
      expect.objectContaining({
        startsOn: "2027-01-01",
        endsOn: "2027-03-31",
        name: "27.1",
      }),
      expect.objectContaining({ startsOn: "2027-04-01", name: "27.2" }),
    ]);
    const last = stream.cycles.at(-1);
    expect(stream.cyclesUntil).toBe(horizonFrom(today()));
    expect(String(last?.startsOn) <= stream.cyclesUntil).toBe(true);
    expect(String(last?.endsOn) >= stream.cyclesUntil).toBe(true);
  });
});

describe("who may change what", () => {
  let stream: ReleaseStream;
  let release: string;

  beforeAll(async () => {
    stream = await liveStream();
    await draftRelease(stream.id, {
      name: unique("Fictional Guarded"),
      ...firstHalf,
    });
    await approveAll(
      (await readStream(stream.id, planner.cookie)) as ReleaseStream,
    );
    release = String((await readStream(stream.id))?.releases[0]?.id);
  });

  const path = () => `/api/release-streams/${stream.id}`;

  it("shows releases in the change history only to those who see features and releases, and streams also to those who see configuration", async () => {
    const live = await liveStream();
    const name = unique("Fictional Shown");
    await draftRelease(live.id, { name, ...firstHalf });
    await approveAll(
      (await readStream(live.id, planner.cookie)) as ReleaseStream,
    );
    const historyOf = async (permissions: Permission[]) => {
      const reader = await test.signedIn(permissions);
      const response = await test.request(reader.cookie, "GET", "/api/changes");
      return response
        .json<ChangeHistory>()
        .entries.flatMap((entry) => entry.records)
        .map((record) => record.name);
    };

    const configuration = await historyOf(["configuration:view"]);
    const features = await historyOf(["features:view"]);

    expect(configuration).toContain(live.name);
    expect(configuration).not.toContain(name);
    expect(features).toContain(name);
  });

  it("leaves releases out of the streams read by those who see configuration but not features", async () => {
    const live = await liveStream();
    await draftRelease(live.id, {
      name: unique("Fictional Hidden"),
      ...firstHalf,
    });
    await approveAll(
      (await readStream(live.id, planner.cookie)) as ReleaseStream,
    );
    const streamFor = async (permissions: Permission[]) =>
      readStream(live.id, (await test.signedIn(permissions)).cookie);

    const configuration = await streamFor(["configuration:view"]);
    const features = await streamFor(["features:view"]);

    expect(configuration?.cycles.length).toBeGreaterThan(0);
    expect(configuration?.releases).toEqual([]);
    expect(features?.releases).toHaveLength(1);
  });

  it("leaves releases out of a stream answered after a change by one who edits configuration but doesn't see features", async () => {
    const live = await liveStream();
    await draftRelease(live.id, {
      name: unique("Fictional Kept Back"),
      ...firstHalf,
    });
    await approveAll(
      (await readStream(live.id, planner.cookie)) as ReleaseStream,
    );
    const editor = await test.signedIn([
      "configuration:view",
      "configuration:edit",
    ]);

    const response = await test.request(
      editor.cookie,
      "PUT",
      `/api/release-streams/${live.id}`,
      { name: unique("Fictional Renamed Stream") },
    );

    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<{ stream: ReleaseStream }>().stream.releases).toEqual(
      [],
    );
  });

  it("refuses reading streams to those who see neither the plan nor planning configuration", async () => {
    const reader = await test.signedIn("administrator");
    const response = await test.request(
      reader.cookie,
      "GET",
      "/api/release-streams",
    );
    expect(response.statusCode).toBe(403);
  });

  it.each([
    ["changing", "PUT"],
    ["removing", "DELETE"],
  ] as const)(
    "refuses %s a release to those who do not edit the plan",
    async (_name, method) => {
      const response = await test.request(
        configurer.cookie,
        method,
        `${path()}/releases/${release}`,
        method === "PUT" ? { name: "Fictional", ...firstHalf } : undefined,
      );
      expect(response.statusCode).toBe(403);
    },
  );

  it.each([
    ["discarding", "/draft"],
    ["resubmitting", "/draft/rejection"],
  ])(
    "refuses %s a release's draft to those who do not edit the plan",
    async (_name, tail) => {
      const response = await test.request(
        configurer.cookie,
        "DELETE",
        `/api/records/release/${release}${tail}`,
      );
      expect(response.statusCode).toBe(403);
    },
  );
});
