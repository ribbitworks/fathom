// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a planned hire sends beside the published draft it
// stands over, and for that draft's discard, which goes for everyone at once.

import { dataClasses } from "@fathom/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { moveClass } from "./test-app.ts";
import {
  approver,
  closeHireTests,
  draftHire,
  editor,
  hireSeen,
  listColumn,
  liveHire,
  send,
  startHireTests,
  test,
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
      madeBy: expect.any(String) as unknown,
      madeAs: expect.any(String) as unknown,
      madeAt: expect.any(String) as unknown,
      editors: [expect.any(String)],
      othersOnly: true,
    });
    await send(approver, "POST", "/api/unpublished/discard");
  });

  it("comes with that draft's value where the private change sets it back to live", async () => {
    // Given a live hire whose target date the editor changes, published
    const id = await liveHire();
    const liveDate = (await hireSeen(id, approver))?.targetDate;
    await send(editor, "PATCH", `/api/planned-hires/${id}`, {
      targetDate: "2027-05-01",
    });

    // When the approver puts the date back as it is live and renames the hire, privately
    const mine = await send(
      approver,
      "PATCH",
      `/api/planned-hires/${id}`,
      { targetDate: liveDate, name: "Fictional Private Hire" },
      { publish: false },
    );
    expect(mine.statusCode, mine.body).toBe(200);

    // Then the published date still comes beside it
    const shared = (await hireSeen(id, approver))?.draft?.shared;
    expect([shared?.changed, shared?.fields]).toEqual([
      expect.arrayContaining(["targetDate", "name"]),
      expect.objectContaining({ targetDate: "2027-05-01" }),
    ]);
    await send(approver, "POST", "/api/unpublished/discard");
  });

  it("comes with that draft's value though the private change holds only fields the reader can't see", async () => {
    // Given a live hire whose name and value in a Personal list's column the editor changes,
    // published, and an editor of the hiring plan, in General, who doesn't see Personal data
    const { list, choices, field } = await listColumn();
    await moveClass(test, `/api/lists/${list.id}/class`, "personal");
    await moveClass(test, "/api/data-classes/hiringPlan", "general");
    const id = await liveHire();
    const liveName = (await hireSeen(id, approver))?.name;
    await send(editor, "PATCH", `/api/planned-hires/${id}`, {
      name: "Fictional Waiting Hire",
      values: { [field.id]: choices.map((choice) => choice.id) },
    });
    const reader = await test.signedIn(["people:edit", "hiring-plan:edit"]);

    // When that editor puts the name back as it is live, privately
    const mine = await send(
      reader,
      "PATCH",
      `/api/planned-hires/${id}`,
      { name: liveName },
      { publish: false },
    );
    expect(mine.statusCode, mine.body).toBe(200);

    // Then the published name still comes beside it, and the column's value doesn't
    const draft = (await hireSeen(id, reader))?.draft;
    expect(draft).toMatchObject({
      changed: [],
      shared: { changed: ["name"], fields: { name: "Fictional Waiting Hire" } },
    });
    expect(draft?.shared?.fields.values).not.toHaveProperty(field.id);
    await send(reader, "POST", "/api/unpublished/discard");
    await test.connection.delete(dataClasses);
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
