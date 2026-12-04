// SPDX-License-Identifier: Apache-2.0

// Tests for a person's position and manager mark kept by day, against a migrated PostgreSQL server:
// the value in force on each day, an approved change kept from today, and a past position kept from
// being removed.

import { datedValues, listItems, lists } from "@fathom/db";
import type { Person } from "@fathom/shared";
import { and, asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { keepDatedDetails } from "./data/dated-values.ts";
import { readLive } from "./data/people-reads.ts";
import {
  approvedPerson,
  errorOf,
  otherTestPosition,
  startTestApp,
  type TestApp,
  testPosition,
  unique,
} from "./test-app.ts";

// The server takes today's date from the clock, so the tests fix it, to give the same days on every
// run.
vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(new Date("2026-06-15T12:00:00.000Z"));
const today = "2026-06-15";

let test: TestApp;
let cookie = "";

beforeAll(async () => {
  test = await startTestApp();
  ({ cookie } = await test.signedIn("workforce-administrator"));
});

afterAll(async () => {
  await test.close();
  vi.useRealTimers();
});

async function approved(id: string) {
  const approver = await test.signedIn("engineering-director");
  const response = await test.request(
    approver.cookie,
    "POST",
    "/api/drafts/approval",
    { people: [id] },
  );
  expect(response.statusCode, response.body).toBe(200);
}

const person = () => approvedPerson(test, cookie, approved);

async function changedPosition(id: string, positionId: string) {
  const response = await test.request(cookie, "PATCH", `/api/people/${id}`, {
    positionId,
  });
  expect(response.statusCode, response.body).toBe(200);
  await approved(id);
}

const positionRows = (id: string) =>
  test.connection
    .select({ fromDate: datedValues.fromDate, choiceId: datedValues.choiceId })
    .from(datedValues)
    .where(
      and(eq(datedValues.personId, id), eq(datedValues.builtIn, "positionId")),
    )
    .orderBy(asc(datedValues.fromDate));

async function positionOn(id: string, day: string) {
  const response = await test.request(cookie, "GET", `/api/people?on=${day}`);
  expect(response.statusCode, response.body).toBe(200);
  return response
    .json<{ people: Person[] }>()
    .people.find((one) => one.id === id)?.positionId;
}

describe("a person's position by day", () => {
  it("is the latest kept on or before the day, or the first", async () => {
    const id = await person();
    await keepDatedDetails(
      test.connection,
      [{ personId: id, positionId: otherTestPosition }],
      "2026-07-01",
    );
    const on = async (asOf: string) =>
      (await readLive(test.connection, [], { ids: [id], asOf })).get(id)
        ?.positionId;
    expect(await on("2026-06-30")).toBe(testPosition);
    expect(await on("2026-07-01")).toBe(otherTestPosition);
    expect(await on("2027-01-01")).toBe(otherTestPosition);
  });

  it("changes from today once approved, keeping the one before on earlier days", async () => {
    // Given a person whose position is changed and approved
    const id = await person();
    await changedPosition(id, otherTestPosition);

    // Then the first stays from the start, and the new one holds from today
    expect(await positionRows(id)).toEqual([
      { fromDate: today, choiceId: otherTestPosition },
      { fromDate: null, choiceId: testPosition },
    ]);
    expect(await positionOn(id, "2026-06-14")).toBe(testPosition);
    expect(await positionOn(id, today)).toBe(otherTestPosition);

    // And a second change approved the same day takes the first's place
    await changedPosition(id, testPosition);
    expect(await positionRows(id)).toEqual([
      { fromDate: today, choiceId: testPosition },
      { fromDate: null, choiceId: testPosition },
    ]);
  });

  it("keeps a position someone held only before today from being removed", async () => {
    // Given a position of its own, which someone held until today
    const [positions] = await test.connection
      .select({ id: lists.id })
      .from(lists)
      .where(eq(lists.builtIn, "positions"));
    const listId = String(positions?.id);
    const [held] = await test.connection
      .insert(listItems)
      .values({ listId, label: unique("Fictional Past Position") })
      .returning({ id: listItems.id });
    const pastPosition = String(held?.id);
    const id = await person();
    await keepDatedDetails(
      test.connection,
      [{ personId: id, positionId: pastPosition }],
      null,
    );
    await changedPosition(id, otherTestPosition);

    // Then removing it is refused
    const response = await test.request(
      cookie,
      "DELETE",
      `/api/lists/${listId}/choices/${pastPosition}`,
    );
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "This choice cannot be removed while it is in use; retire it instead",
    );
  });
});
