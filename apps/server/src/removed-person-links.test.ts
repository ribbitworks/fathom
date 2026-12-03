// SPDX-License-Identifier: Apache-2.0

// Tests for what a link to someone since removed tells a role that never saw them.

import { recordKeys } from "@fathom/db";
import type { RecordLookup } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { ok, type User } from "./test-app.ts";
import {
  approver,
  closeFeatureTeamTests,
  editor,
  person,
  planner,
  send,
  startFeatureTeamTests,
  test,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);
afterAll(closeFeatureTeamTests);

it.each([
  ["someone current", {}, "removed"],
  ["someone not yet started", { startDate: "2999-01-01" }, "nothing"],
])(
  "a link to %s, since removed, says so only as the history does",
  async (_, details, result) => {
    // Given
    const id = await person(details);
    const [key] = await test.connection
      .select({ number: recordKeys.keyNumber })
      .from(recordKeys)
      .where(eq(recordKeys.recordId, id));
    await ok(await send(editor, "DELETE", `/api/people/${id}`));
    await ok(
      await send(approver, "POST", "/api/drafts/approval", { people: [id] }),
    );
    // Then
    const linked = async (who: User) =>
      (
        await ok<RecordLookup>(
          await send(who, "GET", `/api/go/person/${String(key?.number)}`),
        )
      ).result;
    expect(await linked(editor)).toBe("removed");
    expect(await linked(planner)).toBe(result);
  },
);
