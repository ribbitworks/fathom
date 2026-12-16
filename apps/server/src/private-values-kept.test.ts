// SPDX-License-Identifier: Apache-2.0

// Integration tests that a private value taken back without being submitted never reaches anyone
// else through the change history, however it was taken back, and leaves nobody else thinking its
// maker changed anything, against a PostgreSQL server.

import { draftsAskedOf } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addingOne, testPosition, unique } from "./test-app.ts";
import {
  alice,
  approver,
  bob,
  changesOf,
  closeUnpublishedTests,
  decide,
  discard,
  draftPeople,
  history,
  keepingSide,
  livePeople,
  personOf,
  publish,
  reader,
  saved,
  send,
  startUnpublishedTests,
  undo,
  unpublished,
  user,
  type User,
} from "./test-unpublished.ts";

beforeAll(startUnpublishedTests);

afterAll(closeUnpublishedTests);

// A day nobody else's data holds, Personal, so a reader who sees Personal values would see it.
let days = 0;
const privateDay = () => {
  days += 1;
  return `2019-03-${String(days).padStart(2, "0")}`;
};

const shows = async (who: User, value: string) =>
  JSON.stringify(await history(who)).includes(value);

const change = (who: User, id: string, values: object) =>
  saved(who, "PATCH", `/api/people/${id}`, values);

const rename = async (who: User, id: string) => {
  const name = unique("Fictional Renamed");
  await change(who, id, { preferredName: name });
  return name;
};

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

    await publish(alice);
    expect.soft(await shows(approver, day), "once submitted").toBe(true);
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

  it("stays private once given up for someone else's, as the rest is submitted", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await change(bob, id, { startDate: "2020-01-15" });
    await publish(bob);
    expect((await decide("approval", { people: [id] })).statusCode).toBe(200);
    const name = await rename(alice, id);
    await keepingSide(alice, "theirs");
    expect.soft(await shows(approver, name)).toBe(true);
    expect(await shows(approver, day)).toBe(false);
  });

  it("stays private once its record is removed, as the removal is submitted", async () => {
    const [id] = (await livePeople(1)) as [string];
    const was = String((await personOf(approver, id))?.preferredName);
    const day = privateDay();
    await change(alice, id, { startDate: day });
    const name = await rename(alice, id);
    await saved(alice, "DELETE", `/api/people/${id}`);
    await publish(alice);

    expect.soft(await shows(approver, day)).toBe(false);
    expect.soft(await shows(approver, name)).toBe(false);
    expect((await history(approver))[0]?.records).toEqual([
      expect.objectContaining({ action: "deleted", name: was }),
    ]);
    expect(await shows(alice, name)).toBe(true);
  });

  it("stays private though saved with a value submitted, its maker seeing each step once", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    const name = unique("Fictional Renamed");
    const before = (await history(alice)).length;
    const { changeSetId } = await change(alice, id, {
      startDate: day,
      preferredName: name,
    });
    await change(alice, id, { startDate: null });
    await publish(alice);

    expect.soft(await shows(approver, name)).toBe(true);
    expect.soft(await shows(approver, day)).toBe(false);
    // The name submitted, the day given and the day set back.
    const own = (await history(alice)).slice(
      0,
      (await history(alice)).length - before,
    );
    expect(own).toHaveLength(3);
    expect(JSON.stringify(own)).toContain(day);
    // Undoing the change set it was saved in finds the day set back since.
    expect((await undo(alice, String(changeSetId))).statusCode).toBe(409);
  });

  it("leaves the save that set it back undone as what it submitted", async () => {
    const [id] = (await livePeople(1)) as [string];
    const was = (await personOf(approver, id))?.preferredName;
    await change(alice, id, { startDate: privateDay() });
    const { changeSetId } = await change(alice, id, {
      startDate: null,
      preferredName: unique("Fictional Renamed"),
    });
    await publish(alice);

    const undone = await undo(alice, String(changeSetId));

    expect(undone.statusCode, undone.body).toBe(200);
    await publish(alice);
    const now = await personOf(approver, id);
    expect(now?.draft?.changed ?? []).toEqual([]);
    expect(now?.preferredName).toBe(was);
  });

  it("stays private once undone, redone and given up for someone else's", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    const { changeSetId } = await change(alice, id, { startDate: day });
    const undone = await undo(alice, String(changeSetId));
    const redone = await undo(
      alice,
      undone.json<{ changeSetId: string }>().changeSetId,
    );
    expect(redone.statusCode, redone.body).toBe(200);
    await change(bob, id, { startDate: "2020-01-15" });
    await publish(bob);
    expect((await decide("approval", { people: [id] })).statusCode).toBe(200);
    await rename(alice, id);
    await keepingSide(alice, "theirs");
    expect(await shows(approver, day)).toBe(false);
  });

  it("stays private once set back over someone else's, which others see cleared", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await change(bob, id, { startDate: "2020-01-15" });
    await publish(bob);
    expect((await decide("approval", { people: [id] })).statusCode).toBe(200);
    await change(alice, id, { startDate: null });
    await keepingSide(alice, "mine");

    expect(await shows(approver, day)).toBe(false);
    expect((await history(approver))[0]?.records[0]?.fields).toEqual([
      { field: "startDate", oldValue: "2020-01-15", newValue: null },
    ]);
    expect(await shows(alice, day)).toBe(true);
  });

  // Others still see a value changed to another before it was submitted.
  it("shows once changed to another value and submitted", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await change(alice, id, { startDate: "2020-01-15" });
    await publish(alice);
    expect(await shows(approver, day)).toBe(true);
  });

  it("stays out of the access history, which names only the person", async () => {
    const administrator = await user("administrator");
    const [id, another] = (await livePeople(2)) as [string, string];
    const day = privateDay();
    await change(alice, id, { startDate: day });
    await discard(alice, { people: [id] });
    await rename(alice, another);
    await publish(alice);
    const response = await send(administrator, "GET", "/api/access-history");
    expect(response.statusCode).toBe(200);
    expect(response.body).not.toContain(day);
  });

  it.each([
    [
      "person",
      "/api/people",
      (name: string) => ({
        people: [
          {
            preferredName: name,
            employeeId: unique("E"),
            positionId: testPosition,
          },
        ],
      }),
    ],
    [
      "planned hire",
      "/api/planned-hires",
      (name: string) => ({
        hires: [{ name, positionId: testPosition }],
      }),
    ],
    ["feature team", "/api/feature-teams", (name: string) => ({ name })],
    ["list", "/api/lists", (name: string) => ({ name })],
    [
      "column",
      "/api/people/columns",
      (name: string) => ({ name, type: "text", visibility: "general" }),
    ],
    ["customer", "/api/customers", (name: string) => addingOne({ name })],
  ])(
    "stays private for a %s added, then discarded, as another record is submitted",
    async (_, url, body) => {
      const maker = await user("engineering-director");
      const [another] = (await livePeople(1)) as [string];
      const name = unique("Fictional Withheld");
      await saved(maker, "POST", url, body(name));
      const keys = (await changesOf(maker)).map(({ key }) => key);
      expect(await discard(maker, draftsAskedOf(keys))).toBe(1);
      await rename(maker, another);
      await publish(maker);
      expect.soft(await shows(maker, name), "own").toBe(true);
      for (const other of [approver, reader]) {
        expect(await shows(other, name)).toBe(false);
      }
    },
  );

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

describe("a private value over a draft rejected meanwhile", () => {
  const reject = async (id: string) => {
    const rejected = await decide("rejection", {
      people: [id],
      reason: "Fictional reason",
    });
    expect(rejected.statusCode, rejected.body).toBe(200);
  };

  it("stays private once its record is removed", async () => {
    const [id] = (await livePeople(1)) as [string];
    await change(alice, id, { startDate: "2018-06-01" });
    await publish(alice);
    const name = await rename(alice, id);
    await saved(alice, "DELETE", `/api/people/${id}`);
    await reject(id);
    await publish(alice);
    expect((await personOf(approver, id))?.draft?.action).toBe("deleted");
    expect(await shows(approver, name)).toBe(false);
  });

  it("stays private once set back", async () => {
    const [id] = (await livePeople(1)) as [string];
    const day = privateDay();
    await change(alice, id, { startDate: "2018-06-02" });
    await publish(alice);
    await change(alice, id, { startDate: day });
    await reject(id);
    await change(alice, id, { startDate: "2018-06-02" });
    await publish(alice);
    expect((await personOf(approver, id))?.draft?.changed).toEqual([
      "startDate",
    ]);
    expect(await shows(approver, day)).toBe(false);
  });
});

describe("a value submitted after private changes", () => {
  it("shows others what was submitted, over a draft rejected meanwhile", async () => {
    const [id] = (await livePeople(1)) as [string];
    const was = (await personOf(approver, id))?.preferredName;
    await change(alice, id, { startDate: "2018-05-04" });
    await publish(alice);
    await change(alice, id, { startDate: "2018-05-05" });
    const rejected = await decide("rejection", {
      people: [id],
      reason: "Fictional reason",
    });
    expect(rejected.statusCode, rejected.body).toBe(200);
    await publish(alice);
    const dates = (await history(approver))
      .filter(({ records }) => records.some(({ name }) => name === was))
      .flatMap(({ records }) => records.flatMap(({ fields }) => fields))
      .filter(({ field }) => field === "startDate");
    expect(dates[0]).toEqual({
      field: "startDate",
      oldValue: null,
      newValue: "2018-05-05",
    });
  });

  it("shows a person added once, though removed and put back since", async () => {
    const maker = await user("engineering-director");
    const name = unique("Fictional Added");
    const [id] = (await draftPeople(maker, [name])) as [string];
    await publish(maker);
    await change(maker, id, { startDate: "2018-05-07" });
    const { changeSetId } = await saved<{ changeSetId: string }>(
      maker,
      "DELETE",
      `/api/people/${id}`,
    );
    expect((await undo(maker, changeSetId)).statusCode).toBe(200);
    await publish(maker);
    expect(
      (await history(approver))
        .flatMap(({ records }) => records)
        .filter((record) => record.name === name)
        .map(({ action }) => action),
    ).toEqual(["changed", "created"]);
  });
});

describe("the maker of a change taken back without being submitted", () => {
  it("isn't listed as changing the draft, and may approve it", async () => {
    const checker = await user([
      "people:edit",
      "people:view",
      "people:approve",
      "personal:view",
      "personal:edit",
    ]);
    const [id, another] = (await livePeople(2)) as [string, string];
    await rename(bob, id);
    await publish(bob);
    await change(checker, id, { startDate: privateDay() });
    await change(checker, id, { startDate: null });
    await rename(checker, another);
    await publish(checker);

    expect((await personOf(alice, id))?.draft?.editors).toEqual([bob.name]);
    const approved = await send(checker, "POST", "/api/drafts/approval", {
      people: [id],
    });
    expect(approved.statusCode, approved.body).toBe(200);
  });

  it("isn't named for a field someone else has changed since", async () => {
    const [id] = (await livePeople(1)) as [string];
    await change(alice, id, { startDate: privateDay() });
    await discard(alice, { people: [id] });
    await change(bob, id, { startDate: "2020-01-15" });
    await publish(bob);
    await rename(alice, id);
    expect((await personOf(alice, id))?.draft?.changedBy?.startDate).toBe(
      bob.name,
    );
    await discard(alice);
  });

  it("submits a later change to one record without those once saved with it", async () => {
    const ben = await user(["people:edit", "people:view"]);
    const ids = await draftPeople(ben, [
      unique("Fictional Kai"),
      unique("Fictional Mo"),
    ]);
    const [kai, mo] = ids as [string, string];
    const added = String((await history(ben))[0]?.id);
    await publish(ben);
    expect((await undo(ben, added)).statusCode).toBe(200);
    await discard(ben, { people: [kai, mo] });
    await rename(ben, kai);
    const name = await rename(ben, mo);

    expect(await publish(ben, { people: [kai] })).toBe(1);

    expect((await unpublished(ben)).map(({ subject }) => subject)).toEqual([
      name,
    ]);
  });
});
