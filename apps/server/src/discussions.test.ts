// SPDX-License-Identifier: Apache-2.0

// Tests for discussions on records, against a migrated PostgreSQL server.

import { accessHistory, dataClasses, messages, users } from "@fathom/db";
import {
  type DiscussedKind,
  discussedKindSchema,
  type Message,
  type MessageCounts,
  type Permission,
  type Role,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { noDiscussion, noMessage } from "./data/discussion-access.ts";
import { addingOne, errorOf, missingRecord, ok, unique } from "./test-app.ts";
import {
  caseOf,
  closeDiscussionTests,
  discussion,
  edited,
  idOf,
  logLines,
  newFeature,
  post,
  messagesPerPage,
  posted,
  read,
  startDiscussionTests,
  test,
} from "./test-discussions.ts";

beforeAll(startDiscussionTests);

afterAll(closeDiscussionTests);

// The reads of a record the access history holds for an account, leaving out its sign-ins.
const readsRecorded = async (actorId: string) =>
  test.connection
    .select({
      action: accessHistory.action,
      subjectId: accessHistory.subjectId,
    })
    .from(accessHistory)
    .where(
      and(
        eq(accessHistory.actorId, actorId),
        inArray(accessHistory.action, [
          "discussion-read",
          "hiring-plan-viewed",
          "personal-viewed",
        ]),
      ),
    );

const everyRoute = () => {
  const url = discussion("feature");
  return [
    ["GET", url],
    ["POST", `${url}/messages`],
    ["PUT", `${url}/read`],
    ["GET", "/api/discussions/counts/feature"],
  ] as const;
};

describe("as each starting role", () => {
  const roles = Object.keys(startingRoles) as Role[];
  const kinds = discussedKindSchema.options;
  // What a kind's discussions need beyond seeing the record, with the default classes: Personal for
  // a person's, and the hiring plan as well for a planned hire's.
  const needs: Partial<Record<DiscussedKind, readonly Permission[]>> = {
    person: ["personal:view"],
    hire: ["personal:view", "hiring-plan:view", "confidential:view"],
  };
  const allowed = (role: Role, kind: DiscussedKind) => {
    // The role and kind are always ones of the fixed lists.
    // eslint-disable-next-line security/detect-object-injection
    const permissions = withImplied(startingRoles[role].permissions);
    const seen = caseOf(kind).seenBy(permissions);
    // eslint-disable-next-line security/detect-object-injection
    const classes = needs[kind] ?? [];
    return seen && classes.every((need) => permissions.includes(need));
  };

  it.each(roles)("reads, posts, marks read and counts as %s", async (role) => {
    const reader = await test.signedIn(role);
    const writer = await test.signedIn("workforce-administrator");
    for (const kind of kinds) {
      const url = discussion(kind);
      const reads = allowed(role, kind);
      const theirs = await posted(writer.cookie, url);
      const opened = await test.request(reader.cookie, "GET", url);
      const written = await post(reader.cookie, url);
      const marked = await test.request(reader.cookie, "PUT", `${url}/read`, {
        messageId: theirs.id,
      });
      const counted = await ok<MessageCounts>(
        await test.request(
          reader.cookie,
          "GET",
          `/api/discussions/counts/${kind}`,
        ),
      );
      expect([
        kind,
        opened.statusCode,
        written.statusCode,
        marked.statusCode,
      ]).toEqual(reads ? [kind, 200, 201, 204] : [kind, 404, 404, 404]);
      expect(counted.counts.some(({ id }) => id === idOf(kind))).toBe(reads);
      for (const answer of [opened, written]) {
        expect(answer.body).not.toContain("@");
      }
      if (!reads) {
        expect(errorOf(opened)).toBe(noDiscussion);
      }
    }
  });

  it("refuses every route signed out", async () => {
    for (const [method, address] of everyRoute()) {
      expect((await test.request("", method, address, {})).statusCode).toBe(
        401,
      );
    }
  });

  it("refuses every route to an account that must change its password", async () => {
    const reader = await test.signedIn("product-manager");
    await test.connection
      .update(users)
      .set({ mustChangePassword: true })
      .where(eq(users.id, reader.id));
    for (const [method, address] of everyRoute()) {
      expect(
        (await test.request(reader.cookie, method, address, {})).statusCode,
      ).toBe(403);
    }
  });
});

describe("refused as missing", () => {
  it("answers a record nobody made, an unknown kind and a bad ID alike", async () => {
    const reader = await test.signedIn("product-manager");
    const answers = await Promise.all(
      [
        discussion("feature", missingRecord),
        `/api/discussions/list/${missingRecord}`,
        discussion("feature", "not-an-id"),
      ].map(async (url) => test.request(reader.cookie, "GET", url)),
    );
    expect(
      answers.map((answer) => [answer.statusCode, errorOf(answer)]),
    ).toEqual(answers.map(() => [404, noDiscussion]));
  });

  it("answers a page from a message that isn't in the discussion as missing", async () => {
    const reader = await test.signedIn("product-manager");
    const url = discussion("feature");
    for (const query of [
      `?before=${missingRecord}`,
      `?at=${missingRecord}`,
      "?before=not-an-id",
    ]) {
      const answer = await test.request(reader.cookie, "GET", `${url}${query}`);
      expect([answer.statusCode, errorOf(answer)]).toEqual([404, noMessage]);
    }
  });

  it("refuses a page asked for both before and around a message", async () => {
    const reader = await test.signedIn("product-manager");
    const answer = await test.request(
      reader.cookie,
      "GET",
      `${discussion("feature")}?before=${missingRecord}&at=${missingRecord}`,
    );
    expect(answer.statusCode).toBe(400);
  });

  it("answers a read another site's page starts as missing, recording nothing", async () => {
    const reader = await test.signedIn("workforce-administrator");
    for (const site of ["cross-site", "same-site"]) {
      const answer = await test.app.inject({
        method: "GET",
        url: discussion("person"),
        headers: { cookie: reader.cookie, "sec-fetch-site": site },
      });
      expect([answer.statusCode, errorOf(answer)]).toEqual([404, noDiscussion]);
    }
    expect(await readsRecorded(reader.id)).toEqual([]);
  });

  it("refuses a role on the next request once it loses Personal", async () => {
    const reader = await test.signedIn([
      "people:view",
      "personal:view",
    ] satisfies Permission[]);
    const url = discussion("person");
    expect((await test.request(reader.cookie, "GET", url)).statusCode).toBe(
      200,
    );
    await test.holdOnly(reader.id, ["people:view"]);
    expect((await test.request(reader.cookie, "GET", url)).statusCode).toBe(
      404,
    );
  });

  it("refuses an account once deactivated", async () => {
    const reader = await test.signedIn("product-manager");
    await test.connection
      .update(users)
      .set({ deactivatedAt: new Date() })
      .where(eq(users.id, reader.id));
    expect(
      (await test.request(reader.cookie, "GET", discussion("feature")))
        .statusCode,
    ).toBe(401);
  });
});

describe("a class made stricter", () => {
  afterAll(async () => {
    await test.connection
      .delete(dataClasses)
      .where(eq(dataClasses.field, "personDiscussions"));
  });

  it("refuses a reader without the new class, and drops people from their counts", async () => {
    // Given
    const reader = await test.signedIn([
      "people:view",
      "personal:view",
    ] satisfies Permission[]);
    const writer = await test.signedIn("workforce-administrator");
    await posted(writer.cookie, discussion("person"));
    // When
    await test.connection
      .insert(dataClasses)
      .values({ field: "personDiscussions", dataClass: "confidential" });
    // Then
    expect(
      (await test.request(reader.cookie, "GET", discussion("person")))
        .statusCode,
    ).toBe(404);
    expect(
      await ok<MessageCounts>(
        await test.request(
          reader.cookie,
          "GET",
          "/api/discussions/counts/person",
        ),
      ),
    ).toEqual({ counts: [] });
  });
});

describe("posting and reading", () => {
  it("reads a post back with its author's name and time, and records it in the history", async () => {
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const message = await posted(writer.cookie, url, "Fictional **plan**");
    const { messages: shown } = await read(writer.cookie, url);
    const [author] = await test.connection
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, writer.id));
    expect(shown).toEqual([
      {
        ...message,
        authorName: author?.name,
        own: true,
        body: "Fictional **plan**",
        isNew: false,
      },
    ]);
    expect(await test.historyOf(message.id)).toEqual([
      expect.objectContaining({
        action: "created",
        field: "body",
        tier: "general",
        newValue: "Fictional **plan**",
        madeBy: writer.id,
      }),
    ]);
  });

  it("refuses a message without words, in a message's words", async () => {
    const writer = await test.signedIn("product-manager");
    const answer = await post(writer.cookie, discussion("feature"), " ");
    expect([answer.statusCode, errorOf(answer)]).toEqual([
      400,
      "Message needed",
    ]);
  });

  it("pages back from the newest, missing none across a post made between pages", async () => {
    // Given
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const total = messagesPerPage + 5;
    for (let at = 0; at < total; at += 1) {
      await posted(writer.cookie, url, `Fictional note ${String(at)}`);
    }
    // When
    const newest = await read(writer.cookie, url);
    await posted(writer.cookie, url, "Fictional note after");
    const first = newest.messages[0];
    const older = await read(
      writer.cookie,
      url,
      `?before=${String(first?.id)}`,
    );
    // Then
    expect(newest.messages).toHaveLength(messagesPerPage);
    expect([newest.olderBefore, older.olderBefore, older.newerAfter]).toEqual([
      true,
      false,
      true,
    ]);
    expect(
      [...older.messages, ...newest.messages].map(({ body }) => body),
    ).toEqual(
      Array.from({ length: total }, (_, at) => `Fictional note ${String(at)}`),
    );
  });

  it("opens the messages around one older than the newest page", async () => {
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const sent: Message[] = [];
    for (let at = 0; at < messagesPerPage * 2 + 2; at += 1) {
      sent.push(
        await posted(writer.cookie, url, `Fictional note ${String(at)}`),
      );
    }
    // Under half a page in, so the page around it starts with the first message.
    const target = sent[Math.floor(messagesPerPage / 2)];
    const around = await read(writer.cookie, url, `?at=${String(target?.id)}`);
    expect(around.messages.map(({ id }) => id)).toEqual(
      sent.slice(0, messagesPerPage).map(({ id }) => id),
    );
    expect([around.olderBefore, around.newerAfter]).toEqual([false, true]);
  });

  it("opens a whole page around a message in the middle of a long discussion", async () => {
    // Given a discussion three pages long
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const sent: Message[] = [];
    for (let at = 0; at < messagesPerPage * 3; at += 1) {
      sent.push(
        await posted(writer.cookie, url, `Fictional note ${String(at)}`),
      );
    }

    // When it is opened at the middle message
    const middle = Math.floor(sent.length / 2);
    const around = await read(
      writer.cookie,
      url,
      `?at=${String(sent.at(middle)?.id)}`,
    );

    // Then a whole page shows, the message and those after it taking the larger half
    const before = Math.floor(messagesPerPage / 2);
    expect(around.messages.map(({ id }) => id)).toEqual(
      sent
        .slice(middle - before, middle - before + messagesPerPage)
        .map(({ id }) => id),
    );
    expect([around.olderBefore, around.newerAfter]).toEqual([true, true]);
  });

  it("has a discussion for a record only drafted to be added, read by its draft's readers", async () => {
    const drafter = await test.signedIn("product-manager");
    const name = unique("Fictional Customer");
    const added = await test.request(
      drafter.cookie,
      "POST",
      "/api/customers",
      addingOne({ name }),
      { publish: false },
    );
    const id = added
      .json<{ plan: { customers: { id: string; name: string }[] } }>()
      .plan.customers.find((customer) => customer.name === name)?.id;
    const url = discussion("customer", String(id));
    await posted(drafter.cookie, url, undefined, { publish: false });
    const other = await test.signedIn("product-manager");
    expect((await read(drafter.cookie, url)).messages).toHaveLength(1);
    expect((await test.request(other.cookie, "GET", url)).statusCode).toBe(404);
  });
});

describe("what is new", () => {
  it("marks another's message new until read up to it, leaving one posted after new", async () => {
    // Given
    const writer = await test.signedIn("product-manager");
    const reader = await test.signedIn("product-manager");
    const id = await newFeature();
    const url = discussion("feature", id);
    const first = await posted(writer.cookie, url);
    await posted(reader.cookie, url);
    const counted = async () =>
      (
        await ok<MessageCounts>(
          await test.request(
            reader.cookie,
            "GET",
            "/api/discussions/counts/feature",
          ),
        )
      ).counts.find((each) => each.id === id);
    // When
    const beforeReading = await counted();
    await read(reader.cookie, url);
    const afterOpening = await counted();
    const marked = await test.request(reader.cookie, "PUT", `${url}/read`, {
      messageId: first.id,
    });
    await posted(writer.cookie, url);
    const afterMarking = await counted();
    // Then
    expect(marked.statusCode).toBe(204);
    expect([beforeReading, afterOpening, afterMarking]).toEqual([
      { id, messages: 2, new: 1 },
      { id, messages: 2, new: 1 },
      { id, messages: 3, new: 1 },
    ]);
  });

  it("refuses marking read up to a message of another discussion", async () => {
    const writer = await test.signedIn("product-manager");
    const elsewhere = await posted(
      writer.cookie,
      discussion("feature", await newFeature()),
    );
    const answer = await test.request(
      writer.cookie,
      "PUT",
      `${discussion("feature", await newFeature())}/read`,
      { messageId: elsewhere.id },
    );
    expect(answer.statusCode).toBe(404);
  });

  it("never counts a deleted message", async () => {
    const writer = await test.signedIn("product-manager");
    const reader = await test.signedIn("product-manager");
    const id = await newFeature();
    const message = await posted(writer.cookie, discussion("feature", id));
    await test.connection
      .update(messages)
      .set({ body: null, deletedAt: new Date() })
      .where(eq(messages.id, message.id));
    const { counts } = await ok<MessageCounts>(
      await test.request(
        reader.cookie,
        "GET",
        "/api/discussions/counts/feature",
      ),
    );
    expect(counts.find((each) => each.id === id)).toBeUndefined();
  });
});

describe("the access history", () => {
  it("records reading a person's discussion once a day, naming them", async () => {
    const reader = await test.signedIn("workforce-administrator");
    await read(reader.cookie, discussion("person"));
    await read(reader.cookie, discussion("person"));
    expect(await readsRecorded(reader.id)).toEqual([
      { action: "discussion-read", subjectId: idOf("person") },
    ]);
  });

  it("records reading a planned hire's discussion as viewing the hiring plan", async () => {
    const reader = await test.signedIn("workforce-administrator");
    await read(reader.cookie, discussion("hire"));
    expect(await readsRecorded(reader.id)).toEqual([
      { action: "hiring-plan-viewed", subjectId: null },
    ]);
  });

  it("records nothing for a feature's", async () => {
    const reader = await test.signedIn("workforce-administrator");
    await read(reader.cookie, discussion("feature"));
    expect(await readsRecorded(reader.id)).toEqual([]);
  });
});

describe("the log", () => {
  it("never holds a message's words, posted or edited", async () => {
    const writer = await test.signedIn("product-manager");
    const url = discussion("feature", await newFeature());
    const marker = unique("Fictional Secret Remark");
    const message = await posted(writer.cookie, url, marker);
    await read(writer.cookie, url);
    const editMarker = unique("Fictional Edited Remark");
    await ok(await edited(writer.cookie, message.id, editMarker));
    const logged = logLines.join("\n");
    expect(logged).toContain("/api/discussions/");
    expect(logged).not.toContain(marker);
    expect(logged).not.toContain(editMarker);
  });
});
