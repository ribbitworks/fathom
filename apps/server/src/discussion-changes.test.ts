// SPDX-License-Identifier: Apache-2.0

// Tests for changing messages: editing, deleting, undoing those, and the day's limit on every
// change, against a migrated PostgreSQL server.

import {
  changeSets,
  changes,
  messages,
  plannedHires,
  recordChanges,
} from "@fathom/db";
import { discussionLimits, type Permission } from "@fathom/shared";
import { and, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Transaction } from "./data/changes.ts";
import { noDiscussion, noMessage } from "./data/discussion-access.ts";
import {
  lockHireDiscussion,
  moveHireDiscussion,
} from "./data/message-changes.ts";
import { changedSince } from "./data/undo-records.ts";
import { errorOf, ok } from "./test-app.ts";
import { madeMeanwhile } from "./test-waits.ts";
import {
  changeSetOf,
  closeDiscussionTests,
  deleted,
  discussion,
  edited,
  idOf,
  newFeature,
  newRecord,
  post,
  posted,
  read,
  startDiscussionTests,
  test,
  undone,
  wordsOf,
} from "./test-discussions.ts";

beforeAll(startDiscussionTests);

afterAll(closeDiscussionTests);

// A message locked as a change to it would lock it.
const lockMessage = (id: string) => async (transaction: Transaction) =>
  transaction
    .select({ id: messages.id })
    .from(messages)
    .where(eq(messages.id, id))
    .for("update");

// Moves a message to another feature's discussion.
const moveMessage =
  (id: string, featureId: string) => async (transaction: Transaction) =>
    transaction
      .update(messages)
      .set({ subjectId: featureId })
      .where(eq(messages.id, id));

describe("the day's limit", () => {
  // Changes to messages the account made earlier today, recorded as the history records them.
  async function madeToday(userId: string, total: number) {
    await recordChanges(
      test.connection,
      { userId, roleId: null },
      Array.from({ length: total }, () => ({
        recordType: "message",
        recordId: randomUUID(),
        action: "created" as const,
        field: "body",
        tier: "general" as const,
        oldValue: null,
        newValue: "A fictional note",
      })),
    );
  }

  const messagesMadeBy = async (userId: string) =>
    test.connection.$count(
      changes,
      and(
        eq(changes.recordType, "message"),
        inArray(
          changes.changeSetId,
          test.connection
            .select({ id: changeSets.id })
            .from(changeSets)
            .where(eq(changeSets.madeBy, userId)),
        ),
      ),
    );

  it("refuses the post past the limit", async () => {
    const writer = await test.signedIn("product-manager");
    await madeToday(writer.id, discussionLimits.day);
    const answer = await post(writer.cookie, discussion("feature"));
    expect([answer.statusCode, errorOf(answer)]).toEqual([
      409,
      "Too many messages today",
    ]);
  });

  it("lets only one of several posts at once through at the last place", async () => {
    const writer = await test.signedIn("product-manager");
    await madeToday(writer.id, discussionLimits.day - 1);
    const url = discussion("feature");
    const answers = await Promise.all(
      Array.from({ length: 5 }, async () => post(writer.cookie, url)),
    );
    expect(answers.map(({ statusCode }) => statusCode).sort()).toEqual([
      201, 409, 409, 409, 409,
    ]);
    expect(await messagesMadeBy(writer.id)).toBe(discussionLimits.day);
  });

  it("counts edits, deletions and Undo, refusing each past the limit", async () => {
    const writer = await test.signedIn("product-manager");
    const message = await posted(writer.cookie, discussion("feature"));
    await madeToday(writer.id, discussionLimits.day - 2);
    await ok(await edited(writer.cookie, message.id, "Fictional last one"));
    const answers = [
      await edited(writer.cookie, message.id, "Fictional one too many"),
      await deleted(writer.cookie, message.id),
      await undone(writer.cookie, await changeSetOf(message.id, "created")),
    ];
    expect(
      answers.map((answer) => [answer.statusCode, errorOf(answer)]),
    ).toEqual(answers.map(() => [409, "Too many messages today"]));
  });
});

describe("editing and deleting", () => {
  it("edits the author's own message, keeping both words in the history", async () => {
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const message = await posted(writer.cookie, url, "Fictional first words");
    const answer = await edited(writer.cookie, message.id, "Fictional later");
    const { changeSetId } = await ok<{ changeSetId: string }>(answer);
    const shown = (await read(writer.cookie, url)).messages[0];
    expect([shown?.body, shown?.editedAt === null]).toEqual([
      "Fictional later",
      false,
    ]);
    expect(changeSetId).toBe(await changeSetOf(message.id, "changed"));
    expect((await test.historyOf(message.id)).at(-1)).toMatchObject({
      action: "changed",
      oldValue: "Fictional first words",
      newValue: "Fictional later",
    });
  });

  it("saves nothing for an edit that changes nothing", async () => {
    const writer = await test.signedIn("product-manager");
    const message = await posted(writer.cookie, discussion("feature"), "Same");
    expect(
      await ok<{ changeSetId: string | null }>(
        await edited(writer.cookie, message.id, "Same"),
      ),
    ).toEqual({ changeSetId: null });
  });

  it("deletes a message in place, its words kept only in the history", async () => {
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const message = await posted(writer.cookie, url, "Fictional gone words");
    await ok(await deleted(writer.cookie, message.id));
    expect(await wordsOf(writer.cookie, url, message.id)).toBeNull();
    expect((await test.historyOf(message.id)).at(-1)).toMatchObject({
      action: "deleted",
      oldValue: "Fictional gone words",
      newValue: null,
    });
  });

  it("refuses another's message, a deleted one, and one that isn't, as missing", async () => {
    const writer = await test.signedIn("product-manager");
    const other = await test.signedIn("product-manager");
    const url = discussion("feature");
    const theirs = await posted(writer.cookie, url);
    const gone = await posted(other.cookie, url);
    await ok(await deleted(other.cookie, gone.id));
    const answers = [
      await edited(other.cookie, theirs.id, "Fictional takeover"),
      await deleted(other.cookie, theirs.id),
      await edited(other.cookie, gone.id, "Fictional return"),
      await deleted(other.cookie, gone.id),
      await edited(other.cookie, "not-an-id", "Fictional"),
    ];
    expect(
      answers.map((answer) => [answer.statusCode, errorOf(answer)]),
    ).toEqual(answers.map(() => [404, noMessage]));
  });

  it("refuses the author once they no longer read the discussion", async () => {
    const writer = await test.signedIn([
      "people:view",
      "personal:view",
    ] satisfies Permission[]);
    const message = await posted(writer.cookie, discussion("person"));
    await test.holdOnly(writer.id, ["people:view"]);
    const answer = await edited(writer.cookie, message.id, "Fictional");
    expect([answer.statusCode, errorOf(answer)]).toEqual([404, noDiscussion]);
  });

  it("refuses an edit without words", async () => {
    const writer = await test.signedIn("product-manager");
    const message = await posted(writer.cookie, discussion("feature"));
    const answer = await edited(writer.cookie, message.id, " ");
    expect([answer.statusCode, errorOf(answer)]).toEqual([
      400,
      "Message needed",
    ]);
  });
});

describe("Undo", () => {
  it("undoes a post as a deletion, a deletion by putting the words back, and an edit", async () => {
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const first = await posted(writer.cookie, url, "Fictional undone post");
    await ok(
      await undone(writer.cookie, await changeSetOf(first.id, "created")),
    );
    const second = await posted(writer.cookie, url, "Fictional kept words");
    await ok(await deleted(writer.cookie, second.id));
    await ok(
      await undone(writer.cookie, await changeSetOf(second.id, "deleted")),
    );
    const third = await posted(writer.cookie, url, "Fictional before edit");
    await ok(await edited(writer.cookie, third.id, "Fictional after edit"));
    await ok(
      await undone(writer.cookie, await changeSetOf(third.id, "changed")),
    );
    expect(
      (await read(writer.cookie, url)).messages.map(({ body }) => body),
    ).toEqual([null, "Fictional kept words", "Fictional before edit"]);
  });

  it("lets only the author undo, and not once the message changed since", async () => {
    const writer = await test.signedIn("product-manager");
    const other = await test.signedIn("product-manager");
    const message = await posted(writer.cookie, discussion("feature"));
    const post = await changeSetOf(message.id, "created");
    expect((await undone(other.cookie, post)).statusCode).toBe(403);
    await ok(await edited(writer.cookie, message.id, "Fictional since"));
    const answer = await undone(writer.cookie, post);
    expect([answer.statusCode, errorOf(answer)]).toEqual([409, changedSince]);
  });

  it("refuses the author once they no longer read the discussion, as missing", async () => {
    const writer = await test.signedIn([
      "people:view",
      "personal:view",
    ] satisfies Permission[]);
    const message = await posted(writer.cookie, discussion("person"));
    await test.holdOnly(writer.id, ["people:view"]);
    const answer = await undone(
      writer.cookie,
      await changeSetOf(message.id, "created"),
    );
    expect([answer.statusCode, errorOf(answer)]).toEqual([404, noDiscussion]);
  });
});

describe("changes at once", () => {
  it("finishes more changes at once than the server has database connections", async () => {
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const made = [];
    for (const place of Array.from({ length: 12 }, (_, index) => index)) {
      made.push(
        await posted(writer.cookie, url, `Fictional note ${String(place)}`),
      );
    }
    const answers = await Promise.all(
      made.map(async ({ id }) => edited(writer.cookie, id, "Fictional edit")),
    );
    expect(answers.map(({ statusCode }) => statusCode)).toEqual(
      made.map(() => 200),
    );
  });

  it("refuses an edit to a message moved to another record while it waited, as missing", async () => {
    const writer = await test.signedIn("product-manager");
    const message = await posted(
      writer.cookie,
      discussion("feature", await newFeature()),
    );
    const elsewhere = await newFeature();
    const answer = await madeMeanwhile(
      test.connection,
      lockMessage(message.id),
      async () => edited(writer.cookie, message.id, "Fictional late edit"),
      moveMessage(message.id, elsewhere),
    );
    expect([answer.statusCode, errorOf(answer)]).toEqual([404, noMessage]);
    expect(
      await wordsOf(
        writer.cookie,
        discussion("feature", elsewhere),
        message.id,
      ),
    ).toBe(message.body);
  });

  it("refuses to undo a change to a message moved while it waited", async () => {
    const writer = await test.signedIn("product-manager");
    const message = await posted(
      writer.cookie,
      discussion("feature", await newFeature()),
    );
    const changeSetId = await changeSetOf(message.id, "created");
    const answer = await madeMeanwhile(
      test.connection,
      lockMessage(message.id),
      async () => undone(writer.cookie, changeSetId),
      moveMessage(message.id, await newFeature()),
    );
    expect([answer.statusCode, errorOf(answer)]).toEqual([409, changedSince]);
  });

  it("refuses a post to a planned hire filled while it waited", async () => {
    const writer = await test.signedIn("workforce-administrator");
    const hireId = await newRecord("hire");
    const personId = idOf("person");
    const answer = await madeMeanwhile(
      test.connection,
      async (transaction) => {
        await lockHireDiscussion(transaction, hireId, "approval");
        await transaction
          .update(plannedHires)
          .set({ filledBy: personId })
          .where(eq(plannedHires.id, hireId));
      },
      async () => post(writer.cookie, discussion("hire", hireId)),
      async (transaction) => moveHireDiscussion(transaction, hireId, personId),
    );
    expect([answer.statusCode, errorOf(answer)]).toEqual([404, noDiscussion]);
    expect(
      await test.connection.$count(messages, eq(messages.subjectId, hireId)),
    ).toBe(0);
  });
});
