// SPDX-License-Identifier: Apache-2.0

// Shared setup for the discussion integration tests: a test app with a record of every kind, its
// log's lines, and helpers that post, read, edit, delete and undo messages through the routes.

import { changes } from "@fathom/db";
import type { DiscussedKind, Discussion, Message } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  addingOne,
  approvedPerson,
  ok,
  startTestApp,
  type TestApp,
  unique,
} from "./test-app.ts";
import { type KindCase, recordOfEveryKind } from "./test-record-kinds.ts";

export let test: TestApp;
let cases: KindCase[];
export const logLines: string[] = [];

// Each post costs a read of its record's page, so few messages to a page keep paging tests short.
export const messagesPerPage = 5;

export async function startDiscussionTests(): Promise<void> {
  test = await startTestApp({
    logStream: { write: (line) => logLines.push(line) },
    discussionPage: messagesPerPage,
  });
  cases = await recordOfEveryKind(test.connection);
}

export async function closeDiscussionTests(): Promise<void> {
  await test.close();
}

// The record of a kind every test may post to, with who sees it.
export const caseOf = (kind: DiscussedKind): KindCase => {
  const found = cases.find((each) => each.kind === kind);
  if (found === undefined) throw new Error(`No ${kind} to discuss`);
  return found;
};

export const idOf = (kind: DiscussedKind) => caseOf(kind).id;

export const discussion = (kind: DiscussedKind, id = idOf(kind)) =>
  `/api/discussions/${kind}/${id}`;

export const post = async (
  cookie: string,
  url: string,
  body = "A fictional note",
  options: { publish?: boolean } = {},
) => test.request(cookie, "POST", `${url}/messages`, { body }, options);

// The message posted, which ends the newest page the post answers.
export async function posted(
  cookie: string,
  url: string,
  body?: string,
  options?: { publish?: boolean },
): Promise<Message> {
  const { messages: page } = await ok<Discussion>(
    await post(cookie, url, body, options),
    201,
  );
  const message = page.at(-1);
  if (message === undefined) throw new Error("No message posted");
  return message;
}

export const read = async (cookie: string, url: string, query = "") =>
  ok<Discussion>(await test.request(cookie, "GET", `${url}${query}`));

// What a copied record changes to stay unique among its kind.
const madeUnique = {
  feature: () => ({ name: unique("Fictional Feature") }),
  hire: () => ({ requisition: unique("Fictional Requisition") }),
};

// A record of its own, copied from the kind's record, so its discussion holds only what a test
// posts.
export async function newRecord(
  kind: keyof typeof madeUnique,
): Promise<string> {
  const id = randomUUID();
  const { table, id: copied } = caseOf(kind);
  const [record] = await test.connection
    .select()
    .from(table)
    .where(eq(table.id, copied));
  await test.connection
    .insert(table)
    // The kind is always one of the fixed kinds.
    // eslint-disable-next-line security/detect-object-injection
    .values({ ...record, id, ...madeUnique[kind]() });
  return id;
}

// A customer only drafted to be added, by its drafter, unpublished.
export async function draftedCustomer(
  cookie: string,
): Promise<{ id: string; name: string }> {
  const name = unique("Fictional Customer");
  const added = await test.request(
    cookie,
    "POST",
    "/api/customers",
    addingOne({ name }),
    { publish: false },
  );
  const id = added
    .json<{ plan: { customers: { id: string; name: string }[] } }>()
    .plan.customers.find((customer) => customer.name === name)?.id;
  return { id: String(id), name };
}

// Approves the drafts of the records given, as an approver who sees Personal data.
export async function approved(records: object): Promise<void> {
  const approver = await test.signedIn("engineering-director");
  await ok(
    await test.request(
      approver.cookie,
      "POST",
      "/api/drafts/approval",
      records,
    ),
  );
}

// A fictional person, added by the editor and approved, so they are live with a history of their own.
export const newPerson = async (editor: string) =>
  approvedPerson(test, editor, async (id) => approved({ people: [id] }));

export const newFeature = async () => newRecord("feature");

export const changeSetOf = async (
  messageId: string,
  action: "created" | "changed" | "deleted",
) => {
  const [recorded] = await test.connection
    .select({ changeSetId: changes.changeSetId })
    .from(changes)
    .where(and(eq(changes.recordId, messageId), eq(changes.action, action)));
  return String(recorded?.changeSetId);
};

export const edited = async (cookie: string, messageId: string, body: string) =>
  test.request(cookie, "PATCH", `/api/messages/${messageId}`, { body });

export const deleted = async (cookie: string, messageId: string) =>
  test.request(cookie, "DELETE", `/api/messages/${messageId}`);

export const undone = async (cookie: string, changeSetId: string) =>
  test.request(cookie, "POST", `/api/undo/${changeSetId}`);

export const wordsOf = async (cookie: string, url: string, messageId: string) =>
  (await read(cookie, url)).messages.find(({ id }) => id === messageId)?.body;
