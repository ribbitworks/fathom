// SPDX-License-Identifier: Apache-2.0

// Tests that a planned hire's discussion moves to the person who fills it, once the fill is
// approved, against a migrated PostgreSQL server.

import { messages } from "@fathom/db";
import type { Discussion, MessageCounts } from "@fathom/shared";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { noDiscussion } from "./data/discussion-access.ts";
import { lockHireDiscussion } from "./data/message-changes.ts";
import { errorOf, ok, testPosition } from "./test-app.ts";
import {
  approve,
  approved,
  closeFillTests,
  editor,
  existing,
  filled,
  hire,
  open,
  person,
  send,
  startFillTests,
  test,
} from "./test-fills.ts";
import { madeMeanwhile } from "./test-waits.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

describe("a filled hire's discussion", () => {
  it("moves to the person who fills it once the fill is approved, still read up to where it was", async () => {
    // Given
    const id = await hire();
    const filler = await person({ isManager: false });
    const reader = await test.signedIn("workforce-administrator");
    const onHire = `/api/discussions/hire/${id}`;
    const onPerson = `/api/discussions/person/${filler}`;
    const posted = await ok<Discussion>(
      await send(editor, "POST", `${onHire}/messages`, {
        body: "A fictional welcome",
      }),
      201,
    );
    const marked = await send(reader, "PUT", `${onHire}/read`, {
      messageId: posted.messages.at(-1)?.id,
    });
    expect(marked.statusCode).toBe(204);
    // When
    await filled(id, existing(filler));
    const beforeApproval = await ok<Discussion>(
      await send(editor, "GET", onHire),
    );
    await approved({ plannedHires: [id] });
    // Then
    expect(beforeApproval.messages).toHaveLength(1);
    const moved = await ok<Discussion>(await send(editor, "GET", onPerson));
    expect(moved.messages.map(({ body }) => body)).toEqual([
      "A fictional welcome",
    ]);
    const left = await send(editor, "GET", onHire);
    expect([left.statusCode, errorOf(left)]).toEqual([404, noDiscussion]);
    const { counts } = await ok<MessageCounts>(
      await send(reader, "GET", "/api/discussions/counts/person"),
    );
    expect(counts.find((each) => each.id === filler)).toEqual({
      id: filler,
      messages: 1,
      new: 0,
    });
  });

  it("moves a message posted while the fill's approval waited", async () => {
    const id = await hire();
    const filler = await person({ isManager: false });
    await filled(id, existing(filler));
    const answer = await madeMeanwhile(
      test.connection,
      async (transaction) => lockHireDiscussion(transaction, id, "post"),
      async () => approve({ plannedHires: [id] }),
      async (transaction) =>
        transaction.insert(messages).values({
          id: randomUUID(),
          subjectKind: "hire",
          subjectId: id,
          authorId: editor.id,
          body: "A fictional late note",
        }),
    );
    expect(answer.statusCode, answer.body).toBe(200);
    const moved = await ok<Discussion>(
      await send(editor, "GET", `/api/discussions/person/${filler}`),
    );
    expect(moved.messages.map(({ body }) => body)).toEqual([
      "A fictional late note",
    ]);
  });

  it("is open on a planned hire only drafted to be added", async () => {
    const { ids } = await ok<{ ids: string[] }>(
      await send(editor, "POST", "/api/planned-hires", {
        hires: [
          { positionId: testPosition, targetDate: "2099-03-15", stateId: open },
        ],
      }),
      201,
    );
    const answer = await send(
      editor,
      "POST",
      `/api/discussions/hire/${String(ids[0])}/messages`,
      { body: "A fictional welcome" },
    );
    expect(answer.statusCode, answer.body).toBe(201);
  });
});
