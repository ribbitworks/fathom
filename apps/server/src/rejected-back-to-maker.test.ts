// SPDX-License-Identifier: Apache-2.0

// Integration tests for a rejected draft, against a PostgreSQL server of its own: it goes back to
// each of its makers as their own private change, with the approver's reason, seen by nobody else.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  alice,
  approver,
  bob,
  reader,
  north,
  siteColumn,
  saved,
  send,
  personOf,
  unpublished,
  publish,
  decide,
  draftPeople,
  livePeople,
  startUnpublishedTests,
  closeUnpublishedTests,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

const reason = "Fictional reason to wait";

const reject = async (body: object) => {
  const response = await decide("rejection", { ...body, reason });
  expect(response.statusCode, response.body).toBe(200);
};

describe("a rejected draft", () => {
  it("goes back to each of its makers as their own values, rejected for the reason, and nobody else sees it", async () => {
    // Given a draft Alice and Bob each submitted part of
    const [person = ""] = await livePeople(1);
    const live = await personOf(reader, person);
    const renamed = unique("Fictional Renamed");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: renamed,
    });
    await publish(alice);
    await saved(bob, "PATCH", `/api/people/${person}`, {
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(bob);

    // When it is rejected
    await reject({ people: [person] });

    // Then others see no draft
    const seen = await personOf(reader, person);
    expect(seen).not.toHaveProperty("draft");
    expect(seen?.preferredName).toBe(live?.preferredName);

    // And Alice has her name back, privately, rejected for the reason, without Bob's site
    const alices = await personOf(alice, person);
    expect(alices).toMatchObject({
      preferredName: renamed,
      draft: { unpublished: true, state: "rejected", reason },
    });
    expect(alices?.values[siteColumn.id]).toEqual(live?.values[siteColumn.id]);
    expect(await unpublished(alice)).toEqual([
      { subject: renamed, action: "changed" },
    ]);

    // And Bob has his site back, without Alice's name
    const bobs = await personOf(bob, person);
    expect(bobs).toMatchObject({
      preferredName: live?.preferredName,
      values: { [siteColumn.id]: [north.id] },
      draft: { unpublished: true, state: "rejected", reason },
    });
  });

  it("is submitted again by its maker as a waiting draft", async () => {
    // Given Alice's draft, rejected back to her
    const [person = ""] = await livePeople(1);
    const renamed = unique("Fictional Resent");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: renamed,
    });
    await publish(alice);
    await reject({ people: [person] });

    // When she submits it
    expect(await publish(alice)).toBe(1);

    // Then everyone sees it waiting, no longer rejected
    expect(await personOf(reader, person)).toMatchObject({
      preferredName: renamed,
      draft: { state: "waiting", editors: [alice.name] },
    });
    expect((await personOf(reader, person))?.draft).not.toHaveProperty(
      "reason",
    );
  });

  it("keeps a maker's own later private change over the values it gives back", async () => {
    // Given Alice's submitted name, which she has since changed privately
    const [person = ""] = await livePeople(1);
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: unique("Fictional First"),
      values: { [siteColumn.id]: [north.id] },
    });
    await publish(alice);
    const later = unique("Fictional Later");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: later,
    });

    // When the draft is rejected
    await reject({ people: [person] });

    // Then she keeps her later name, with the site she submitted
    expect(await personOf(alice, person)).toMatchObject({
      preferredName: later,
      values: { [siteColumn.id]: [north.id] },
      draft: { unpublished: true, state: "rejected", reason },
    });
  });

  it("goes back to its maker, not to an approver who holds a change of their own to it", async () => {
    // Given Alice's submitted name, and the approver's own private name for the same person
    const [person = ""] = await livePeople(1);
    const submitted = unique("Fictional Submitted");
    await saved(alice, "PATCH", `/api/people/${person}`, {
      preferredName: submitted,
    });
    await publish(alice);
    const own = unique("Fictional Own");
    await saved(approver, "PATCH", `/api/people/${person}`, {
      preferredName: own,
    });

    // When the approver rejects Alice's draft
    await reject({ people: [person] });

    // Then Alice has her name back, and the approver keeps only their own, never rejected
    expect(await personOf(alice, person)).toMatchObject({
      preferredName: submitted,
      draft: { unpublished: true, state: "rejected", reason },
    });
    expect(await personOf(approver, person)).toMatchObject({
      preferredName: own,
      draft: { unpublished: true, state: "waiting" },
    });
    await send(approver, "POST", "/api/unpublished/discard");
  });

  it("goes back whole to whoever drafted a record's addition", async () => {
    // Given Alice's submitted addition
    const [added = ""] = await draftPeople(alice, ["Fictional Addition"]);
    await publish(alice);

    // When it is rejected
    await reject({ people: [added] });

    // Then only she has it, privately, rejected
    expect(await personOf(reader, added)).toBeUndefined();
    expect(await personOf(alice, added)).toMatchObject({
      draft: {
        action: "created",
        unpublished: true,
        state: "rejected",
        reason,
      },
    });
  });
});
