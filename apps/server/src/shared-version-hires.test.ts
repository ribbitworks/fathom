// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a planned hire sends beside the published draft it
// stands over, and for that draft's discard, which goes for everyone at once.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approver,
  closeHireTests,
  draftHire,
  editor,
  hireSeen,
  liveHire,
  send,
  startHireTests,
} from "./test-hires.ts";

beforeAll(startHireTests);

afterAll(closeHireTests);

const unpublishedCount = async () =>
  (await send(editor, "GET", "/api/unpublished")).json<{ changes: unknown[] }>()
    .changes.length;

describe("a private change to a planned hire over a published draft", () => {
  it("comes with that draft as everyone else sees it", async () => {
    // Given a live hire whose target date the editor changes, published
    const id = await liveHire();
    const moved = await send(editor, "PATCH", `/api/planned-hires/${id}`, {
      targetDate: "2027-05-01",
    });
    expect(moved.statusCode, moved.body).toBe(200);

    // When the approver changes its target date privately
    const mine = await send(
      approver,
      "PATCH",
      `/api/planned-hires/${id}`,
      { targetDate: "2027-06-01" },
      { publish: false },
    );
    expect(mine.statusCode, mine.body).toBe(200);

    // Then the approver's read sends the published date beside it
    const draft = (await hireSeen(id, approver))?.draft;
    expect(draft?.shared).toEqual({
      action: "changed",
      state: "waiting",
      fields: expect.objectContaining({ targetDate: "2027-05-01" }) as unknown,
      changed: ["targetDate"],
      changedBy: { targetDate: expect.any(String) as unknown },
    });
    await send(approver, "POST", "/api/unpublished/discard");
  });

  it("takes that draft away for everyone at once, once its maker discards it", async () => {
    // Given a live hire whose target date the editor changes, published
    const id = await liveHire();
    await send(editor, "PATCH", `/api/planned-hires/${id}`, {
      targetDate: "2027-05-01",
    });

    // When the editor discards the change
    const discarded = await send(
      editor,
      "DELETE",
      `/api/planned-hires/${id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then neither the editor nor the approver reads a draft, and the editor has nothing to submit
    expect((await hireSeen(id, editor))?.draft).toBeUndefined();
    expect((await hireSeen(id, approver))?.draft).toBeUndefined();
    expect(await unpublishedCount()).toBe(0);
  });

  it("takes a waiting new hire away at once, once its maker discards it", async () => {
    // Given a hire the editor adds, published and waiting
    const { id } = await draftHire({ targetDate: "2027-04-01" });

    // When the editor discards it
    const discarded = await send(
      editor,
      "DELETE",
      `/api/planned-hires/${id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then nobody reads it, and the editor has nothing to submit
    expect(await hireSeen(id, editor)).toBeUndefined();
    expect(await hireSeen(id, approver)).toBeUndefined();
    expect(await unpublishedCount()).toBe(0);
  });
});
