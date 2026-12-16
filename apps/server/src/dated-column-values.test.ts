// SPDX-License-Identifier: Apache-2.0

// Tests for the values of People columns that change over time, against a migrated PostgreSQL
// server: kept from a person's start, changed from today, read on another day, and emptied.

import { datedValues, fieldValues } from "@fathom/db";
import type { Field, Person } from "@fathom/shared";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { approvedPerson, errorOf, ok, unique } from "./test-app.ts";
import {
  approved,
  closeDayTests,
  cookie,
  startDayTests,
  test,
  today,
} from "./test-people-days.ts";

beforeAll(startDayTests);

afterAll(closeDayTests);

const earlier = "2026-01-05";
const later = "2026-09-01";

// A People column of the type given, changing over time, drafted and approved.
async function datedColumn(body: object): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await test.request(cookie, "POST", "/api/people/columns", {
      name: unique("Fictional Desk"),
      visibility: "general",
      dated: true,
      ...body,
    }),
    201,
  );
  await test.approveLists();
  return field;
}

async function on(day: string | undefined, id: string) {
  const people = await ok<{ people: Person[] }>(
    await test.request(
      cookie,
      "GET",
      day === undefined ? "/api/people" : `/api/people?on=${day}`,
    ),
  );
  return people.people.find((one) => one.id === id);
}

const changed = async (id: string, body: object) => {
  await ok(await test.request(cookie, "PATCH", `/api/people/${id}`, body));
  await approved(id);
};

// The days a person's value in a column is kept from, the first as null, with whether each holds
// a text.
const keptDays = async (personId: string, fieldId: string) =>
  (
    await test.connection
      .select({ fromDate: datedValues.fromDate, text: datedValues.text })
      .from(datedValues)
      .where(
        sql`${datedValues.personId} = ${personId} AND ${datedValues.fieldId} = ${fieldId}`,
      )
      .orderBy(asc(datedValues.fromDate))
  ).map(({ fromDate, text }) => [fromDate, text]);

describe("a value in a column that changes over time", () => {
  it("is kept from the person's start, and a change from today, leaving the earlier value on days before", async () => {
    // Given a text column changing over time, and someone added with a value in it
    const desk = await datedColumn({ type: "text" });
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });

    // When their value is changed and approved
    await changed(id, { texts: { [desk.id]: "Harbour 9" } });

    // Then today shows the new value, an earlier day the first, and both are kept by day alone
    expect((await on(undefined, id))?.texts?.[desk.id]).toBe("Harbour 9");
    expect((await on(earlier, id))?.texts?.[desk.id]).toBe("Harbour 4");
    expect(await keptDays(id, desk.id)).toEqual([
      [today, "Harbour 9"],
      [null, "Harbour 4"],
    ]);
    expect(
      await test.connection
        .select()
        .from(fieldValues)
        .where(eq(fieldValues.fieldId, desk.id)),
    ).toEqual([]);
  });

  it("is emptied from today by a row holding nothing", async () => {
    // Given someone with a value in a text column changing over time
    const desk = await datedColumn({ type: "text" });
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });

    // When their value is emptied
    await changed(id, { texts: { [desk.id]: null } });

    // Then today holds none, while the earlier day keeps the first
    expect((await on(undefined, id))?.texts?.[desk.id]).toBeUndefined();
    expect((await on(earlier, id))?.texts?.[desk.id]).toBe("Harbour 4");
    expect(await keptDays(id, desk.id)).toEqual([
      [today, null],
      [null, "Harbour 4"],
    ]);
  });

  it("keeps several linked people from a day, read in order", async () => {
    // Given a Record column changing over time, and someone linking two people from their start
    const buddies = await datedColumn({
      type: "record",
      linkedTable: "people",
      multiple: true,
    });
    const first = await approvedPerson(test, cookie, approved);
    const second = await approvedPerson(test, cookie, approved);
    const third = await approvedPerson(test, cookie, approved);
    const id = await approvedPerson(test, cookie, approved, {
      linked: { [buddies.id]: [first, second] },
    });

    // When they come to link a third instead of the first
    await changed(id, {
      linked: { [buddies.id]: [second, third] },
    });

    // Then each day reads the people linked then
    const linked = async (day: string | undefined) =>
      (await on(day, id))?.linked?.[buddies.id];
    expect(await linked(undefined)).toEqual([second, third].sort());
    expect(await linked(earlier)).toEqual([first, second].sort());
  });

  it("is planned from a later day, showing only from then", async () => {
    // Given someone with a value in a text column changing over time
    const desk = await datedColumn({ type: "text" });
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });

    // When a new value is planned from a later day and approved
    await changed(id, {
      texts: { [desk.id]: "North 2" },
      valuesFrom: { [desk.id]: later },
    });

    // Then today keeps the value in force, and the later day shows the plan
    expect((await on(undefined, id))?.texts?.[desk.id]).toBe("Harbour 4");
    expect((await on(later, id))?.texts?.[desk.id]).toBe("North 2");
    expect(await keptDays(id, desk.id)).toEqual([
      [later, "North 2"],
      [null, "Harbour 4"],
    ]);
  });

  it("shows a planned value today as the coming value, only to those who see planned values", async () => {
    // Given someone with a value in a text column changing over time, and a new one planned
    const desk = await datedColumn({ type: "text" });
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });
    await changed(id, {
      texts: { [desk.id]: "North 2" },
      valuesFrom: { [desk.id]: later },
    });

    // When today's People is read by one who sees planned values and by one who doesn't
    const planner = await on(undefined, id);
    const member = await test.signedIn("team-member");
    const others = await ok<{ people: Person[] }>(
      await test.request(member.cookie, "GET", "/api/people"),
    );
    const other = others.people.find((one) => one.id === id);

    // Then only the first is shown the coming value and its day
    expect(planner?.texts?.[desk.id]).toBe("Harbour 4");
    expect(planner?.comingValues?.texts?.[desk.id]).toBe("North 2");
    expect(planner?.comingValuesFrom).toEqual({ [desk.id]: later });
    expect(other?.texts?.[desk.id]).toBe("Harbour 4");
    expect(other?.comingValues).toBeUndefined();
    expect(other?.comingValuesFrom).toBeUndefined();
  });

  it("shows taking back a plan, on its day, as a draft back to today's value", async () => {
    // Given a new value planned for a later day and approved
    const desk = await datedColumn({ type: "text" });
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });
    await changed(id, {
      texts: { [desk.id]: "North 2" },
      valuesFrom: { [desk.id]: later },
    });

    // When today's value is chosen again from that day
    await ok(
      await test.request(cookie, "PATCH", `/api/people/${id}`, {
        texts: { [desk.id]: "Harbour 4" },
        valuesFrom: { [desk.id]: later },
      }),
    );

    // Then that day shows a draft back to today's value, over the plan
    const shown = await on(later, id);
    expect(shown?.texts?.[desk.id]).toBe("Harbour 4");
    expect(shown?.draft?.changed).toContain(desk.id);
    expect(shown?.draft?.live.texts?.[desk.id]).toBe("North 2");
  });

  it("shows taking back a plan for someone with no value today as a draft emptying the coming value", async () => {
    // Given someone with no value in the column, and one planned for a later day
    const desk = await datedColumn({ type: "text" });
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
    });
    await changed(id, {
      texts: { [desk.id]: "North 2" },
      valuesFrom: { [desk.id]: later },
    });

    // When the column is emptied again from that day
    await ok(
      await test.request(cookie, "PATCH", `/api/people/${id}`, {
        texts: { [desk.id]: null },
        valuesFrom: { [desk.id]: later },
      }),
    );

    // Then today's draft holds no coming value, over the plan, and that day's holds none
    const now = await on(undefined, id);
    expect(now?.comingValues?.texts?.[desk.id]).toBeUndefined();
    expect(now?.draft?.live.comingValues?.texts?.[desk.id]).toBe("North 2");
    const shown = await on(later, id);
    expect(shown?.texts?.[desk.id]).toBeUndefined();
    expect(shown?.draft?.live.texts?.[desk.id]).toBe("North 2");
  });

  it("refuses a day for a column that doesn't change over time", async () => {
    const { field } = await ok<{ field: Field }>(
      await test.request(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Badge"),
        type: "text",
        visibility: "general",
      }),
      201,
    );
    await test.approveLists();
    const id = await approvedPerson(test, cookie, approved);
    const response = await test.request(cookie, "PATCH", `/api/people/${id}`, {
      texts: { [field.id]: "Blue" },
      valuesFrom: { [field.id]: later },
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe("This column doesn't change over time.");
  });
});
