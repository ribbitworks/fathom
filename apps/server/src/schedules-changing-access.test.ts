// SPDX-License-Identifier: Apache-2.0

// Integration tests for who may change schedules and their cycles, by role, against a PostgreSQL
// server.

import { type ReleaseStream } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type TestApp, unique } from "./test-app.ts";
import {
  test,
  configurer,
  quarters,
  readStreams,
  readStream,
  approveAll,
  liveStream,
  closeReleaseTests,
  startReleaseTests,
} from "./test-releases.ts";
import { scheduleEditors, others } from "./test-schedule-access.ts";

beforeAll(startReleaseTests);
afterAll(closeReleaseTests);

// Each change to a schedule or its cycles, sent to a live quarterly schedule, retired first when
// restoring it, with the status it is answered with when allowed.
const scheduleChanges: {
  name: string;
  retired?: boolean;
  status: number;
  send: (
    cookie: string,
    stream: ReleaseStream,
  ) => ReturnType<TestApp["request"]>;
}[] = [
  {
    name: "adding a schedule",
    status: 201,
    send: (cookie) =>
      test.request(cookie, "POST", "/api/release-streams", {
        name: unique("Fictional Added"),
      }),
  },
  {
    name: "renaming a schedule",
    status: 200,
    send: (cookie, stream) =>
      test.request(cookie, "PUT", `/api/release-streams/${stream.id}`, {
        name: unique("Fictional Renamed"),
      }),
  },
  {
    name: "retiring a schedule",
    status: 200,
    send: (cookie, stream) =>
      test.request(cookie, "PUT", `/api/release-streams/${stream.id}/retired`, {
        retired: true,
      }),
  },
  {
    name: "restoring a schedule",
    retired: true,
    status: 200,
    send: (cookie, stream) =>
      test.request(cookie, "PUT", `/api/release-streams/${stream.id}/retired`, {
        retired: false,
      }),
  },
  {
    name: "ending a schedule",
    status: 200,
    send: (cookie, stream) =>
      test.request(cookie, "PUT", `/api/release-streams/${stream.id}/ends-on`, {
        endsOn: "2031-12-31",
      }),
  },
  {
    name: "adding a change of cycles",
    status: 201,
    send: (cookie, stream) =>
      test.request(
        cookie,
        "POST",
        `/api/release-streams/${stream.id}/patterns`,
        {
          ...quarters,
          startsOn: "2027-07-01",
          length: 6,
        },
      ),
  },
  {
    name: "changing a change of cycles",
    status: 200,
    send: (cookie, stream) =>
      test.request(
        cookie,
        "PUT",
        `/api/release-streams/${stream.id}/patterns/${String(stream.patterns[0]?.id)}`,
        { ...quarters, naming: "Q{N} {YYYY}" },
      ),
  },
  {
    name: "removing a change of cycles",
    status: 200,
    send: (cookie, stream) =>
      test.request(
        cookie,
        "DELETE",
        `/api/release-streams/${stream.id}/patterns/${String(stream.patterns[0]?.id)}`,
      ),
  },
  {
    name: "changing one cycle's length",
    status: 200,
    send: (cookie, stream) =>
      test.request(
        cookie,
        "PUT",
        `/api/release-streams/${stream.id}/cycles/2027-04-01/length`,
        { length: 2, later: "move" },
      ),
  },
];

describe("who may change schedules and their cycles", () => {
  const allowed = scheduleChanges.flatMap((change) =>
    scheduleEditors.map((role) => ({ ...change, role })),
  );
  const refused = scheduleChanges.flatMap((change) =>
    others(scheduleEditors).map((role) => ({ ...change, role })),
  );

  it.each(allowed)(
    "allows $name to $role",
    async ({ role, retired, status, send }) => {
      const stream = await liveStream();
      if (retired === true) {
        await test.request(
          configurer.cookie,
          "PUT",
          `/api/release-streams/${stream.id}/retired`,
          { retired: true },
        );
        await approveAll((await readStream(stream.id)) as ReleaseStream);
      }
      const { cookie } = await test.signedIn(role);

      const response = await send(
        cookie,
        (await readStream(stream.id)) as ReleaseStream,
      );

      expect(response.statusCode, response.body).toBe(status);
    },
  );

  it.each(refused)(
    "refuses $name to $role, changing nothing",
    async ({ role, send }) => {
      const stream = await liveStream();
      const { cookie } = await test.signedIn(role);

      const response = await send(cookie, stream);

      expect(response.statusCode, response.body).toBe(403);
      expect(await readStream(stream.id)).toEqual(stream);
    },
  );

  it.each(scheduleEditors)(
    "tells %s they may change schedules",
    async (role) => {
      const { cookie } = await test.signedIn(role);
      expect((await readStreams(cookie)).canEditStreams).toBe(true);
    },
  );

  it.each(others(scheduleEditors).filter((role) => role !== "administrator"))(
    "tells %s they may not change schedules",
    async (role) => {
      const { cookie } = await test.signedIn(role);
      expect((await readStreams(cookie)).canEditStreams).toBe(false);
    },
  );

  it("refuses changing a schedule to one who edits the plan but sees neither features nor planning configuration", async () => {
    const stream = await liveStream();
    const editor = await test.signedIn(["plan:edit"]);

    const response = await test.request(
      editor.cookie,
      "PUT",
      `/api/release-streams/${stream.id}`,
      { name: unique("Fictional Unseen") },
    );

    expect(response.statusCode).toBe(403);
  });
});
