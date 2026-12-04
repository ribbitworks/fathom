// SPDX-License-Identifier: Apache-2.0

// Tests for the one read of a record as its page shows it, against a migrated PostgreSQL server:
// every kind's row with its values and draft, a private page's row for its maker alone, and nothing
// where the page shows nothing.

import { fieldValues } from "@fathom/db";
import { permissionSchema, type PrivatePage } from "@fathom/shared";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Actor, actorFor, actorWith } from "./access.ts";
import { type ShownKind, shownRecord } from "./data/shown-records.ts";
import {
  addingOne,
  ok,
  startTestApp,
  type TestApp,
  unique,
} from "./test-app.ts";
import { type KindCase, recordOfEveryKind } from "./test-record-kinds.ts";

let test: TestApp;
let everything: Actor;
let cases: KindCase[];

const actorOf = (user: { id: string }, permissions: readonly string[]) =>
  actorWith({ id: user.id, name: "Fictional Reader", email: "" }, permissions);

beforeAll(async () => {
  test = await startTestApp();
  everything = actorOf(
    await test.signedIn(permissionSchema.options),
    permissionSchema.options,
  );
  cases = await recordOfEveryKind(test.connection);
});

afterAll(async () => {
  await test.close();
});

// Every kind but a private page's row, which is read for its maker below.
const sharedKinds: Record<Exclude<ShownKind, "row">, true> = {
  feature: true,
  activity: true,
  project: true,
  proposal: true,
  customer: true,
  milestone: true,
  release: true,
  schedule: true,
  person: true,
  hire: true,
};

const shownKinds = Object.keys(sharedKinds) as Exclude<ShownKind, "row">[];

const caseOf = (kind: ShownKind) => {
  const found = cases.find((each) => each.kind === kind);
  if (found === undefined) throw new Error(`No ${kind} to read`);
  return found;
};

describe("a record as its page shows it", () => {
  it.each(shownKinds)("reads a %s's row", async (kind) => {
    const { id } = caseOf(kind);
    expect((await shownRecord(test.connection, everything, kind, id))?.id).toBe(
      id,
    );
  });

  it("finds no record that isn't there", async () => {
    expect(
      await shownRecord(test.connection, everything, "feature", randomUUID()),
    ).toBeUndefined();
  });

  it("tells a person from a planned hire", async () => {
    const person = caseOf("person").id;
    const hire = caseOf("hire").id;
    expect(
      await shownRecord(test.connection, everything, "hire", person),
    ).toBeUndefined();
    expect(
      await shownRecord(test.connection, everything, "person", hire),
    ).toBeUndefined();
  });

  it("finds nothing for a role whose page refuses it", async () => {
    const reader = actorOf(await test.signedIn([]), []);
    expect(
      await shownRecord(
        test.connection,
        reader,
        "feature",
        caseOf("feature").id,
      ),
    ).toBeUndefined();
  });

  it("reads the row's values in its table's columns", async () => {
    // Given
    const { id } = caseOf("feature");
    const score = cases.find(
      (each) =>
        each.found !== undefined &&
        "table" in each.found &&
        each.found.table === "features",
    );
    await test.connection
      .insert(fieldValues)
      .values({ fieldId: String(score?.id), featureId: id, number: 7 });
    // When
    const row = await shownRecord(test.connection, everything, "feature", id);
    // Then
    expect(row?.numbers?.[String(score?.id)]).toBe(7);
  });

  it("reads a draft the reader sees", async () => {
    // Given
    const drafter = await test.signedIn("product-manager");
    const name = unique("Fictional Customer");
    const response = await test.request(
      drafter.cookie,
      "POST",
      "/api/customers",
      addingOne({ name }),
    );
    expect(response.statusCode, response.body).toBe(201);
    const drafted = response
      .json<{ plan: { customers: { id: string; name: string }[] } }>()
      .plan.customers.find((customer) => customer.name === name);
    // When
    const row = await shownRecord(
      test.connection,
      actorFor({ ...drafter, name: "", email: "" }, "product-manager"),
      "customer",
      String(drafted?.id),
    );
    // Then
    expect(row?.draft).toBeDefined();
  });
});

describe("a private page's row", () => {
  let rowId: string;
  let maker: { id: string; cookie: string };

  beforeAll(async () => {
    maker = await test.signedIn("feature-lead");
    const { cookie } = maker;
    const { page } = await ok<{ page: PrivatePage }>(
      await test.request(cookie, "POST", "/api/private-pages", {
        name: unique("Fictional Page"),
        columns: [{ name: "Number", type: "number", visibility: "general" }],
      }),
      201,
    );
    const saved = await ok<{ page: PrivatePage }>(
      await test.request(cookie, "POST", `/api/private-pages/${page.id}/rows`, {
        numbers: { [String(page.firstFieldId)]: 4 },
      }),
      201,
    );
    rowId = String(saved.page.rows[0]?.id);
  });

  it("is read for its maker, with its values", async () => {
    const row = await shownRecord(
      test.connection,
      actorFor({ id: maker.id, name: "", email: "" }, "feature-lead"),
      "row",
      rowId,
    );
    expect(row?.id).toBe(rowId);
    expect(Object.values(row?.numbers ?? {})).toEqual([4]);
  });

  it("is nothing to anyone else, as a row nobody made is", async () => {
    const other = actorFor(
      { id: (await test.signedIn("feature-lead")).id, name: "", email: "" },
      "feature-lead",
    );
    expect(
      await shownRecord(test.connection, other, "row", rowId),
    ).toBeUndefined();
    expect(
      await shownRecord(test.connection, everything, "row", rowId),
    ).toBeUndefined();
    expect(
      await shownRecord(test.connection, other, "row", randomUUID()),
    ).toBeUndefined();
  });
});
