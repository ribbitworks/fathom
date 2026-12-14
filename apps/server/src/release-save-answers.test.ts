// SPDX-License-Identifier: Apache-2.0

// Integration tests that a change to a release stream leaves every record's live state as it was, so
// the records read before it, with their drafts read again, are the records read anew.

import { type ReleaseStream } from "@fathom/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  readDraftsAgain,
  readRecordsState,
  recordKinds,
} from "./data/records.ts";
import type { TestUser } from "./test-app.ts";
import {
  approveAll,
  closeReleaseTests,
  configurer,
  draftRelease,
  liveStream,
  planner,
  readStream,
  startReleaseTests,
  test,
} from "./test-releases.ts";

beforeAll(startReleaseTests);
afterAll(closeReleaseTests);

const release = {
  name: "Fictional Harbour",
  firstCycle: "2027-01-01",
  lastCycle: "2027-04-01",
};

// A live stream of quarters from 2027, with one live release.
async function streamWithRelease(): Promise<ReleaseStream> {
  const stream = await liveStream();
  await draftRelease(stream.id, release);
  await approveAll((await readStream(stream.id)) as ReleaseStream);
  return (await readStream(stream.id)) as ReleaseStream;
}

it.each([
  [
    "adding a release",
    () => planner,
    (stream: ReleaseStream, cookie: string) =>
      draftRelease(
        stream.id,
        {
          name: "Fictional Quay",
          firstCycle: "2027-07-01",
          lastCycle: "2027-10-01",
        },
        cookie,
      ),
  ],
  [
    "renaming a live release",
    () => planner,
    (stream: ReleaseStream, cookie: string) =>
      test.request(
        cookie,
        "PUT",
        `/api/release-streams/${stream.id}/releases/${String(stream.releases[0]?.id)}`,
        { ...release, name: "Fictional Harbour Two" },
      ),
  ],
  [
    "changing a cycle's length",
    () => configurer,
    (stream: ReleaseStream, cookie: string) =>
      test.request(
        cookie,
        "PUT",
        `/api/release-streams/${stream.id}/cycles/2027-04-01/length`,
        { length: 2, later: "move" },
      ),
  ],
])(
  "leaves the records as read before %s, with their drafts read again",
  async (_, editorOf, change) => {
    // Given a live stream with a release, and every record as its editor saw it then
    const stream = await streamWithRelease();
    const editor: TestUser = editorOf();
    const before = await readRecordsState(test.connection, editor.id);

    // When the stream is changed
    const response = await change(stream, editor.cookie);

    // Then those records, with their drafts and keys read again, are the records read anew
    expect(response.statusCode, response.body).toBeLessThan(300);
    const shown = { shown: true };
    expect(
      await readDraftsAgain(
        test.connection,
        editor.id,
        before,
        recordKinds,
        shown,
      ),
    ).toEqual(
      await readRecordsState(test.connection, editor.id, recordKinds, shown),
    );
  },
);
