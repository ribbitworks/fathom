// SPDX-License-Identifier: Apache-2.0

// Tests of the test server's publishing after a change.

import type { Database } from "@fathom/db";
import { describe, expect, it } from "vitest";
import type { App } from "./app.ts";
import { publishingAfter } from "./test-app.ts";

const connection = {
  $count: () => Promise.resolve(0),
} as unknown as Database;
const headers = { cookie: "", origin: "" };
const failedBody = '{"error":"Internal Server Error"}';

function publishing(
  statusCode: number,
  logged: string[],
  loggedWhilePublishing: string[],
): Promise<void> {
  const app = {
    inject: () => {
      logged.push(...loggedWhilePublishing);
      return Promise.resolve({ statusCode, body: failedBody });
    },
  } as unknown as App;
  return publishingAfter(
    app,
    connection,
    headers,
    "POST",
    "/api/people",
    () => logged,
  );
}

describe("publishing after a change in a test", () => {
  it("names only the errors the server logged while a failed publish ran", async () => {
    await expect(
      publishing(500, ["Earlier failure"], ["Publish failure"]),
    ).rejects.toThrow(
      new Error(
        `Publishing after POST /api/people failed: ${failedBody}\nPublish failure`,
      ),
    );
  });

  it("names only the response when the server logged nothing", async () => {
    await expect(publishing(500, ["Earlier failure"], [])).rejects.toThrow(
      new Error(`Publishing after POST /api/people failed: ${failedBody}`),
    );
  });

  it("passes a publish that succeeds, whatever the server logged", async () => {
    await expect(
      publishing(200, ["Earlier failure"], ["Logged failure"]),
    ).resolves.toBeUndefined();
  });
});
