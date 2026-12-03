// SPDX-License-Identifier: Apache-2.0

// Integration tests for publishing private changes to the people and planned hires of a fill made
// since, against a migrated PostgreSQL server.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  ok,
  otherTestPosition,
  publishKeeping,
  unique,
  type User,
} from "./test-app.ts";
import {
  closeFillTests,
  existing,
  filled,
  hire,
  partOfFill,
  person,
  rowOf,
  send,
  startFillTests,
  test,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

const privately = async (who: User, url: string, body: object) =>
  ok(await send(who, "PATCH", url, body, { publish: false }));

const publishing = (who: User) => (body?: object) =>
  send(who, "POST", "/api/unpublished/publish", body);

describe("publishing a private change begun before a fill", () => {
  it("is refused where it changes what the fill set on its person", async () => {
    // Given a private change of someone's position, and a fill since that sets it
    const other = await test.signedIn("workforce-administrator");
    const transfer = await person({ isManager: false });
    const id = await hire({ managerId: await person() });
    await privately(other, `/api/people/${transfer}`, {
      positionId: otherTestPosition,
    });
    await filled(id, existing(transfer));

    // When it is published, keeping its own side of any clash
    const first = await publishing(other)();
    const response =
      "conflicts" in first.json<object>()
        ? await publishKeeping(publishing(other), "mine")
        : first;

    // Then it is refused, as drafting it now is
    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toContain(partOfFill);
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it("is refused where it changes the position of the hire filled", async () => {
    const other = await test.signedIn("workforce-administrator");
    const transfer = await person({ isManager: false });
    const id = await hire({ managerId: await person() });
    await privately(other, `/api/planned-hires/${id}`, {
      positionId: otherTestPosition,
    });
    await filled(id, existing(transfer));

    const response = await publishing(other)();

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toContain(partOfFill);
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it("keeps a change to what the fill doesn't set, as drafting it now does", async () => {
    const other = await test.signedIn("workforce-administrator");
    const transfer = await person({ isManager: false });
    const id = await hire({ managerId: await person() });
    const preferredName = unique("Fictional Renamed");
    await privately(other, `/api/people/${transfer}`, { preferredName });
    await filled(id, existing(transfer));

    await ok(await publishing(other)());

    expect((await rowOf(transfer))?.preferredName).toBe(preferredName);
  });
});
