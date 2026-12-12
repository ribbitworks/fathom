// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a planned hire sends beside the published draft it
// stands over.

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

  it("comes as taking that draft back, once its maker discards it privately", async () => {
    // Given a live hire whose target date the editor changes, published
    const id = await liveHire();
    await send(editor, "PATCH", `/api/planned-hires/${id}`, {
      targetDate: "2027-05-01",
    });

    // When the editor discards the change privately
    const discarded = await send(
      editor,
      "DELETE",
      `/api/planned-hires/${id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the editor reads a change holding nothing over the published date
    expect((await hireSeen(id, editor))?.draft).toMatchObject({
      action: "changed",
      changed: [],
      unpublished: true,
      takesBack: true,
      shared: {
        fields: expect.objectContaining({
          targetDate: "2027-05-01",
        }) as unknown,
      },
    });
    await send(editor, "POST", "/api/unpublished/discard");
  });

  it("comes as taking a waiting new hire back, once its maker discards it privately", async () => {
    // Given a hire the editor adds, published and waiting
    const { id } = await draftHire({ targetDate: "2027-04-01" });

    // When the editor discards it privately
    const discarded = await send(
      editor,
      "DELETE",
      `/api/planned-hires/${id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the editor still reads it, as taking back the published addition
    expect(await hireSeen(id, editor)).toMatchObject({
      targetDate: "2027-04-01",
      draft: {
        action: "changed",
        changed: [],
        unpublished: true,
        takesBack: true,
        shared: { action: "created" },
      },
    });
    await send(editor, "POST", "/api/unpublished/discard");
  });

  it("puts the published draft back once its maker discards their taking back of it", async () => {
    // Given a hire whose published target date the editor has taken back privately
    const id = await liveHire();
    await send(editor, "PATCH", `/api/planned-hires/${id}`, {
      targetDate: "2027-05-01",
    });
    const discard = () =>
      send(editor, "DELETE", `/api/planned-hires/${id}/draft`, undefined, {
        publish: false,
      });
    expect((await discard()).statusCode).toBe(200);

    // When the editor discards that again
    const again = await discard();

    // Then the published date is back, with no change of their own
    expect(again.statusCode, again.body).toBe(200);
    const draft = (await hireSeen(id, editor))?.draft;
    expect(draft).toMatchObject({ changed: ["targetDate"] });
    expect(draft?.unpublished).toBeUndefined();
    await send(editor, "POST", "/api/unpublished/discard");
  });
});
