// SPDX-License-Identifier: Apache-2.0

// What tests of people on given days share: the clock fixed on one day, Fathom started with the
// Workforce Administrator signed in, and approving a person's draft as the Engineering Director.

import { expect, vi } from "vitest";
import { startTestApp, type TestApp } from "./test-app.ts";

export const today = "2026-06-15";

export let test: TestApp;
export let cookie = "";

// The server takes today's date from the clock, so the tests fix it, to give the same days on every
// run.
export async function startDayTests(): Promise<void> {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${today}T12:00:00.000Z`));
  test = await startTestApp();
  ({ cookie } = await test.signedIn("workforce-administrator"));
}

export async function closeDayTests(): Promise<void> {
  await test.close();
  vi.useRealTimers();
}

export async function approved(id: string): Promise<void> {
  const approver = await test.signedIn("engineering-director");
  const response = await test.request(
    approver.cookie,
    "POST",
    "/api/drafts/approval",
    { people: [id] },
  );
  expect(response.statusCode, response.body).toBe(200);
}
