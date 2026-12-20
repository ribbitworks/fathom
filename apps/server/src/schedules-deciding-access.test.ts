// SPDX-License-Identifier: Apache-2.0

// Integration tests for who may decide drafts of schedules and their cycles, by role, against a
// PostgreSQL server.

import { type Role } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { test, closeReleaseTests, startReleaseTests } from "./test-releases.ts";
import {
  scheduleApprovers,
  others,
  draftedKinds,
  drafted,
  draftOf,
} from "./test-schedule-access.ts";

beforeAll(startReleaseTests);
afterAll(closeReleaseTests);

describe("who may decide drafts of schedules and their cycles", () => {
  const askings = [
    { asking: "approval", body: {} },
    { asking: "rejection", body: { reason: "Fictional reason" } },
  ] as const;
  const cases = (roles: readonly Role[]) =>
    draftedKinds.flatMap(([kind, draft]) =>
      askings.flatMap(({ asking, body }) =>
        roles.map((role) => ({ kind, draft, asking, body, role })),
      ),
    );

  it.each(cases(scheduleApprovers))(
    "lets $role decide a $kind's draft by $asking",
    async ({ draft, asking, body, role }) => {
      const record = await draft();
      const { cookie } = await test.signedIn(role);

      const response = await test.request(
        cookie,
        "POST",
        `/api/drafts/${asking}`,
        {
          records: [record],
          ...body,
        },
      );

      expect(response.statusCode, response.body).toBe(200);
    },
  );

  it.each(cases(others(scheduleApprovers)))(
    "refuses $role deciding a $kind's draft by $asking",
    async ({ draft, asking, body, role }) => {
      const record = await draft();
      const { cookie } = await test.signedIn(role);

      const response = await test.request(
        cookie,
        "POST",
        `/api/drafts/${asking}`,
        {
          records: [record],
          ...body,
        },
      );

      expect(response.statusCode, response.body).toBe(403);
      expect(await draftOf(record)).toMatchObject({ state: "waiting" });
    },
  );

  it.each([
    ["Approve Plan", ["plan:approve", "features:view"]],
    ["Approve Configuration", ["configuration:approve", "configuration:view"]],
  ] as const)(
    "puts a %s holder's one approval of a schedule's and its cycles' drafts live",
    async (_name, permissions) => {
      const schedule = await drafted.schedule();
      const cycles = await drafted["change of cycles"]();
      const decider = await test.signedIn([...permissions]);

      const response = await test.request(
        decider.cookie,
        "POST",
        "/api/drafts/approval",
        {
          records: [schedule, cycles],
        },
      );

      expect(response.statusCode, response.body).toBe(200);
      expect(await draftOf(schedule)).toBeUndefined();
      expect(await draftOf(cycles)).toBeUndefined();
    },
  );

  it("refuses an Approver of features and releases alone, naming the plan and configuration", async () => {
    const record = await drafted.schedule();
    const decider = await test.signedIn(["features:approve", "features:view"]);

    const response = await test.request(
      decider.cookie,
      "POST",
      "/api/drafts/approval",
      {
        records: [record],
      },
    );

    expect(response.statusCode).toBe(403);
    expect(response.json<{ error: string }>().error).toBe(
      "This role can't approve drafts of the plan or configuration.",
    );
  });
});
