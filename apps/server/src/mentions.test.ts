// SPDX-License-Identifier: Apache-2.0

// Tests for mentions of accounts in messages, against a migrated PostgreSQL server: who may be
// mentioned, how mentions follow a message's edits, deletion and Undo, and each account's own list.

import {
  accessHistory,
  features,
  mentions as mentionRows,
  messages,
  userRoles,
} from "@fathom/db";
import {
  type Mentionable,
  mentionLimits,
  mentionMarkdown,
  mentionOutsider,
  type MentionCount,
  type Mentions,
  type NamedAccounts,
  publishBeforeMentioning,
  tooManyMentions,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { actorFor } from "./access.ts";
import { noDiscussion } from "./data/discussion-access.ts";
import { nameOf } from "./data/mention-changes.ts";
import { readKeyNumber } from "./data/record-keys.ts";
import { rolesReadTogether } from "./data/mention-readers.ts";
import { findStartingRole } from "./data/roles.ts";
import { errorOf, ok } from "./test-app.ts";
import {
  caseOf,
  changeSetOf,
  closeDiscussionTests,
  deleted,
  discussion,
  draftedCustomer,
  edited,
  newFeature,
  newPerson,
  post,
  posted,
  startDiscussionTests,
  test,
  undone,
} from "./test-discussions.ts";

beforeAll(startDiscussionTests);

afterAll(closeDiscussionTests);

// Accounts that see the plan's features, and their discussions.
const featureReader = async () => test.signedIn("product-manager");

// An account that sees no feature.
const peopleOnly = async () => test.signedIn(["people:view"]);

const mentioning = (...accounts: { id: string }[]) =>
  `Fictional words for ${accounts.map(({ id }) => mentionMarkdown(id, "Someone")).join(" and ")}`;

const listed = async (cookie: string, query = "") =>
  ok<Mentions>(await test.request(cookie, "GET", `/api/mentions${query}`));

const newCount = async (cookie: string) =>
  (
    await ok<MentionCount>(
      await test.request(cookie, "GET", "/api/mentions/count"),
    )
  ).new;

const rowsOf = async (messageId: string) =>
  (
    await test.connection
      .select({ userId: mentionRows.userId })
      .from(mentionRows)
      .where(eq(mentionRows.messageId, messageId))
  ).map(({ userId }) => userId);

describe("mentioning an account", () => {
  it("lists the mention for the account, new until it opens the discussion, and among the new ones only until then", async () => {
    // Given a writer, and a reader of the feature
    const writer = await featureReader();
    const reader = await featureReader();
    const id = await newFeature();
    const url = discussion("feature", id);

    // When the writer mentions the reader
    const message = await posted(writer.cookie, url, mentioning(reader));

    // Then the reader's list holds it, new, with its record, author and words
    const before = await newCount(reader.cookie);
    const { mentions } = await listed(reader.cookie);
    expect(mentions[0]).toMatchObject({
      messageId: message.id,
      kind: "feature",
      recordId: id,
      keyNumber: await readKeyNumber(test.connection, "feature", id),
      start: "Fictional words for @Someone",
      isNew: true,
    });
    expect(mentions[0]?.authorName).toMatch(/^Fictional User/u);
    expect(before).toBeGreaterThan(0);
    const newOnes = async () =>
      (await listed(reader.cookie, "?new=true")).mentions.map(
        ({ messageId }) => messageId,
      );
    expect(await newOnes()).toContain(message.id);

    // And opening the discussion clears it
    const marked = await test.request(reader.cookie, "PUT", `${url}/read`, {
      messageId: message.id,
    });
    expect(marked.statusCode).toBe(204);
    expect(await newCount(reader.cookie)).toBe(before - 1);
    expect((await listed(reader.cookie)).mentions[0]?.isNew).toBe(false);
    expect(await newOnes()).not.toContain(message.id);
  });

  it("refuses an account that doesn't read the discussion, naming the record", async () => {
    const writer = await featureReader();
    const outsider = await peopleOnly();
    const { id, name } = caseOf("feature");
    const refused = await post(
      writer.cookie,
      discussion("feature", id),
      mentioning(outsider),
    );
    expect([refused.statusCode, errorOf(refused)]).toEqual([
      409,
      mentionOutsider(name),
    ]);
  });

  it(`refuses more than ${String(mentionLimits.message)} accounts in a message`, async () => {
    const writer = await featureReader();
    const many = Array.from({ length: mentionLimits.message + 1 }, (_, at) => ({
      id: `fictional-${String(at)}`,
    }));
    const refused = await post(
      writer.cookie,
      discussion("feature"),
      mentioning(...many),
    );
    expect([refused.statusCode, errorOf(refused)]).toEqual([
      409,
      tooManyMentions,
    ]);
  });

  it("refuses mentions on a record only the writer has drafted, until it is published", async () => {
    const drafter = await test.signedIn("product-manager");
    const reader = await featureReader();
    const { id, name } = await draftedCustomer(drafter.cookie);
    const refused = await post(
      drafter.cookie,
      discussion("customer", id),
      mentioning(reader),
      { publish: false },
    );
    expect([refused.statusCode, errorOf(refused)]).toEqual([
      409,
      publishBeforeMentioning(name),
    ]);
  });
});

describe("a mention as its message changes", () => {
  it("goes when an edit takes it out, comes when an edit adds it, returns with Undo, and goes when an edit names nobody", async () => {
    // Given a message mentioning one reader
    const writer = await featureReader();
    const [first, second] = [await featureReader(), await featureReader()];
    const url = discussion("feature", await newFeature());
    const message = await posted(writer.cookie, url, mentioning(first));

    // When an edit mentions the second instead
    await ok(await edited(writer.cookie, message.id, mentioning(second)));

    // Then only the second is mentioned
    expect(await rowsOf(message.id)).toEqual([second.id]);

    // And undoing the edit mentions the first again
    await ok(
      await undone(writer.cookie, await changeSetOf(message.id, "changed")),
    );
    expect(await rowsOf(message.id)).toEqual([first.id]);

    // And an edit naming nobody leaves no mention
    await ok(await edited(writer.cookie, message.id, "Fictional words alone"));
    expect(await rowsOf(message.id)).toEqual([]);
  });

  it("is new when an edit adds it to a message already read, and reading up to an earlier message leaves a later one new", async () => {
    // Given a reader who has read a discussion of two messages, neither mentioning them
    const writer = await featureReader();
    const reader = await featureReader();
    const url = discussion("feature", await newFeature());
    const earlier = await posted(writer.cookie, url, "Fictional words alone");
    const later = await posted(writer.cookie, url, "Fictional words again");
    const read = async (messageId: string) =>
      test.request(reader.cookie, "PUT", `${url}/read`, { messageId });
    await read(later.id);
    const before = await newCount(reader.cookie);

    // When edits mention the reader in both
    await ok(await edited(writer.cookie, earlier.id, mentioning(reader)));
    await ok(await edited(writer.cookie, later.id, mentioning(reader)));

    // Then both are new
    expect(await newCount(reader.cookie)).toBe(before + 2);

    // And reading up to the earlier leaves the later new
    await read(earlier.id);
    const isNew = new Map(
      (await listed(reader.cookie)).mentions.map((mention) => [
        mention.messageId,
        mention.isNew,
      ]),
    );
    expect([isNew.get(earlier.id), isNew.get(later.id)]).toEqual([false, true]);
  });

  it("never mentions the message's own writer", async () => {
    const writer = await featureReader();
    const url = discussion("feature", await newFeature());
    const message = await posted(writer.cookie, url, mentioning(writer));
    expect(await rowsOf(message.id)).toEqual([]);
  });

  it("keeps a mention of someone who no longer reads the discussion when an edit leaves it in", async () => {
    const writer = await featureReader();
    const reader = await featureReader();
    const url = discussion("feature", await newFeature());
    const message = await posted(writer.cookie, url, mentioning(reader));
    await test.holdOnly(reader.id, ["people:view"]);
    await ok(
      await edited(writer.cookie, message.id, `${mentioning(reader)}, edited`),
    );
    expect(await rowsOf(message.id)).toEqual([reader.id]);
  });

  it("stays when its message is deleted, without its words and never new, and Undo brings it back", async () => {
    const writer = await featureReader();
    const reader = await featureReader();
    const url = discussion("feature", await newFeature());
    const message = await posted(writer.cookie, url, mentioning(reader));
    const before = await newCount(reader.cookie);
    await ok(await deleted(writer.cookie, message.id));
    const gone = (await listed(reader.cookie)).mentions.find(
      ({ messageId }) => messageId === message.id,
    );
    expect([gone?.start, gone?.isNew, await newCount(reader.cookie)]).toEqual([
      null,
      false,
      before - 1,
    ]);
    await ok(
      await undone(writer.cookie, await changeSetOf(message.id, "deleted")),
    );
    expect(await newCount(reader.cookie)).toBe(before);
  });
});

describe("naming a refusal's record", () => {
  it("answers a record the writer isn't shown as no discussion", async () => {
    const actor = actorFor(
      { id: randomUUID(), name: "Fictional Writer", email: "" },
      "product-manager",
    );
    await expect(
      nameOf(test.connection, actor, { kind: "feature", id: randomUUID() }),
    ).rejects.toThrow(noDiscussion);
  });
});

describe("who may be mentioned", () => {
  it("offers every account that reads the discussion but the writer, by its default role, never its address", async () => {
    // Given a writer, more readers than the picker shows at once, one holding a second role that
    // reads features, an account that sees no feature, and one holding a role with no permissions
    const writer = await featureReader();
    const readers = await Promise.all(
      Array.from({ length: mentionLimits.offered + 1 }, featureReader),
    );
    const [reader] = readers as [(typeof readers)[number]];
    await test.connection.insert(userRoles).values({
      userId: reader.id,
      roleId: await findStartingRole(test.connection, "executive"),
      isDefault: false,
    });
    const outsiders = [await peopleOnly(), await test.signedIn([])];
    const url = discussion("feature", await newFeature());

    // When the writer asks who may be mentioned
    const { accounts } = await ok<Mentionable>(
      await test.request(writer.cookie, "GET", `${url}/mentionable`),
    );

    // Then every reader is offered once, by name and default role alone, and nobody else
    const ids = accounts.map(({ id }) => id);
    expect(ids).toEqual(expect.arrayContaining(readers.map(({ id }) => id)));
    expect(ids.filter((id) => id === reader.id)).toHaveLength(1);
    expect(accounts.find(({ id }) => id === reader.id)?.role).toBe(
      "Product Manager",
    );
    expect(Object.keys(accounts[0] ?? {})).toEqual(["id", "name", "role"]);
    expect(ids).not.toContain(writer.id);
    for (const { id } of outsiders) expect(ids).not.toContain(id);
  });

  it("offers a reader of every role that reads the discussion, more roles than are read at once", async () => {
    // Given more roles than are read together, each held by one reader
    const writer = await featureReader();
    const readers = [];
    for (let made = 0; made < rolesReadTogether + 2; made += 1) {
      readers.push(await test.signedIn(["features:view"]));
    }
    const url = discussion("feature", await newFeature());

    // Then each reader is offered
    const { accounts } = await ok<Mentionable>(
      await test.request(writer.cookie, "GET", `${url}/mentionable`),
    );
    expect(accounts.map(({ id }) => id)).toEqual(
      expect.arrayContaining(readers.map(({ id }) => id)),
    );
  });

  it("names each account that reads the discussion or that its messages mention, and whether it reads it now", async () => {
    // Given a reader, an account mentioned that no longer reads the discussion, and an account
    // never mentioned that doesn't read it
    const writer = await featureReader();
    const reader = await featureReader();
    const former = await featureReader();
    const outsider = await peopleOnly();
    const id = await newFeature();
    await posted(writer.cookie, discussion("feature", id), mentioning(former));
    await test.holdOnly(former.id, ["people:view"]);

    // When the writer asks for their names
    const named = await ok<NamedAccounts>(
      await test.request(writer.cookie, "POST", "/api/accounts/named", {
        kind: "feature",
        id,
        accounts: [reader.id, former.id, outsider.id, "fictional-nobody"],
      }),
    );

    // Then the reader and the account mentioned are named, and nobody else
    expect(
      named.accounts.map(({ id: account, reads }) => [account, reads]),
    ).toEqual(
      expect.arrayContaining([
        [reader.id, true],
        [former.id, false],
      ]),
    );
    expect(named.accounts).toHaveLength(2);
    const none = await ok<NamedAccounts>(
      await test.request(writer.cookie, "POST", "/api/accounts/named", {
        kind: "feature",
        id,
        accounts: [],
      }),
    );
    expect(none.accounts).toEqual([]);
  });

  it("offers nobody on a record only the asker has drafted", async () => {
    const drafter = await test.signedIn("product-manager");
    const { id } = await draftedCustomer(drafter.cookie);
    const offered = await ok<Mentionable>(
      await test.request(
        drafter.cookie,
        "GET",
        `${discussion("customer", id)}/mentionable`,
      ),
    );
    expect(offered.accounts).toEqual([]);
  });

  it("answers a discussion the asker doesn't read as missing", async () => {
    const outsider = await peopleOnly();
    const url = discussion("feature");
    const answers = await Promise.all([
      test.request(outsider.cookie, "GET", `${url}/mentionable`),
      test.request(
        outsider.cookie,
        "GET",
        `/api/discussions/nothing/${caseOf("feature").id}/mentionable`,
      ),
      test.request(outsider.cookie, "POST", "/api/accounts/named", {
        kind: "feature",
        id: caseOf("feature").id,
        accounts: [],
      }),
    ]);
    expect(
      answers.map((answer) => [answer.statusCode, errorOf(answer)]),
    ).toEqual([
      [404, noDiscussion],
      [404, noDiscussion],
      [404, noDiscussion],
    ]);
  });
});

describe("an account's mentions", () => {
  it("leaves out those in discussions it no longer reads, and records reading a person's", async () => {
    // Given a reader of people mentioned on a person's discussion
    const writer = await test.signedIn("engineering-director");
    const reader = await test.signedIn("engineering-director");
    const personId = await newPerson(writer.cookie);
    const message = await posted(
      writer.cookie,
      discussion("person", personId),
      mentioning(reader),
    );

    // When the reader lists their mentions
    const { mentions } = await listed(reader.cookie);

    // Then it is listed by the person's key, and reading its words is recorded
    expect(
      mentions.find(({ messageId }) => messageId === message.id)?.keyNumber,
    ).toBe(await readKeyNumber(test.connection, "person", personId));
    const recorded = await test.connection
      .select({ subjectId: accessHistory.subjectId })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, reader.id),
          eq(accessHistory.action, "discussion-read"),
        ),
      );
    expect(recorded.map(({ subjectId }) => subjectId)).toContain(personId);

    // And once the reader switches to a role that doesn't see people, it is neither listed nor
    // counted
    const featuresAlone = await findStartingRole(
      test.connection,
      "product-manager",
    );
    await test.connection.insert(userRoles).values({
      userId: reader.id,
      roleId: featuresAlone,
      isDefault: false,
    });
    const switched = await test.request(
      reader.cookie,
      "PUT",
      "/api/session/role",
      { roleId: featuresAlone },
    );
    expect(switched.statusCode).toBe(204);
    expect(
      (await listed(reader.cookie)).mentions.map(({ messageId }) => messageId),
    ).not.toContain(message.id);
    expect(await newCount(reader.cookie)).toBe(0);

    // And once its only role doesn't read people's discussions, the same
    await test.holdOnly(reader.id, ["features:view"]);
    expect(
      (await listed(reader.cookie)).mentions.map(({ messageId }) => messageId),
    ).not.toContain(message.id);
  });

  it("reads past mentions it hides to fill a page", async () => {
    // Given a page's worth and one more of mentions in a discussion the reader reads, and newer
    // ones on a feature removed since
    const writer = await featureReader();
    const reader = await featureReader();
    const id = await newFeature();
    const { page } = mentionLimits;
    const mentionsOn = async (subjectId: string, from: number) => {
      const made = await test.connection
        .insert(messages)
        .values(
          Array.from({ length: page + 1 }, () => ({
            subjectKind: "feature",
            subjectId,
            authorId: writer.id,
            body: "Fictional words",
          })),
        )
        .returning({ id: messages.id });
      await test.connection.insert(mentionRows).values(
        made.map(({ id: messageId }, at) => ({
          messageId,
          userId: reader.id,
          mentionedAt: new Date(Date.UTC(2090, 0, 1, 0, 0, from + at)),
        })),
      );
    };
    await mentionsOn(id, 0);
    const removed = await newFeature();
    await test.connection.delete(features).where(eq(features.id, removed));
    await mentionsOn(removed, page + 1);

    // When the reader lists them
    const first = await listed(reader.cookie);

    // Then the first page is full of those shown, with more after it
    expect([first.mentions.length, first.olderBefore]).toEqual([page, true]);
    expect(new Set(first.mentions.map(({ recordId }) => recordId))).toEqual(
      new Set([id]),
    );

    // And the next page holds the last
    const next = await listed(
      reader.cookie,
      `?before=${String(first.mentions.at(-1)?.messageId)}`,
    );
    expect([next.mentions.length, next.olderBefore]).toEqual([1, false]);
  });

  it("refuses to be asked for new mentions in any words but true", async () => {
    const reader = await featureReader();
    const asked = await test.request(
      reader.cookie,
      "GET",
      "/api/mentions?new=false",
    );
    expect(asked.statusCode).toBe(400);
  });

  it("pages from the newest, the next page from before the last shown", async () => {
    const writer = await featureReader();
    const reader = await featureReader();
    const url = discussion("feature", await newFeature());
    const first = await posted(writer.cookie, url, mentioning(reader));
    const second = await posted(writer.cookie, url, mentioning(reader));
    const newest = await listed(reader.cookie);
    expect(newest.mentions.map(({ messageId }) => messageId)).toEqual([
      second.id,
      first.id,
    ]);
    expect(newest.olderBefore).toBe(false);
    const older = await listed(reader.cookie, `?before=${second.id}`);
    expect(older.mentions.map(({ messageId }) => messageId)).toEqual([
      first.id,
    ]);
    expect((await listed(reader.cookie, "?before=not-an-id")).mentions).toEqual(
      [],
    );
  });
});
