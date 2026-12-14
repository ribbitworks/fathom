// SPDX-License-Identifier: Apache-2.0

// Tests for People columns that change over time against a migrated PostgreSQL server: Required
// counting today's values, removing the column, undoing a change or its creation, the access history of planned
// values, and a day's change hidden with its linked table.

import {
  accessHistory,
  datedValues,
  fields,
  recordChanges,
  valueField,
} from "@fathom/db";
import {
  type ChangeHistory,
  type Field,
  type Permission,
  type Person,
  type ProjectPlan,
  startingRoles,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { approvedPerson, errorOf, ok, unique } from "./test-app.ts";
import {
  closeDayTests,
  cookie,
  startDayTests,
  test,
} from "./test-people-days.ts";

beforeAll(startDayTests);

afterAll(closeDayTests);

const earlier = "2026-01-05";
const later = "2026-09-01";

const approve = async (body: object) => {
  const approver = await test.signedIn("engineering-director");
  await ok(
    await test.request(approver.cookie, "POST", "/api/drafts/approval", body),
  );
};

const approved = async (id: string) => {
  await approve({ people: [id] });
};

async function datedColumn(body: object = {}): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await test.request(cookie, "POST", "/api/people/columns", {
      name: unique("Fictional Desk"),
      type: "text",
      visibility: "general",
      dated: true,
      ...body,
    }),
    201,
  );
  await test.approveLists();
  return field;
}

// The column's own id, never one a person gives.
/* eslint-disable security/detect-object-injection */
const deskOf = async (id: string, fieldId: string, on?: string) =>
  (
    await ok<{ people: Person[] }>(
      await test.request(
        cookie,
        "GET",
        on === undefined ? "/api/people" : `/api/people?on=${on}`,
      ),
    )
  ).people.find((one) => one.id === id)?.texts?.[fieldId];
/* eslint-enable security/detect-object-injection */

// A feature added and approved, for a column to link to.
async function feature(): Promise<string> {
  const name = unique("Fictional Feature");
  const planner = await test.signedIn("product-manager");
  const { plan } = await ok<{ plan: ProjectPlan }>(
    await test.request(planner.cookie, "POST", "/api/features", {
      records: [{ name }],
    }),
    201,
  );
  const id = String(plan.features.find((one) => one.name === name)?.id);
  await approve({ records: [{ type: "feature", id }] });
  return id;
}

describe("a column that changes over time", () => {
  it("counts those with a value today when it is made required", async () => {
    // Given a column someone has no value in, and the count Required is refused with
    const desk = await datedColumn();
    await approvedPerson(test, cookie, approved, { startDate: "2025-01-06" });
    const missing = async () => {
      const refused = await test.request(
        cookie,
        "PUT",
        `/api/people/columns/${desk.id}`,
        {
          name: desk.name,
          type: "text",
          visibility: "general",
          required: true,
        },
      );
      expect(refused.statusCode, refused.body).toBe(409);
      return Number(/^(\d+)/u.exec(errorOf(refused))?.[1]);
    };
    const before = await missing();

    // When someone is added with a value in it
    await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });

    // Then as many are still missing one
    expect(await missing()).toBe(before);
  });

  it("is removed with everyone's values on every day", async () => {
    const desk = await datedColumn();
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });

    await ok(
      await test.request(cookie, "DELETE", `/api/people/columns/${desk.id}`),
    );
    await approve({ columns: [desk.id] });

    expect(
      await test.connection
        .select({ id: datedValues.id })
        .from(datedValues)
        .where(eq(datedValues.personId, id)),
    ).not.toContainEqual(expect.objectContaining({ fieldId: desk.id }));
    expect(
      await test.connection
        .select({ id: fields.id })
        .from(fields)
        .where(eq(fields.id, desk.id)),
    ).toEqual([]);
  });

  it("puts the value before back when its change is undone", async () => {
    const desk = await datedColumn();
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await test.request(cookie, "PATCH", `/api/people/${id}`, {
        texts: { [desk.id]: "North 2" },
      }),
    );
    expect(await deskOf(id, desk.id)).toBe("North 2");

    await ok(await test.request(cookie, "POST", `/api/undo/${changeSetId}`));

    expect(await deskOf(id, desk.id)).toBe("Harbour 4");
  });

  it("puts a deleted person's value back from their start when the deletion is undone", async () => {
    const desk = await datedColumn();
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await test.request(cookie, "DELETE", `/api/people/${id}`),
    );

    await ok(await test.request(cookie, "POST", `/api/undo/${changeSetId}`));

    expect(await deskOf(id, desk.id)).toBe("Harbour 4");
    expect(await deskOf(id, desk.id, earlier)).toBe("Harbour 4");
  });

  it("puts a live change's value back from today, as one recorded by another version of Fathom", async () => {
    const desk = await datedColumn();
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });
    const maker = await test.signedIn("workforce-administrator");
    const changeSetId = await test.connection.transaction((transaction) =>
      recordChanges(transaction, { userId: maker.id, roleId: null }, [
        {
          recordType: "person",
          recordId: id,
          action: "changed",
          field: valueField(desk.id),
          tier: "general",
          oldValue: { text: "North 2" },
          newValue: { text: "Harbour 4" },
        },
      ]),
    );

    await ok(
      await test.request(
        maker.cookie,
        "POST",
        `/api/undo/${String(changeSetId)}`,
      ),
    );

    expect(await deskOf(id, desk.id)).toBe("North 2");
    expect(await deskOf(id, desk.id, earlier)).toBe("Harbour 4");
  });

  it("is not taken back by undoing its creation once someone holds a value", async () => {
    const { field, changeSetId } = await ok<{
      field: Field;
      changeSetId: string;
    }>(
      await test.request(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Desk"),
        type: "text",
        visibility: "general",
        dated: true,
      }),
      201,
    );
    await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [field.id]: "Harbour 4" },
    });

    const refused = await test.request(
      cookie,
      "POST",
      `/api/undo/${changeSetId}`,
    );

    expect([refused.statusCode, errorOf(refused)]).toEqual([
      409,
      "This has been changed since, so it can no longer be undone.",
    ]);
  });

  it("records a view of planned values when People today shows a coming value", async () => {
    const desk = await datedColumn();
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
      texts: { [desk.id]: "Harbour 4" },
    });
    await ok(
      await test.request(cookie, "PATCH", `/api/people/${id}`, {
        texts: { [desk.id]: "North 2" },
        valuesFrom: { [desk.id]: later },
      }),
    );
    await approved(id);

    const reader = await test.signedIn("workforce-administrator");
    await ok(await test.request(reader.cookie, "GET", "/api/people"));

    expect(
      await test.connection
        .select({ id: accessHistory.id })
        .from(accessHistory)
        .where(
          and(
            eq(accessHistory.actorId, reader.id),
            eq(accessHistory.action, "planned-values-viewed"),
          ),
        ),
    ).toHaveLength(1);
  });

  it("hides a day's change of a Record column from a role that can't see its linked table", async () => {
    // Given a column linking to Features, changed from an earlier day
    const column = await datedColumn({
      type: "record",
      linkedTable: "features",
    });
    const id = await approvedPerson(test, cookie, approved, {
      startDate: "2025-01-06",
    });
    await ok(
      await test.request(cookie, "PATCH", `/api/people/${id}`, {
        linked: { [column.id]: [await feature()] },
        valuesFrom: { [column.id]: earlier },
      }),
    );
    await approved(id);

    // When the change history is read by one who sees past values, with Features and without
    const dayChanges = async (role: Permission[]) => {
      const reader = await test.signedIn(role);
      const { entries } = await ok<ChangeHistory>(
        await test.request(reader.cookie, "GET", "/api/changes"),
      );
      return entries.flatMap(({ records }) =>
        records.flatMap(({ fields: changed }) =>
          changed.filter(
            ({ field, column: named }) =>
              field === "valueFrom" && named === column.name,
          ),
        ),
      ).length;
    };
    const administrator = [
      ...startingRoles["workforce-administrator"].permissions,
    ];
    const withoutFeatures = administrator.filter(
      (permission) => !permission.startsWith("features:"),
    );

    // Then only one who sees Features too is told of it
    expect(await dayChanges(administrator)).toBeGreaterThan(0);
    expect(await dayChanges(withoutFeatures)).toBe(0);
  });
});
