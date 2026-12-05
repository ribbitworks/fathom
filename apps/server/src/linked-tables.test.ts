// SPDX-License-Identifier: Apache-2.0

// Tests for Record columns linking to each table beyond People and Features, against a PostgreSQL
// server of their own: who may add one, the records it holds, and who is shown it, on People and on
// private pages.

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
import { plannedHires } from "@fathom/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  errorOf,
  missingRecord,
  ok,
  startTestApp,
  type TestApp,
  type TestUser,
  unique,
} from "./test-app.ts";
import { numberColumn, privatePageHelpers } from "./test-private-pages.ts";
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

const { sent, makePage, addRow, read } = privatePageHelpers(() => test);

const newTables = linkedTableSchema.options.filter(
  (table) => table !== "people" && table !== "features",
);

// The least a role holds, beside People, to see each table.
const sightOf: Record<
  Exclude<LinkedTable, "people" | "features">,
  Permission[]
> = {
  projects: ["plan:view"],
  proposals: ["plan:view"],
  customers: ["plan:view"],
  milestones: ["plan:view"],
  releases: ["features:view"],
  schedules: ["features:view"],
  feature_teams: ["feature-teams:view"],
  activities: ["features:view"],
  planned_hires: ["hiring-plan:view", "confidential:view"],
};

// The live record of the table's kind, stored before the tests.
const recordOf = (table: LinkedTable): string =>
  String(
    // The table is always one of the fixed linked tables.
    // eslint-disable-next-line security/detect-object-injection
    records.find(({ kind }) => kind === linkedTablePolicies[table].kind)?.id,
  );

const addColumn = (cookie: string, linkedTable: LinkedTable) =>
  test.request(cookie, "POST", "/api/people/columns", {
    name: unique("Fictional Link"),
    type: "record",
    visibility: "general",
    linkedTable,
  });

// A People column linking to the table, approved.
async function peopleColumn(linkedTable: LinkedTable): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await addColumn(everything.cookie, linkedTable),
    201,
  );
  await test.approveLists();
  return field;
}

// A live person whose value in the column links to the records given.
const linkingPerson = (column: Field, linked: readonly string[]) =>
  approvedPerson(
    test,
    everything.cookie,
    async (id) => {
      await sent(everything, "POST", "/api/drafts/approval", { people: [id] });
    },
    { linked: { [column.id]: linked } },
  );

describe.each(newTables)("a Record column linking to %s", (table) => {
  it("is added by a role that sees the table, and refused, by its name, to one that doesn't", async () => {
    const editor = await test.signedIn([
      "people:edit",
      "people:view",
      // The table is always one of the fixed linked tables.
      // eslint-disable-next-line security/detect-object-injection
      ...sightOf[table],
    ]);
    expect((await addColumn(editor.cookie, table)).statusCode).toBe(201);
    const unseeing = await test.signedIn(["people:edit", "people:view"]);
    expect(errorOf(await addColumn(unseeing.cookie, table))).toBe(
      // The table is always one of the fixed linked tables.
      // eslint-disable-next-line security/detect-object-injection
      `This role can't see ${linkedTablePolicies[table].name}`,
    );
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
    const refused = await test.request(
      everything.cookie,
      "PATCH",
      `/api/people/${id}`,
      { linked: { [column.id]: [missingRecord] } },
    );
    expect(errorOf(refused)).toBe(
      `${column.name} links to a record that no longer exists`,
    );
  });

  it("is shown, with its values and their changes, only to a role that sees the table", async () => {
    const column = await peopleColumn(table);
    const id = await linkingPerson(column, []);
    // Only a change, not an addition, names the values it changes.
    await ok(
      await test.request(everything.cookie, "PATCH", `/api/people/${id}`, {
        linked: { [column.id]: [recordOf(table)] },
      }),
    );
    await sent(everything, "POST", "/api/drafts/approval", { people: [id] });
    const shownTo = async (permissions: readonly Permission[]) => {
      const reader = await test.signedIn(["people:view", ...permissions]);
      const { fields, people } = await ok<{
        fields: Field[];
        people: Person[];
      }>(await test.request(reader.cookie, "GET", "/api/people"));
      const history = await ok<ChangeHistory>(
        await test.request(reader.cookie, "GET", "/api/changes"),
      );
      return {
        column: fields.some((field) => field.id === column.id),
        value: people.find((one) => one.id === id)?.linked?.[column.id],
        changes: history.entries
          .flatMap((entry) => entry.records)
          .some((record) =>
            record.fields.some((changed) => changed.column === column.name),
          ),
      };
    };
    // The table is always one of the fixed linked tables.
    // eslint-disable-next-line security/detect-object-injection
    expect(await shownTo(sightOf[table])).toEqual({
      column: true,
      value: [recordOf(table)],
      changes: true,
    });
    const unseeing = await shownTo([]);
    expect(unseeing).toEqual({
      column: false,
      value: undefined,
      changes: false,
    });
  });

  it("links a private page's row to a record of the table", async () => {
    const { page } = await makePage(everything, [
      numberColumn("Number"),
      {
        name: "Link",
        type: "record",
        visibility: "general",
        linkedTable: table,
      },
    ]);
    const column = String(page.columns[1]?.id);
    const added = await addRow(everything, page, {
      [String(page.firstFieldId)]: 1,
    });
    const row = String(added.page.rows[0]?.id);
    await sent(
      everything,
      "PATCH",
      `/api/private-pages/${page.id}/rows/${row}`,
      {
        linked: { [column]: [recordOf(table)] },
      },
    );
    expect((await read(everything, page)).rows[0]?.linked).toEqual({
      [column]: [recordOf(table)],
    });
  });
});

describe("a Record column linking to planned hires", () => {
  it("names a linked hire in the change history", async () => {
    const column = await peopleColumn("planned_hires");
    const id = await linkingPerson(column, []);
    await ok(
      await test.request(everything.cookie, "PATCH", `/api/people/${id}`, {
        linked: { [column.id]: [recordOf("planned_hires")] },
      }),
    );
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
});
