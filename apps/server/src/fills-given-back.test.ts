// SPDX-License-Identifier: Apache-2.0

// Integration tests that discarding a fill's draft gives each other maker back their own changes to
// its records, but nothing of the fill itself, against a migrated PostgreSQL server.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, unique } from "./test-app.ts";
import {
  closeFillTests,
  editor,
  existing,
  filled,
  hire,
  hireOf,
  person,
  rowOf,
  send,
  startFillTests,
  test,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

describe("discarding a fill's draft", () => {
  it("gives someone else's change to its person back to them, without the fill", async () => {
    // Given a transfer filling a hire, and another administrator's rename of them, submitted
    const before = await person();
    const transfer = await person({ isManager: false, managerId: before });
    const id = await hire({ managerId: await person() });
    await filled(id, existing(transfer));
    const other = await test.signedIn("workforce-administrator");
    const renamed = unique("Fictional Renamed");
    await ok(
      await send(other, "PATCH", `/api/people/${transfer}`, {
        preferredName: renamed,
      }),
    );

    // When the filler discards the transfer's draft
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(editor, "DELETE", `/api/people/${transfer}/draft`),
    );

    // Then the fill is gone for everyone, and the rename is the other administrator's private
    // change, under the transfer's manager as before
    expect((await hireOf(id))?.filler).toBeUndefined();
    expect((await rowOf(transfer))?.draft).toBeUndefined();
    const theirs = await rowOf(transfer, other);
    expect(theirs).toMatchObject({
      preferredName: renamed,
      manager: { id: before },
      draft: { unpublished: true, changed: ["preferredName"] },
    });
    expect(theirs?.draft?.shared).toBeUndefined();

    // And the discard can't be undone, as the rename is back with its maker
    const undo = await send(editor, "POST", `/api/undo/${changeSetId}`);
    expect([undo.statusCode, errorOf(undo)]).toEqual([
      409,
      "Its other makers have their parts back, so this can no longer be undone.",
    ]);
  });

  it("gives the filler's own other change back to nobody, as the rest of their draft", async () => {
    // Given a transfer filling a hire, renamed by the filler in the same draft
    const transfer = await person({ isManager: false });
    const id = await hire({ managerId: await person() });
    await filled(id, existing(transfer));
    await ok(
      await send(editor, "PATCH", `/api/people/${transfer}`, {
        preferredName: unique("Fictional Renamed"),
      }),
    );

    // When the filler discards the transfer's draft
    await ok(await send(editor, "DELETE", `/api/people/${transfer}/draft`));

    // Then the whole draft is gone
    expect((await rowOf(transfer))?.draft).toBeUndefined();
    expect((await hireOf(id))?.filler).toBeUndefined();
  });
});
