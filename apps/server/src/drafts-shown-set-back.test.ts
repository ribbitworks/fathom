// SPDX-License-Identifier: Apache-2.0

// Integration tests that each page read shows a user their private change setting a value back to
// live over another's submitted draft, as it shows a person's, so Drafts lists it.

import type { Choice, List } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  alice,
  bob,
  closeUnpublishedTests,
  decide,
  liveList,
  livePeople,
  personalColumn,
  personOf,
  publish,
  readPeople,
  saved,
  send,
  startUnpublishedTests,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

const listsOf = async (who: typeof bob) =>
  (await send(who, "GET", "/api/lists")).json<{ lists: List[] }>().lists;
const listOf = async (who: typeof bob, id: string) =>
  (await listsOf(who)).find((list) => list.id === id);
const choiceOf = async (who: typeof bob, listId: string, id: string) =>
  (await listOf(who, listId))?.choices.find((choice) => choice.id === id);

// Bob's change sets back what Alice submitted, so it stays private while her draft waits.
const bobsSetBack = { unpublished: true };

describe("a private change setting a value back over another's submitted draft", () => {
  it("shows on a person, as each kind below should", async () => {
    const [person = ""] = await livePeople(1);
    const live = (await personOf(alice, person))?.preferredName;
    const body = (preferredName: unknown) => ({ preferredName });
    await saved(alice, "PATCH", `/api/people/${person}`, body(unique("A")));
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, body(live));

    expect((await personOf(bob, person))?.draft).toMatchObject(bobsSetBack);
  });

  it("shows on a choice", async () => {
    const { list, choices } = await liveList(["Fictional Harbour"]);
    const [harbour] = choices as [Choice];
    const path = `/api/lists/${list.id}/choices/${harbour.id}`;
    await saved(alice, "PUT", path, { label: unique("Fictional Renamed") });
    await publish(alice);
    await saved(bob, "PUT", path, { label: harbour.label });

    expect((await choiceOf(bob, list.id, harbour.id))?.draft).toMatchObject(
      bobsSetBack,
    );
    // And the rules still see Alice's draft alone, so it can be approved
    const approved = await decide("approval", { choices: [harbour.id] });
    expect(approved.statusCode, approved.body).toBe(200);
  });

  it("shows on a list", async () => {
    const { list } = await liveList([]);
    const path = `/api/lists/${list.id}`;
    await saved(alice, "PUT", path, { name: unique("Fictional Renamed") });
    await publish(alice);
    await saved(bob, "PUT", path, { name: list.name });

    expect((await listOf(bob, list.id))?.draft).toMatchObject(bobsSetBack);
  });

  it("shows on a list's order", async () => {
    const { list, choices } = await liveList(["First", "Second"]);
    const [first, second] = choices as [Choice, Choice];
    const path = `/api/lists/${list.id}/choices/${first.id}/position`;
    await saved(alice, "PUT", path, { after: second.id });
    await publish(alice);
    await saved(bob, "PUT", path, { after: null });

    expect((await listOf(bob, list.id))?.orderDraft).toMatchObject(bobsSetBack);
  });

  it("shows on a column", async () => {
    const { column } = await personalColumn();
    const path = `/api/people/columns/${column.id}`;
    const body = (name: string) => ({ name, listId: column.listId });
    await saved(alice, "PUT", path, body(unique("Fictional Renamed")));
    await publish(alice);
    await saved(bob, "PUT", path, body(column.name));

    const { fields } = await readPeople(bob);
    expect(fields.find(({ id }) => id === column.id)?.draft).toMatchObject(
      bobsSetBack,
    );
  });

  it("shows on the planning settings", async () => {
    const path = "/api/planning-settings";
    const read = async () =>
      (await send(bob, "GET", path)).json<{
        focusPercent: number;
        draft?: object;
      }>();
    const { focusPercent } = await read();
    await saved(alice, "PATCH", path, { focusPercent: focusPercent - 5 });
    await publish(alice);
    await saved(bob, "PATCH", path, { focusPercent });

    expect((await read()).draft).toMatchObject(bobsSetBack);
  });
});
