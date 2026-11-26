// SPDX-License-Identifier: Apache-2.0

// Shared setup for the tests of lists with meanings: a test server, its accounts, the hiring
// states' list and helpers to change it.

import { listItems, lists } from "@fathom/db";
import type { Choice, List } from "@fathom/shared";
import { asc, eq } from "drizzle-orm";
import { expect } from "vitest";
import { type Method, startTestApp, type TestApp } from "./test-app.ts";

export let test: TestApp;
export let editor: { id: string; cookie: string };
export let approver: { id: string; cookie: string };
export let states: { id: string };
export let proposed: string;
export let open: string;

export async function startListMeaningTests(): Promise<void> {
  test = await startTestApp();
  editor = await test.signedIn("workforce-administrator");
  approver = await test.signedIn("engineering-director");
  const [list] = await test.connection
    .select({ id: lists.id })
    .from(lists)
    .where(eq(lists.builtIn, "hiring-states"));
  states = list as { id: string };
  const choices = await test.connection
    .select({ id: listItems.id, meaning: listItems.meaning })
    .from(listItems)
    .where(eq(listItems.listId, states.id))
    .orderBy(asc(listItems.position));
  proposed = String(choices.find(({ meaning }) => meaning === "proposed")?.id);
  open = String(choices.find(({ meaning }) => meaning === "open")?.id);
}

export async function closeListMeaningTests(): Promise<void> {
  await test.close();
}

export const send = (
  method: Method,
  url: string,
  body?: object,
  who = editor,
  options?: { publish?: boolean },
) => test.request(who.cookie, method, url, body, options);

export async function readList(id: string): Promise<List> {
  const response = await send("GET", "/api/lists");
  return response
    .json<{ lists: List[] }>()
    .lists.find((list) => list.id === id) as List;
}

export async function addStates(
  choices: { label: string; meaning?: string | null }[],
): Promise<{ choices: Choice[]; changeSetId: string }> {
  const response = await send("POST", `/api/lists/${states.id}/choices`, {
    choices,
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ choices: Choice[]; changeSetId: string }>();
}

export const choiceUrl = (id: string) =>
  `/api/lists/${states.id}/choices/${id}`;

export const retire = (id: string, retired = true) =>
  send("PUT", `${choiceUrl(id)}/retired`, { retired });

export const approve = (body: object) =>
  send("POST", "/api/drafts/approval", body, approver);

export const discard = (id: string) => send("DELETE", `${choiceUrl(id)}/draft`);

// Discards whatever drafts the tests left on the hiring states, so each starts from the list as
// Fathom builds it in.
export async function discardAll(): Promise<void> {
  const list = await readList(states.id);
  for (const choice of [...list.choices].reverse()) {
    if (choice.draft !== undefined) await discard(choice.id);
  }
}

export const liveMeaning = async (id: string) => {
  const [row] = await test.connection
    .select({ meaning: listItems.meaning, retired: listItems.retired })
    .from(listItems)
    .where(eq(listItems.id, id));
  return row;
};
