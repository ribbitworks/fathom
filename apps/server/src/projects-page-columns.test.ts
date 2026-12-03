// SPDX-License-Identifier: Apache-2.0

// Integration tests for the columns added to the Projects page's tables, against a PostgreSQL server
// of their own: records' values, drafted, approved and read with the plan, who sees the columns, and
// the column rules that count records.

import {
  changes,
  drafts,
  fields,
  fieldValues,
  privateChanges,
} from "@fathom/db";
import {
  type AddedPlan,
  customerColumnKeys,
  type Field,
  planColumnsIn,
  projectColumnKeys,
  type ProjectPlan,
  proposalColumnKeys,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addList,
  closePlanColumnTests,
  planApprover as approver,
  planner,
  startPlanColumnTests,
  test,
} from "./test-plan-columns.ts";
import { errorOf, unique } from "./test-app.ts";

beforeAll(startPlanColumnTests);

afterAll(closePlanColumnTests);

const runbook = { address: "https://example.com/runbook", text: "" };

const approve = async (body: object) => {
  const response = await test.request(
    approver.cookie,
    "POST",
    "/api/drafts/approval",
    body,
  );
  expect(response.statusCode, response.body).toBe(200);
};

async function readPlan(cookie = planner.cookie): Promise<ProjectPlan> {
  const response = await test.request(cookie, "GET", "/api/projects");
  expect(response.statusCode, response.body).toBe(200);
  return response.json<ProjectPlan>();
}

// The page's tables taking added columns, with the kind of record each holds, its own columns'
// keys, and the column holding its records' values.
const tables = [
  {
    table: "proposals",
    keys: proposalColumnKeys,
    kind: "proposal",
    holder: fieldValues.proposalId,
  },
  {
    table: "projects",
    keys: projectColumnKeys,
    kind: "project",
    holder: fieldValues.projectId,
  },
  {
    table: "customers",
    keys: customerColumnKeys,
    kind: "customer",
    holder: fieldValues.customerId,
  },
] as const;

describe.each(tables)("columns on $table", ({ table, kind, keys, holder }) => {
  type Rec = ProjectPlan[typeof table][number];

  async function addColumn(body: object): Promise<Field> {
    const response = await test.request(
      planner.cookie,
      "POST",
      `/api/${table}/columns`,
      { name: unique("Fictional Column"), ...body },
    );
    expect(response.statusCode, response.body).toBe(201);
    return response.json<{ field: Field }>().field;
  }

  async function liveColumn(body: object = {}): Promise<Field> {
    const field = await addColumn(body);
    await approve({ columns: [field.id] });
    return field;
  }

  const linkColumn = () => liveColumn({ type: "link", visibility: "general" });

  const recordsIn = (plan: ProjectPlan): readonly Rec[] =>
    // The table is always one of the fixed tables above.
    // eslint-disable-next-line security/detect-object-injection
    plan[table];
  const recordIn = (plan: ProjectPlan, id: string | undefined) =>
    recordsIn(plan).find((record) => record.id === id) as Rec;

  async function draftRecord(body: object = {}): Promise<Rec> {
    const response = await test.request(
      planner.cookie,
      "POST",
      `/api/${table}`,
      { records: [{ name: unique("Fictional Record"), ...body }] },
    );
    expect(response.statusCode, response.body).toBe(201);
    const { plan, ids } = response.json<AddedPlan>();
    return recordIn(plan, ids[0]);
  }

  async function liveRecord(body: object = {}): Promise<Rec> {
    const record = await draftRecord(body);
    await approve({ records: [{ type: kind, id: record.id }] });
    return record;
  }

  const heldBy = (id: string) =>
    test.connection
      .select({ fieldId: fieldValues.fieldId })
      .from(fieldValues)
      .where(eq(holder, id));

  describe("a record's values", () => {
    it("are drafted with the record, read with the table's columns, and kept once approved", async () => {
      // Given a live column on the table
      const field = await linkColumn();

      // When a record is drafted with a value in it, and approved
      const record = await draftRecord({ links: { [field.id]: runbook } });
      await approve({ records: [{ type: kind, id: record.id }] });

      // Then the draft held the value, the plan names the column after the built-in ones, and the
      // value is kept as the record's
      expect(record.links[field.id]).toEqual(runbook);
      const columns = planColumnsIn(await readPlan(), table);
      expect(columns.fields.map(({ id }) => id)).toContain(field.id);
      expect(columns.order.slice(0, keys.length)).toEqual(keys);
      expect(await heldBy(record.id)).toEqual([{ fieldId: field.id }]);
    });

    it("show a changed value as the draft's, with the live one beside, keeping those not named", async () => {
      const field = await linkColumn();
      const other = await linkColumn();
      const record = await liveRecord({
        links: { [field.id]: runbook, [other.id]: runbook },
      });
      const changed = { address: "https://example.com/changed", text: "" };

      const response = await test.request(
        planner.cookie,
        "PUT",
        `/api/${table}/${record.id}`,
        { name: record.name, links: { [field.id]: changed } },
      );

      expect(response.statusCode, response.body).toBe(200);
      const shown = recordIn(
        response.json<{ plan: ProjectPlan }>().plan,
        record.id,
      );
      expect(shown.links).toEqual({ [field.id]: changed, [other.id]: runbook });
      expect(shown.draft?.changed).toEqual([field.id]);
      expect(shown.draft?.live.links).toEqual({ [field.id]: runbook });
    });

    it("are recorded as removed from each record when their column is removed", async () => {
      const field = await linkColumn();
      const record = await liveRecord({ links: { [field.id]: runbook } });

      const removed = await test.request(
        planner.cookie,
        "DELETE",
        `/api/${table}/columns/${field.id}`,
      );
      expect(removed.statusCode, removed.body).toBe(200);
      await approve({ columns: [field.id] });

      expect(await heldBy(record.id)).toEqual([]);
      const recorded = await test.connection
        .select({ action: changes.action })
        .from(changes)
        .where(
          and(
            eq(changes.recordId, record.id),
            eq(changes.field, `value:${field.id}`),
            eq(changes.draft, false),
          ),
        );
      expect(recorded.map(({ action }) => action)).toContain("changed");
    });
  });

  describe("a record given a value in a column only drafted to be added", () => {
    it("is approved with the column by an approver with Approve Plan alone", async () => {
      // Given a column drafted to be added to the table, and a record given a value in it
      const field = await addColumn({ type: "link", visibility: "general" });
      const record = await draftRecord({ links: { [field.id]: runbook } });
      const planApprover = await test.signedIn([
        "plan:approve",
        "plan:view",
        "people:view",
      ]);

      // When the record alone is approved
      const approved = await test.request(
        planApprover.cookie,
        "POST",
        "/api/drafts/approval",
        { records: [{ type: kind, id: record.id }] },
      );

      // Then the column is approved with it, holding the record's value
      expect(approved.statusCode, approved.body).toBe(200);
      const [live] = await test.connection
        .select({ id: fields.id })
        .from(fields)
        .where(eq(fields.id, field.id));
      expect(live).toEqual({ id: field.id });
      expect(await heldBy(record.id)).toEqual([{ fieldId: field.id }]);
    });
  });

  describe("reading the columns", () => {
    it("shows them, their values, changes and links only to those who see the plan", async () => {
      const { listId, choices } = await addList();
      const field = await liveColumn({ listId });
      await liveRecord({ values: { [field.id]: choices.slice(0, 1) } });
      const sights = await Promise.all(
        (["plan:view", "features:view"] as const).map(async (permission) => {
          const { cookie } = await test.signedIn([permission]);
          const read = async (url: string) =>
            (await test.request(cookie, "GET", url)).body;
          return {
            columns: planColumnsIn(await readPlan(cookie), table),
            records: recordsIn(await readPlan(cookie)).length > 0,
            inHistory: (await read("/api/changes")).includes(field.name),
            byLink: await read(`/api/go/column/${String(field.keyNumber)}`),
          };
        }),
      );

      expect(sights[0]).toMatchObject({ records: true, inHistory: true });
      const seen = sights[0]?.columns;
      expect(seen?.fields.map(({ id }) => id)).toContain(field.id);
      expect(seen?.order).toContain(field.id);
      expect(seen?.lists.map(({ id }) => id)).toContain(listId);
      expect(sights[1]).toEqual({
        columns: { fields: [], order: [], lists: [] },
        records: false,
        inHistory: false,
        byLink: '{"result":"nothing"}',
      });
    });

    it("finds one by its link", async () => {
      const field = await addColumn({ type: "link", visibility: "general" });

      const found = await test.request(
        planner.cookie,
        "GET",
        `/api/go/column/${String(field.keyNumber)}`,
      );

      expect(found.json()).toEqual({
        result: "found",
        kind: "column",
        id: field.id,
        table,
      });
    });
  });

  describe("a column records hold values in", () => {
    it("cannot be required while records have no value in it", async () => {
      // Given a live record, and no drafts of the kind, which are refused first
      await liveRecord();
      for (const drafted of [drafts, privateChanges]) {
        await test.connection
          .delete(drafted)
          .where(eq(drafted.recordType, kind));
      }

      const response = await test.request(
        planner.cookie,
        "POST",
        `/api/${table}/columns`,
        {
          name: unique("Fictional Runbook"),
          type: "link",
          visibility: "general",
          required: true,
        },
      );

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toMatch(
        / ha(s|ve) no .+, so it cannot be required yet$/u,
      );
    });

    it("cannot link to a table", async () => {
      for (const linkedTable of ["people", "features"]) {
        const response = await test.request(
          planner.cookie,
          "POST",
          `/api/${table}/columns`,
          {
            name: unique("Fictional Account Lead"),
            type: "record",
            visibility: "general",
            linkedTable,
          },
        );

        expect(errorOf(response)).toMatch(/ columns can't link to records$/u);
      }
    });

    it("cannot take one choice while a record has several", async () => {
      const { listId, choices } = await addList();
      const field = await liveColumn({ listId, multiple: true });
      await liveRecord({ values: { [field.id]: choices } });

      const response = await test.request(
        planner.cookie,
        "PUT",
        `/api/${table}/columns/${field.id}`,
        { name: field.name, listId, multiple: false },
      );

      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toBe(
        `1 ${kind} has several choices for ${field.name}, so it cannot take only one yet`,
      );
    });
  });
});
