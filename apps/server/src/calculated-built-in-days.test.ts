// SPDX-License-Identifier: Apache-2.0

// Tests for People's own Start and End dates as a calculated column's start or end, against a
// migrated PostgreSQL server: kept once approved, offered on People alone and only as a day, the
// column at least as strict as their class, and their class not moved past it.

import { named } from "@fathom/shared";
import { dataClasses } from "@fathom/db";
import type { Field } from "@fathom/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, startTestApp, type TestApp, unique } from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterEach(async () => {
  await test.connection.delete(dataClasses);
});

afterAll(async () => {
  await test.close();
});

// A Workforce administrator, who changes People's columns and classifies data.
const editor = () => test.signedIn("workforce-administrator");

const calculated = (
  cookie: string,
  calculation: object,
  { table = "people", visibility = "personal", type = "calculated_date" } = {},
) =>
  test.request(cookie, "POST", `/api/${table}/columns`, {
    name: unique("Fictional Probation End"),
    type,
    visibility,
    calculation,
  });

const startPlusThreeMonths = {
  start: { column: "startDate" },
  add: { length: { amount: 3, unit: "mo" } },
};

describe("People's own dates in a calculation", () => {
  it("keep their class from moving past a column that works out from them", async () => {
    // Given a Personal column working out from the Start date, only drafted and unpublished, the
    // first that uses it
    const { cookie } = await editor();
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, startPlusThreeMonths),
      201,
    );

    // When the Start date is moved to Confidential
    const moved = await test.request(
      cookie,
      "PUT",
      "/api/data-classes/startDate",
      { dataClass: "confidential" },
    );

    // Then it's refused, naming the column; moving it to General isn't
    expect(moved.statusCode).toBe(409);
    expect(errorOf(moved)).toBe(
      `${named(field.name)} uses ${named("Start date")}, so give ${named(field.name)} that class first.`,
    );
    await ok(
      await test.request(cookie, "PUT", "/api/data-classes/startDate", {
        dataClass: "general",
      }),
    );
  });

  it("are kept as its start and end once approved", async () => {
    const { cookie } = await editor();
    const tenure = {
      start: { column: "startDate" },
      end: { column: "endDate" },
    };
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, tenure, { type: "calculated_duration" }),
      201,
    );
    await test.approveLists();
    const { fields } = await ok<{ fields: Field[] }>(
      await test.request(cookie, "GET", "/api/people"),
    );
    expect(fields.find(({ id }) => id === field.id)).toMatchObject({
      calculation: tenure,
    });
  });

  it("need the column to be as strict as their class", async () => {
    const { cookie } = await editor();
    const general = await calculated(cookie, startPlusThreeMonths, {
      visibility: "general",
    });
    expect(general.statusCode).toBe(400);
    const refusal = errorOf(general);
    expect(refusal).toContain(`${named("Start date")} is Personal, so `);
    expect(refusal).toMatch(/needs that class or a stricter one\.$/u);
  });

  it("are refused on another table", async () => {
    const planner = await test.signedIn("product-manager");
    const refused = await calculated(planner.cookie, startPlusThreeMonths, {
      table: "features",
      visibility: "general",
    });
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused)).toBe("Start needs to be a Date column.");
  });

  it("are refused as a length to add", async () => {
    const { cookie } = await editor();
    const refused = await calculated(
      cookie,
      { start: { today: true }, add: { column: "endDate" } },
      { visibility: "general" },
    );
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused)).toBe("Add needs to be a Duration column.");
  });
});
