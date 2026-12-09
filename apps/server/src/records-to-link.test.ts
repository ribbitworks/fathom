// SPDX-License-Identifier: Apache-2.0

// Tests for listing the records a writer may link with #, against a migrated PostgreSQL server: what
// each starting role is offered of every discussed kind, and the access history.

import { accessHistory, recordKeys } from "@fathom/db";
import {
  discussedKindSchema,
  type RecordToLink,
  permissionSchema,
  type RecordKeyKind,
  type Role,
  roleSchema,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./test-app.ts";
import { type KindCase, recordOfEveryKind } from "./test-record-kinds.ts";

let test: TestApp;
let cases: (KindCase & { keyNumber: number })[];

beforeAll(async () => {
  test = await startTestApp();
  const discussed = new Set<RecordKeyKind>(discussedKindSchema.options);
  cases = await Promise.all(
    (await recordOfEveryKind(test.connection))
      .filter(({ kind }) => discussed.has(kind))
      .map(async (each) => ({
        ...each,
        keyNumber: await keyNumberOf(each.kind, each.id),
      })),
  );
});

afterAll(async () => {
  await test.close();
});

async function keyNumberOf(kind: RecordKeyKind, id: string): Promise<number> {
  const [row] = await test.connection
    .select({ keyNumber: recordKeys.keyNumber })
    .from(recordKeys)
    .where(and(eq(recordKeys.kind, kind), eq(recordKeys.recordId, id)));
  if (row === undefined) throw new Error(`${kind} ${id} has no key`);
  return row.keyNumber;
}

async function offeredTo(cookie: string): Promise<RecordToLink[]> {
  const response = await test.request(cookie, "GET", "/api/records/to-link");
  expect(response.statusCode, response.body).toBe(200);
  return response.json<{ records: RecordToLink[] }>().records;
}

describe("the records each starting role may link", () => {
  const readers = new Map<Role, string>();

  beforeAll(async () => {
    for (const role of roleSchema.options) {
      readers.set(role, (await test.signedIn(role)).cookie);
    }
  });

  it.each(roleSchema.options)(
    "offers a %s each record of every discussed kind it is shown, and none other",
    async (role) => {
      // The role is always one of the starting roles.
      // eslint-disable-next-line security/detect-object-injection
      const granted = withImplied(startingRoles[role].permissions);
      const offered = await offeredTo(readers.get(role) ?? "");
      for (const { kind, keyNumber, name, seenBy } of cases) {
        const record = { kind, keyNumber, name };
        if (seenBy(granted)) {
          expect(offered, `${role} offered ${kind}`).toContainEqual(record);
        } else {
          expect(offered, `${role} offered ${kind}`).not.toContainEqual(record);
        }
      }
    },
  );
});

describe("the records to link, in the access history", () => {
  // What the access history holds of an account's, in no order, but its signing in.
  const actionsOf = async (actorId: string) =>
    (
      await test.connection
        .select({ action: accessHistory.action })
        .from(accessHistory)
        .where(eq(accessHistory.actorId, actorId))
    )
      .map(({ action }) => action)
      .filter((action) => action !== "signed-in");

  it("records a read of the hiring plan where it offers a planned hire", async () => {
    const reader = await test.signedIn(permissionSchema.options);
    await offeredTo(reader.cookie);
    expect(await actionsOf(reader.id)).toEqual(["hiring-plan-viewed"]);
  });

  it("records nothing where it offers records but no planned hire", async () => {
    const reader = await test.signedIn(["plan:view"]);
    expect(await offeredTo(reader.cookie)).not.toEqual([]);
    expect(await actionsOf(reader.id)).toEqual([]);
  });
});
