// SPDX-License-Identifier: Apache-2.0

// Tests for People columns that change over time on a person's timeline, in Next change, as a
// drafted plan and on Submit, against a migrated PostgreSQL server, with which readers see them.

import type { Field, Person, PrivateConflicts, Timeline } from "@fathom/shared";
import { valueField } from "@fathom/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { approvedPerson, ok, personalReader, unique } from "./test-app.ts";
import {
  approved,
  closeDayTests,
  cookie,
  startDayTests,
  test,
} from "./test-people-days.ts";

beforeAll(startDayTests);

afterAll(closeDayTests);

const start = "2025-01-06";
const earlier = "2026-01-05";
const later = "2026-09-01";

const held = (fieldId: string, text: string) => ({
  texts: { [fieldId]: text },
  links: {},
});

// Someone with a value in a new text column changing over time, changed from an earlier day and
// planned from a later one, both approved.
async function withHistory(): Promise<{ desk: Field; id: string }> {
  const { field: desk } = await ok<{ field: Field }>(
    await test.request(cookie, "POST", "/api/people/columns", {
      name: unique("Fictional Desk"),
      type: "text",
      visibility: "general",
      dated: true,
    }),
    201,
  );
  await test.approveLists();
  const id = await approvedPerson(test, cookie, approved, {
    startDate: start,
    texts: { [desk.id]: "Harbour 4" },
  });
  for (const [text, day] of [
    ["West 1", earlier],
    ["North 2", later],
  ] as const) {
    await ok(
      await test.request(cookie, "PATCH", `/api/people/${id}`, {
        texts: { [desk.id]: text },
        valuesFrom: { [desk.id]: day },
      }),
    );
    await approved(id);
  }
  return { desk, id };
}

const timelineOf = async (reader: string, id: string) =>
  (
    await ok<Timeline>(
      await test.request(reader, "GET", `/api/people/${id}/timeline`),
    )
  ).days.flatMap(({ day, changes }) =>
    changes
      .filter(({ field }) => field === "column")
      .map((change) => ({ day, ...change })),
  );

describe("a column that changes over time on a timeline", () => {
  it("lists its first value at Start, then each change, the planned one too", async () => {
    const { desk, id } = await withHistory();
    const column = { id: desk.id, name: desk.name };

    expect(await timelineOf(cookie, id)).toEqual([
      {
        day: start,
        field: "column",
        column,
        columnValue: held(desk.id, "Harbour 4"),
      },
      {
        day: earlier,
        field: "column",
        column,
        columnValue: held(desk.id, "West 1"),
        columnWas: held(desk.id, "Harbour 4"),
      },
      {
        day: later,
        field: "column",
        column,
        columnValue: held(desk.id, "North 2"),
        columnWas: held(desk.id, "West 1"),
      },
    ]);
  });

  it("leaves the planned change out for a reader who doesn't see planned values", async () => {
    const { id } = await withHistory();
    const reader = await test.signedIn(personalReader);

    const days = (await timelineOf(reader.cookie, id)).map(({ day }) => day);

    expect(days).toContain(start);
    expect(days).not.toContain(later);
  });

  it("marks a drafted change with its draft", async () => {
    const { desk, id } = await withHistory();
    await ok(
      await test.request(cookie, "PATCH", `/api/people/${id}`, {
        texts: { [desk.id]: "South 3" },
        valuesFrom: { [desk.id]: "2026-11-02" },
      }),
    );

    const drafted = (await timelineOf(cookie, id)).find(
      ({ day }) => day === "2026-11-02",
    );

    expect(drafted?.columnValue).toEqual(held(desk.id, "South 3"));
    expect(drafted?.columnWas).toEqual(held(desk.id, "North 2"));
    expect(drafted?.draft).toBeDefined();
    expect(drafted?.draft?.removed).toBeUndefined();
  });
});

describe("a planned column value in People today", () => {
  it("gives Next change its day", async () => {
    const { id } = await withHistory();

    const people = await ok<{ people: Person[] }>(
      await test.request(cookie, "GET", "/api/people"),
    );

    expect(people.people.find((one) => one.id === id)?.nextChange).toBe(later);
  });

  it("shows a drafted plan as a change to the coming value, leaving today's", async () => {
    const { desk, id } = await withHistory();
    await ok(
      await test.request(cookie, "PATCH", `/api/people/${id}`, {
        texts: { [desk.id]: "South 3" },
        valuesFrom: { [desk.id]: later },
      }),
    );

    const people = await ok<{ people: Person[] }>(
      await test.request(cookie, "GET", "/api/people"),
    );
    const shown = people.people.find((one) => one.id === id);

    expect(shown?.texts?.[desk.id]).toBe("West 1");
    expect(shown?.comingValues?.texts?.[desk.id]).toBe("South 3");
    expect(shown?.draft?.changed).toContain(`comingValue:${desk.id}`);
    expect(shown?.draft?.live.comingValues?.texts?.[desk.id]).toBe("North 2");
    expect(shown?.draft?.changedBy).toBeDefined();
  });
});

describe("a planned column value on Submit", () => {
  it("is asked about where another was approved for the same later day since", async () => {
    // Given a private change of the planned value, then another account's for that day, approved
    const { desk, id } = await withHistory();
    const plan = (text: string) => ({
      texts: { [desk.id]: text },
      valuesFrom: { [desk.id]: later },
    });
    await ok(
      await test.request(
        cookie,
        "PATCH",
        `/api/people/${id}`,
        plan("South 3"),
        {
          publish: false,
        },
      ),
    );
    const { cookie: other } = await test.signedIn("workforce-administrator");
    await ok(
      await test.request(other, "PATCH", `/api/people/${id}`, plan("East 5")),
    );
    await approved(id);

    // When the first account submits
    const response = await test.request(
      cookie,
      "POST",
      "/api/unpublished/publish",
    );

    // Then it is asked which to keep
    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<PrivateConflicts>().conflicts).toMatchObject([
      { field: valueField(desk.id), state: "live" },
    ]);
  });
});
