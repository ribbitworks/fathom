// SPDX-License-Identifier: Apache-2.0

// Tests for Record columns linking to each table beyond People and Features, against a PostgreSQL
// server of their own: adding one refused, and, for one stored straight in the database, the records
// it holds and who is shown it, on People and on private pages.

import {
  type ChangeHistory,
  type Field,
  type LinkedTable,
  linkedTablePolicies,
  linkedTableSchema,
  type Permission,
  permissionSchema,
  type Person,
} from "@fathom/shared";
import { changeSets, changes, fields, plannedHires } from "@fathom/db";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  errorOf,
  missingRecord,
  moveClass,
  ok,
  startTestApp,
  type TestApp,
  type TestUser,
  unique,
} from "./test-app.ts";
import {
  numberColumn,
  privatePageHelpers,
  storedPage,
} from "./test-private-pages.ts";
import { type KindCase, recordOfEveryKind } from "./test-record-kinds.ts";

let test: TestApp;
let records: KindCase[] = [];
// Holds every permission, so sees every table and approves every draft.
let everything: TestUser;

beforeAll(async () => {
  test = await startTestApp();
  records = await recordOfEveryKind(test.connection);
  everything = await test.signedIn(permissionSchema.options);
});

afterAll(async () => {
  await test.close();
});

const { sent, read } = privatePageHelpers(() => test);

const newTables = linkedTableSchema.options.filter(
  (table) => table !== "people" && table !== "features",
);

// The live record of the table's kind, stored before the tests.
const recordOf = (table: LinkedTable): string =>
  String(
    // The table is always one of the fixed linked tables.
    // eslint-disable-next-line security/detect-object-injection
    records.find(({ kind }) => kind === linkedTablePolicies[table].kind)?.id,
  );

const recordColumn = (linkedTable: LinkedTable) => ({
  name: "Link",
  type: "record",
  visibility: "general",
  linkedTable,
});

// A live People column linking to the table, stored straight in the database with its addition in
// the history, which names its values and judges who sees them, as the server refuses adding one
// that links to a table beyond People and Features.
async function peopleColumn(
  linkedTable: LinkedTable,
): Promise<{ id: string; name: string }> {
  const column = { id: randomUUID(), name: unique("Fictional Link") };
  const row = {
    ...column,
    tableName: "people",
    type: "record",
    visibility: "general",
    linkedTable,
  };
  await test.connection.insert(fields).values(row);
  const [set] = await test.connection
    .insert(changeSets)
    .values({ madeBy: everything.id })
    .returning({ id: changeSets.id });
  await test.connection.insert(changes).values(
    (["tableName", "name", "type", "visibility", "linkedTable"] as const).map(
      (field) => ({
        changeSetId: String(set?.id),
        recordType: "field",
        recordId: column.id,
        action: "created" as const,
        field,
        tier: "general",
        oldValue: null,
        // The field is always one of the row's own.
        // eslint-disable-next-line security/detect-object-injection
        newValue: row[field],
      }),
    ),
  );
  return column;
}

// A live person whose value in the column links to the records given.
const linkingPerson = (column: { id: string }, linked: readonly string[]) =>
  approvedPerson(
    test,
    everything.cookie,
    async (id) => {
      await sent(everything, "POST", "/api/drafts/approval", { people: [id] });
    },
    { linked: { [column.id]: linked } },
  );

const linking = (id: string, column: { id: string }, linked: string) =>
  test.request(everything.cookie, "PATCH", `/api/people/${id}`, {
    linked: { [column.id]: [linked] },
  });

// Whether a role holding People and the permissions given is shown the column, the person's value in
// it, and its changes in the change history.
async function shownTo(
  column: { id: string; name: string },
  personId: string,
  permissions: readonly Permission[],
) {
  const reader = await test.signedIn(["people:view", ...permissions]);
  const { fields: shown, people } = await ok<{
    fields: Field[];
    people: Person[];
  }>(await test.request(reader.cookie, "GET", "/api/people"));
  const history = await ok<ChangeHistory>(
    await test.request(reader.cookie, "GET", "/api/changes"),
  );
  return {
    column: shown.some((field) => field.id === column.id),
    value: people.find((one) => one.id === personId)?.linked?.[column.id],
    changes: history.entries
      .flatMap((entry) => entry.records)
      .some((record) =>
        record.fields.some((changed) => changed.column === column.name),
      ),
  };
}

// A live person linking to the table's record in a new column, by a change the history names.
async function linkedByChange(table: LinkedTable) {
  const column = await peopleColumn(table);
  const id = await linkingPerson(column, []);
  // Only a change, not an addition, names the values it changes.
  await ok(await linking(id, column, recordOf(table)));
  await sent(everything, "POST", "/api/drafts/approval", { people: [id] });
  return { column, id };
}

describe.each(newTables)("a Record column linking to %s", (table) => {
  it("is refused, by the table's name, on People and on a private page", async () => {
    // The table is always one of the fixed linked tables.
    // eslint-disable-next-line security/detect-object-injection
    const refusal = `Columns can't link to ${linkedTablePolicies[table].name}`;
    const onPeople = await test.request(
      everything.cookie,
      "POST",
      "/api/people/columns",
      { ...recordColumn(table), name: unique("Fictional Link") },
    );
    expect(onPeople.statusCode).toBe(400);
    expect(errorOf(onPeople)).toBe(refusal);
    const onPage = await test.request(
      everything.cookie,
      "POST",
      "/api/private-pages",
      {
        name: unique("Fictional Page"),
        columns: [numberColumn("Number"), recordColumn(table)],
      },
    );
    expect(onPage.statusCode).toBe(400);
    expect(errorOf(onPage)).toBe(refusal);
  });

  it("holds records of the table, refusing one that doesn't exist", async () => {
    const column = await peopleColumn(table);
    const id = await linkingPerson(column, [recordOf(table)]);
    const { people } = await ok<{ people: Person[] }>(
      await test.request(everything.cookie, "GET", "/api/people"),
    );
    expect(people.find((one) => one.id === id)?.linked).toEqual({
      [column.id]: [recordOf(table)],
    });
    expect(errorOf(await linking(id, column, missingRecord))).toBe(
      `${column.name} links to a record that no longer exists`,
    );
  });

  it("links a private page's row to a record of the table", async () => {
    const maker = await test.signedIn(permissionSchema.options);
    const { pageId, ids, rowIds } = await storedPage(
      test.connection,
      maker.id,
      [
        { name: "Number", type: "number" },
        { name: "Link", type: "record", linkedTable: table },
      ],
      [{ Number: 1 }],
    );
    const column = String(ids.get("Link"));
    await sent(
      maker,
      "PATCH",
      `/api/private-pages/${pageId}/rows/${String(rowIds[0])}`,
      { linked: { [column]: [recordOf(table)] } },
    );
    expect((await read(maker, { id: pageId })).rows[0]?.linked).toEqual({
      [column]: [recordOf(table)],
    });
  });
});

// The least a role holds, beside People, to see each table with a rule of its own, and one plain
// table of the plan.
const sightOf = {
  milestones: ["plan:view"],
  feature_teams: ["feature-teams:view"],
  planned_hires: ["hiring-plan:view", "confidential:view"],
} as const satisfies Partial<Record<LinkedTable, Permission[]>>;

describe.each(Object.keys(sightOf) as (keyof typeof sightOf)[])(
  "a Record column linking to %s",
  (table) => {
    it("is shown, with its values and their changes, only to a role that sees the table", async () => {
      const { column, id } = await linkedByChange(table);
      // The table is always one of the listed tables.
      // eslint-disable-next-line security/detect-object-injection
      expect(await shownTo(column, id, sightOf[table])).toEqual({
        column: true,
        value: [recordOf(table)],
        changes: true,
      });
      expect(await shownTo(column, id, [])).toEqual({
        column: false,
        value: undefined,
        changes: false,
      });
    });
  },
);

describe("a Record column linking to planned hires", () => {
  it("names a linked hire in the change history", async () => {
    const column = await peopleColumn("planned_hires");
    const id = await linkingPerson(column, []);
    await ok(await linking(id, column, recordOf("planned_hires")));
    const [hire] = await test.connection
      .select({ requisition: plannedHires.requisition })
      .from(plannedHires)
      .where(eq(plannedHires.id, recordOf("planned_hires")));
    const history = await ok<ChangeHistory>(
      await test.request(everything.cookie, "GET", "/api/changes"),
    );
    const named = history.entries
      .flatMap((entry) => entry.records)
      .flatMap((record) => record.fields)
      .filter((changed) => changed.column === column.name)
      .flatMap(({ newValue }) => (Array.isArray(newValue) ? newValue : []));
    expect(named).toEqual([expect.stringContaining(String(hire?.requisition))]);
  });

  it("is shown only to a role that sees the hiring plan's class, as the organization classes it", async () => {
    // Given a role that sees Personal but not Confidential, where the hiring plan starts
    const { column, id } = await linkedByChange("planned_hires");
    const permissions: Permission[] = ["hiring-plan:view", "personal:view"];
    expect((await shownTo(column, id, permissions)).column).toBe(false);
    // When the hiring plan is moved to Personal
    await moveClass(test, "/api/data-classes/hiringPlan", "personal");
    try {
      // Then the role sees the column and its values
      expect(await shownTo(column, id, permissions)).toMatchObject({
        column: true,
        value: [recordOf("planned_hires")],
      });
    } finally {
      await moveClass(test, "/api/data-classes/hiringPlan", "confidential");
    }
  });
});

describe("a Record column's values", () => {
  it("refuses an existing record of another table", async () => {
    const people = await peopleColumn("people");
    const hires = await peopleColumn("planned_hires");
    const id = await linkingPerson(people, []);
    expect(errorOf(await linking(id, people, recordOf("features")))).toBe(
      `${people.name} links to a record that no longer exists`,
    );
    expect(errorOf(await linking(id, hires, recordOf("people")))).toBe(
      `${hires.name} links to a record that no longer exists`,
    );
  });
});
