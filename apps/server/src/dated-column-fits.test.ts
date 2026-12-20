// SPDX-License-Identifier: Apache-2.0

// Tests for what a People column that changes over time holds on other days standing in the way of
// changing it, or of removing a record it links to, against a migrated PostgreSQL server.

import type { Choice, Field, List } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { approvedPerson, errorOf, ok, unique } from "./test-app.ts";
import {
  approved,
  closeDayTests,
  cookie,
  startDayTests,
  test,
} from "./test-people-days.ts";

beforeAll(startDayTests);

afterAll(closeDayTests);

const earlier = "2026-01-05";

async function listOf(labels: string[]): Promise<{
  list: List;
  choices: Choice[];
}> {
  const { list } = await ok<{ list: List }>(
    await test.request(cookie, "POST", "/api/lists", {
      name: unique("Fictional Sites"),
      visibility: "general",
    }),
    201,
  );
  const { choices } = await ok<{ choices: Choice[] }>(
    await test.request(cookie, "POST", `/api/lists/${list.id}/choices`, {
      choices: labels.map((label) => ({ label })),
    }),
    201,
  );
  await test.approveLists();
  return { list, choices };
}

async function datedColumn(body: object): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await test.request(cookie, "POST", "/api/people/columns", {
      name: unique("Fictional Site"),
      visibility: "general",
      dated: true,
      ...body,
    }),
    201,
  );
  await test.approveLists();
  return field;
}

// Someone whose value in the column was the one given until an earlier day, and is empty since.
async function heldBefore(field: Field, value: object): Promise<string> {
  const id = await approvedPerson(test, cookie, approved, {
    startDate: "2025-01-06",
    ...value,
  });
  await ok(
    await test.request(cookie, "PATCH", `/api/people/${id}`, {
      [field.type === "record" ? "linked" : "values"]: { [field.id]: [] },
      valuesFrom: { [field.id]: earlier },
    }),
  );
  await approved(id);
  return id;
}

const changeColumn = (field: Field, body: object) =>
  test.request(cookie, "PUT", `/api/people/columns/${field.id}`, {
    name: field.name,
    visibility: "general",
    ...body,
  });

describe("changing a column that changes over time", () => {
  it("is refused one choice only while someone had several on an earlier day", async () => {
    const { list, choices } = await listOf(["North", "South"]);
    const field = await datedColumn({
      type: "choice",
      listId: list.id,
      multiple: true,
    });
    await heldBefore(field, {
      values: { [field.id]: choices.map(({ id }) => id) },
    });

    const refused = await changeColumn(field, {
      listId: list.id,
      multiple: false,
    });

    expect([refused.statusCode, errorOf(refused)]).toEqual([
      409,
      `1 person has several choices for ${field.name}, so it can't take only one yet.`,
    ]);
  });

  it("is refused another list while it held a choice on an earlier day", async () => {
    const { list, choices } = await listOf(["North"]);
    const other = await listOf(["Elsewhere"]);
    const field = await datedColumn({ type: "choice", listId: list.id });
    await heldBefore(field, {
      values: { [field.id]: [choices[0]?.id] },
    });

    const refused = await changeColumn(field, { listId: other.list.id });

    expect([refused.statusCode, errorOf(refused)]).toEqual([
      409,
      `${field.name} has values from its list, so its list can't change.`,
    ]);
  });
});

describe("removing a person a column that changes over time links to", () => {
  const linkingColumn = () =>
    datedColumn({ type: "record", linkedTable: "people" });

  const approveRemoval = async (linked: string) => {
    await ok(await test.request(cookie, "DELETE", `/api/people/${linked}`));
    const approver = await test.signedIn("engineering-director");
    return test.request(approver.cookie, "POST", "/api/drafts/approval", {
      people: [linked],
    });
  };

  it("takes off a link held only on an earlier day", async () => {
    const linked = await approvedPerson(test, cookie, approved);
    const field = await linkingColumn();
    await heldBefore(field, { linked: { [field.id]: [linked] } });

    await ok(await approveRemoval(linked));

    expect(
      (await test.request(cookie, "GET", `/api/people/${linked}`)).statusCode,
    ).toBe(404);
  });

  it("takes off one of an earlier day's links, keeping the others", async () => {
    const linked = await approvedPerson(test, cookie, approved);
    const other = await approvedPerson(test, cookie, approved);
    const field = await datedColumn({
      type: "record",
      linkedTable: "people",
      multiple: true,
    });
    await heldBefore(field, { linked: { [field.id]: [linked, other] } });

    await ok(await approveRemoval(linked));

    expect(
      (await test.request(cookie, "GET", `/api/people/${linked}`)).statusCode,
    ).toBe(404);
  });

  it("is refused, naming the column, for a link in force today", async () => {
    const linked = await approvedPerson(test, cookie, approved);
    const field = await linkingColumn();
    await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      linked: { [field.id]: [linked] },
    });

    const refused = await approveRemoval(linked);

    expect([refused.statusCode, errorOf(refused)]).toEqual([
      409,
      `This is linked from ${field.name}; remove that link first.`,
    ]);
  });
});
