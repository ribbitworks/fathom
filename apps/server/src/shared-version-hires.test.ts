// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a planned hire sends beside the published draft it
// stands over.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approver,
  closeHireTests,
  editor,
  hireSeen,
  liveHire,
  send,
  startHireTests,
} from "./test-hires.ts";

beforeAll(startHireTests);

afterAll(closeHireTests);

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
      changedBy: { targetDate: expect.any(String) as unknown },
    });
    await send(approver, "POST", "/api/unpublished/discard");
  });
});
