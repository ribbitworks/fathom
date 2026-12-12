// SPDX-License-Identifier: Apache-2.0

// Integration tests for Submit locked while another account's draft waits, against a PostgreSQL
// server of its own: a private change to a value another's waiting draft changes stays private, and
// names whose draft holds it, until that draft is approved, rejected or its discard is submitted.

import type { UnpublishedPublished } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  alice,
  approver,
  bob,
  changesOf,
  closeUnpublishedTests,
  decide,
  discard,
  keepingSide,
  livePeople,
  personOf,
  publish,
  saved,
  send,
  startUnpublishedTests,
  type User,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

const renamed = (who: User, person: string) =>
  saved(who, "PATCH", `/api/people/${person}`, {
    preferredName: unique("Fictional Renamed"),
  });

const submitted = async (who: User, drafts?: object) => {
  const response = await send(
    who,
    "POST",
    "/api/unpublished/publish",
    drafts === undefined ? undefined : { drafts },
  );
  expect(response.statusCode, response.body).toBe(200);
  return response.json<UnpublishedPublished>();
};

const heldOf = async (who: User) =>
  (await changesOf(who)).map(({ key, heldBy }) => ({
    key,
    names: heldBy?.names,
  }));

// A live person whose name Alice changed and submitted, so her draft waits.
async function waitingRename(): Promise<string> {
  const [person = ""] = await livePeople(1);
  await renamed(alice, person);
  await publish(alice);
  return person;
}

// A live person Bob renamed privately before Alice renamed them and submitted, as the owner's flow
// has it, so Bob's change starts from the live name and Alice's draft waits.
async function bothRename(): Promise<string> {
  const [person = ""] = await livePeople(1);
  await renamed(bob, person);
  await renamed(alice, person);
  await publish(alice);
  return person;
}

describe("Submit while another's draft waits", () => {
  it("leaves a change to a value that draft changes private, naming whose draft holds it", async () => {
    // Given Alice's waiting rename and Bob's own private rename of the same person
    const person = await waitingRename();
    await renamed(bob, person);

    // Then Bob's change names Alice's draft, and his Submit leaves it private
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: [alice.name] },
    ]);
    expect(await submitted(bob)).toEqual({ total: 0, left: 0, waiting: 1 });
    expect(await changesOf(bob)).toHaveLength(1);
    expect((await personOf(approver, person))?.draft?.madeBy).toBe(alice.name);

    await discard(bob);
  });

  it("submits a change to another value of the record, which joins the waiting draft", async () => {
    // Given Alice's waiting rename, and Bob's change to the person's employee ID
    const person = await waitingRename();
    await saved(bob, "PATCH", `/api/people/${person}`, {
      employeeId: unique("E"),
    });

    // Then nothing holds it, and it goes
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: undefined },
    ]);
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });
  });

  it("submits the free changes and leaves the held ones private", async () => {
    // Given Bob's change held by Alice's draft, and one to another person nothing holds
    const held = await waitingRename();
    const [free = ""] = await livePeople(1);
    await renamed(bob, held);
    await renamed(bob, free);

    // Then Submit sends the free one alone
    expect(await submitted(bob)).toEqual({ total: 1, left: 0, waiting: 1 });
    expect((await changesOf(bob)).map(({ key }) => key)).toEqual([
      `person ${held}`,
    ]);

    await discard(bob);
  });

  it("never holds a maker's own values, so they change and submit their draft again", async () => {
    const person = await waitingRename();
    await renamed(alice, person);

    expect(await heldOf(alice)).toEqual([
      { key: `person ${person}`, names: undefined },
    ]);
    expect(await submitted(alice)).toEqual({ total: 1, left: 0 });
  });

  it("frees the value once the draft is approved, then asks which value to keep", async () => {
    // Given Bob's change held by Alice's draft
    const person = await bothRename();

    // When an approver approves Alice's draft
    const approved = await decide("approval", { people: [person] });
    expect(approved.statusCode, approved.body).toBe(200);

    // Then Bob's change is free, and submitting it asks which value to keep
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: undefined },
    ]);
    const asked = await send(bob, "POST", "/api/unpublished/publish");
    expect(asked.statusCode).toBe(409);
    expect(
      asked.json<{ conflicts: { state: string }[] }>().conflicts,
    ).toMatchObject([{ state: "live" }]);
    expect((await keepingSide(bob, "mine")).statusCode).toBe(200);
  });

  it("frees the value once the draft is rejected, and whoever submits first then holds it", async () => {
    // Given Bob's change held by Alice's draft
    const person = await bothRename();

    // When an approver rejects Alice's draft, it is her private change again, and Bob's is free
    const rejected = await decide("rejection", {
      people: [person],
      reason: "Fictional reason",
    });
    expect(rejected.statusCode, rejected.body).toBe(200);
    expect(await heldOf(bob)).toEqual([
      { key: `person ${person}`, names: undefined },
    ]);

    // Then Bob submits first, and Alice's Submit waits for his draft
    expect(await submitted(bob)).toEqual({ total: 1, left: 0 });
    expect(await heldOf(alice)).toEqual([
      { key: `person ${person}`, names: [bob.name] },
    ]);
    expect(await submitted(alice)).toEqual({ total: 0, left: 0, waiting: 1 });

    await discard(alice);
  });

  it("keeps holding the value while the draft's discard is private, and frees it once submitted", async () => {
    // Given Bob's change held by Alice's draft, and Alice's private discard of it
    const person = await waitingRename();
    await renamed(bob, person);
    const discarded = await send(
      alice,
      "DELETE",
      `/api/people/${person}/draft`,
    );
    expect(discarded.statusCode, discarded.body).toBeLessThan(300);

    // Then the value is still held until her discard is submitted
    expect((await heldOf(bob))[0]?.names).toEqual([alice.name]);
    await publish(alice);
    expect((await heldOf(bob))[0]?.names).toBeUndefined();

    await discard(bob);
  });

  it("leaves a change to one record whole and private where the draft holds one of its values", async () => {
    // Given Alice's waiting rename, and Bob's private rename and new employee ID for the person
    const person = await waitingRename();
    await saved(bob, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional Renamed"),
      employeeId: unique("E"),
    });

    // Then Submit sends neither, keeping both values in his change
    expect(await submitted(bob)).toEqual({ total: 0, left: 0, waiting: 1 });
    const [kept] = await changesOf(bob);
    expect(kept?.key).toBe(`person ${person}`);
    expect((await personOf(approver, person))?.draft?.changed).toEqual([
      "preferredName",
    ]);

    await discard(bob);
  });

  it("never holds a take-back of the draft, which the discard rule decides", async () => {
    // Given Bob's private rename, held by Alice's waiting rename, which Bob then takes back
    const person = await bothRename();
    const taken = await send(bob, "DELETE", `/api/people/${person}/draft`);
    expect(taken.statusCode, taken.body).toBeLessThan(300);

    // Then nothing holds it, and Submit asks about Alice's waiting name before taking the draft back
    expect((await heldOf(bob))[0]?.names).toBeUndefined();
    const asked = await send(bob, "POST", "/api/unpublished/publish");
    expect(asked.statusCode, asked.body).toBe(409);
    expect(
      asked.json<{ conflicts: { state: string; by: string | null }[] }>()
        .conflicts,
    ).toMatchObject([{ state: "waiting", by: alice.name }]);
    expect((await keepingSide(bob, "mine")).statusCode).toBe(200);
    expect(await personOf(approver, person)).not.toHaveProperty("draft");
  });

  it("lets an approver with a change held by the draft still decide it", async () => {
    // Given Alice's waiting rename, and the approver's own private rename of the same person
    const person = await waitingRename();
    await renamed(approver, person);
    expect((await heldOf(approver))[0]?.names).toEqual([alice.name]);

    // Then the approver may still approve Alice's draft
    const approved = await decide("approval", { people: [person] });
    expect(approved.statusCode, approved.body).toBe(200);

    await discard(approver);
  });
});
