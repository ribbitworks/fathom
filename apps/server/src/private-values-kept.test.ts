// SPDX-License-Identifier: Apache-2.0

// Integration tests that a private value taken back without being submitted never reaches anyone
// else through the change history, however it was taken back, against a PostgreSQL server.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  alice,
  approver,
  bob,
  closeUnpublishedTests,
  decide,
  discard,
  history,
  livePeople,
  personOf,
  publish,
  saved,
  startUnpublishedTests,
  undo,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

// A day nobody else's data holds, Personal, so a reader who sees Personal values would see it.
let days = 0;
const privateDay = () => {
  days += 1;
  return `2019-03-${String(days).padStart(2, "0")}`;
};

const shows = async (who: typeof alice, value: string) =>
  JSON.stringify(await history(who)).includes(value);

const change = (who: typeof alice, id: string, values: object) =>
  saved(who, "PATCH", `/api/people/${id}`, values);

const rename = (who: typeof alice, id: string) =>
  change(who, id, { preferredName: unique("Fictional Renamed") });

describe("a private value taken back without being submitted", () => {
  it("stays private as the submitted draft under it is discarded, and as that is undone", async () => {
    const [id] = (await livePeople(1)) as [string];
    await rename(bob, id);
    await publish(bob);
    const day = privateDay();
    await change(alice, id, { startDate: day });
    const { changeSetId } = await saved<{ changeSetId: string }>(
      alice,
      "DELETE",
      `/api/people/${id}/draft`,
    );
    expect.soft(await shows(approver, day), "after discard").toBe(false);
    expect((await undo(alice, changeSetId)).statusCode).toBe(200);
    expect.soft(await shows(approver, day), "after undo").toBe(false);
    expect
      .soft((await personOf(approver, id))?.draft?.editors)
      .toEqual([bob.name]);
    expect.soft(await shows(alice, day), "own").toBe(true);
  });

  it("stays private once discarded alone, as another record is submitted", async () => {
    const [id, another] = (await livePeople(2)) as [string, string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await saved(alice, "DELETE", `/api/people/${id}/draft`);
    await rename(alice, another);
    await publish(alice);
    expect(await shows(approver, day)).toBe(false);
  });

  it("stays private once chosen to discard, as another record is submitted", async () => {
    const [id, another] = (await livePeople(2)) as [string, string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await discard(alice, { people: [id] });
    await rename(alice, another);
    await publish(alice);
    expect(await shows(approver, day)).toBe(false);
  });

  it("stays private once set back, as the same record is submitted", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await change(alice, id, { startDate: null });
    await rename(alice, id);
    await publish(alice);
    expect(await shows(approver, day)).toBe(false);
  });

  it("stays private once set back, as another record is submitted", async () => {
    const [id, another] = (await livePeople(2)) as [string, string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await change(alice, id, { startDate: null });
    await rename(alice, another);
    await publish(alice);
    expect(await shows(approver, day)).toBe(false);
  });

  it("stays private once undone, as the same record is submitted", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    const { changeSetId } = await change(alice, id, { startDate: day });
    expect((await undo(alice, String(changeSetId))).statusCode).toBe(200);
    await rename(alice, id);
    await publish(alice);
    expect(await shows(approver, day)).toBe(false);
  });

  it("stays private once changed again, as the same record is submitted", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await change(alice, id, { startDate: "2020-01-15" });
    await publish(alice);
    expect(await shows(approver, day)).toBe(false);
  });

  it.each(["approval", "rejection"] as const)(
    "stays private through the %s of the draft under it",
    async (asking) => {
      const [id, another] = (await livePeople(2)) as [string, string];
      await rename(bob, id);
      await publish(bob);
      const day = privateDay();
      await change(alice, id, { startDate: day });
      const decided = await decide(asking, {
        people: [id],
        ...(asking === "rejection" ? { reason: "Fictional reason" } : {}),
      });
      expect(decided.statusCode, decided.body).toBe(200);
      expect.soft(await shows(approver, day), "after decision").toBe(false);
      await rename(alice, another);
      await publish(alice, { people: [another] });
      expect.soft(await shows(approver, day), "after submit").toBe(false);
    },
  );
});
