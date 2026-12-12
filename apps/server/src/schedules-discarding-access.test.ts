// SPDX-License-Identifier: Apache-2.0

// Integration tests for who may discard and resend drafts of schedules and their cycles, by role,
// against a PostgreSQL server.

import { type Role } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, rejectedInPlace } from "./test-app.ts";
import {
  test,
  draftStream,
  draftPattern,
  closeReleaseTests,
  startReleaseTests,
} from "./test-releases.ts";
import {
  scheduleEditors,
  others,
  draftedKinds,
  draftOf,
} from "./test-schedule-access.ts";

beforeAll(startReleaseTests);
afterAll(closeReleaseTests);

describe("who may discard and resend drafts of schedules and their cycles", () => {
  // Another user's draft, rejected where it stands when it is to be resent, as one whose maker is deactivated is.
  const handlings = [
    {
      handling: "discard",
      tail: "/draft",
      rejected: false,
      after: undefined,
      kept: { state: "waiting" },
    },
    {
      handling: "resend",
      tail: "/draft/rejection",
      rejected: true,
      after: { state: "waiting" },
      kept: { state: "rejected" },
    },
  ] as const;
  const cases = (roles: readonly Role[]) =>
    draftedKinds.flatMap(([kind, draft]) =>
      handlings.flatMap((handling) =>
        roles.map((role) => ({ kind, draft, ...handling, role })),
      ),
    );
  const prepare = async (
    draft: () => Promise<{ type: string; id: string }>,
    rejected: boolean,
  ) => {
    const record = await draft();
    if (rejected) await rejectedInPlace(test, record, "Not yet");
    return record;
  };

  // Another's draft of a schedule is discarded only by one who changed it, while one of its cycles is
  // discarded by any role that changes cycles.
  const othersMay = ({ kind, handling }: { kind: string; handling: string }) =>
    kind !== "schedule" || handling !== "discard";

  it.each(cases(scheduleEditors).filter(othersMay))(
    "lets $role $handling another's draft of a $kind",
    async ({ draft, tail, rejected, after, role }) => {
      const record = await prepare(draft, rejected);
      const { cookie } = await test.signedIn(role);

      const response = await test.request(
        cookie,
        "DELETE",
        `/api/records/${record.type}/${record.id}${tail}`,
      );

      expect(response.statusCode, response.body).toBe(200);
      const left = await draftOf(record);
      if (after === undefined) expect(left).toBeUndefined();
      else expect(left).toMatchObject(after);
    },
  );

  it.each([
    ...cases(others(scheduleEditors)),
    ...cases(scheduleEditors).filter((one) => !othersMay(one)),
  ])(
    "refuses $role to $handling another's draft of a $kind",
    async ({ draft, tail, rejected, kept, role }) => {
      const record = await prepare(draft, rejected);
      const { cookie } = await test.signedIn(role);

      const response = await test.request(
        cookie,
        "DELETE",
        `/api/records/${record.type}/${record.id}${tail}`,
      );

      expect(response.statusCode, response.body).toBe(403);
      expect(await draftOf(record)).toMatchObject(kept);
    },
  );

  it("refuses another who changes cycles to discard a new schedule, though its new cycles go with it", async () => {
    // Given a new schedule with its cycles, drafted by the Workforce Administrator
    const stream = await draftStream();
    await draftPattern(stream.id);
    const { cookie } = await test.signedIn("product-manager");

    // When a Product Manager, who changes cycles too, discards the schedule's draft
    const response = await test.request(
      cookie,
      "DELETE",
      `/api/records/release-stream/${stream.id}/draft`,
    );

    // Then they are refused, and the schedule stays
    expect([response.statusCode, errorOf(response)]).toEqual([
      403,
      "Only someone who changed this draft can discard it.",
    ]);
    expect(await draftOf({ type: "release-stream", id: stream.id })).toEqual(
      expect.objectContaining({ action: "created" }),
    );
  });
});
