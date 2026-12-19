// SPDX-License-Identifier: Apache-2.0

// Tests for recording exports through the API, against a PostgreSQL server of their own.

import { accessHistory, dataClasses } from "@fathom/db";
import {
  defaultClasses,
  draftsColumnClasses,
  type Field,
  monthGridTables,
  monthGridTableSchema,
  pageNeeds,
  type Permission,
  reaches,
  roleSchema,
  seesHiringPlan,
  startingRoles,
  withImplied,
  seesEmployment,
} from "@fathom/shared";
import { and, desc, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { startTestApp, type TestApp, unique } from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

afterEach(async () => {
  await test.connection.delete(dataClasses);
});

const seesPeople: Permission[] = ["people:view"];
const seesPersonal: Permission[] = ["people:view", "personal:view"];
const seesBoth: Permission[] = [...seesPersonal, "confidential:view"];

const name = "preferredName";
const start = "startDate";
const end = "endDate";

const exported = (
  cookie: string,
  columns: readonly string[],
  table = "people",
  details?: readonly string[],
) =>
  test.request(cookie, "POST", "/api/exports", {
    table,
    columns,
    ...(details === undefined ? {} : { details }),
  });

async function exportsBy(actorId: string) {
  return test.connection
    .select()
    .from(accessHistory)
    .where(
      and(
        eq(accessHistory.actorId, actorId),
        eq(accessHistory.action, "data-exported"),
      ),
    )
    .orderBy(desc(accessHistory.id));
}

describe("recording an export", () => {
  it("records one holding Personal columns, naming the table and those columns", async () => {
    // Given a reader of Personal details
    const reader = await test.signedIn(seesPersonal);

    // When they export names with start and end dates
    const response = await exported(reader.cookie, [name, start, end]);

    // Then the export is recorded with its Personal columns alone
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ recorded: true });
    const [entry] = await exportsBy(reader.id);
    expect(entry?.subjectId).toBeNull();
    expect(entry?.details).toEqual({
      exported: "People",
      personalColumns: ["Start", "End"],
    });
  });

  it("names Confidential columns apart, by the class the server holds", async () => {
    // Given start dates moved to Confidential
    const director = await test.signedIn("engineering-director");
    const moved = await test.request(
      director.cookie,
      "PUT",
      "/api/data-classes/startDate",
      { dataClass: "confidential" },
    );
    expect(moved.statusCode).toBe(200);
    const reader = await test.signedIn(seesBoth);

    // When start and end dates are exported
    await exported(reader.cookie, [start, end]);

    // Then each is named under its own class
    const [entry] = await exportsBy(reader.id);
    expect(entry?.details).toEqual({
      exported: "People",
      personalColumns: ["End"],
      confidentialColumns: ["Start"],
    });
  });

  it("finds an added column's class by its key", async () => {
    // Given a Confidential column added to People
    const director = await test.signedIn("engineering-director");
    const added = await test.request(
      director.cookie,
      "POST",
      "/api/people/columns",
      {
        name: unique("Fictional Link"),
        type: "link",
        visibility: "confidential",
        required: false,
      },
    );
    expect(added.statusCode, added.body).toBe(201);
    await test.approveLists();
    const { field } = added.json<{ field: Field }>();
    const reader = await test.signedIn(seesBoth);

    // When it is exported
    await exported(reader.cookie, [name, field.id]);

    // Then it is named as Confidential, by its own name
    const [entry] = await exportsBy(reader.id);
    expect(entry?.details).toEqual({
      exported: "People",
      confidentialColumns: [field.name],
    });
  });

  it("names a detail the rows hold, such as the hiring plan, by its class", async () => {
    const reader = await test.signedIn([...seesBoth, "hiring-plan:view"]);
    await exported(reader.cookie, [name], "people", ["hiringPlan"]);
    const [entry] = await exportsBy(reader.id);
    expect(entry?.details).toEqual({
      exported: "People",
      confidentialColumns: ["Hiring plan"],
    });
  });

  it("refuses the hiring plan to a role that doesn't see Confidential data", async () => {
    const reader = await test.signedIn(seesPersonal);
    const response = await exported(reader.cookie, [name], "people", [
      "hiringPlan",
    ]);
    expect(response.statusCode).toBe(403);
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("refuses the hiring plan to a role that sees Confidential data but isn't sent the plan", async () => {
    // Given a reader of Confidential data without View Hiring plan
    const reader = await test.signedIn(seesBoth);

    const response = await exported(reader.cookie, [name], "people", [
      "hiringPlan",
    ]);

    expect(response.statusCode).toBe(403);
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("records Start as the hiring plan for a role sent planned hires' target dates but not people's dates", async () => {
    // Given a reader of the hiring plan and Confidential data who doesn't see Personal data, whose
    // Start column holds only planned hires' target dates
    const reader = await test.signedIn([
      ...seesPeople,
      "confidential:view",
      "hiring-plan:view",
    ]);

    const response = await exported(reader.cookie, [name, start], "people", [
      "hiringPlan",
    ]);

    // Then the export is recorded, Start under the hiring plan's class, never refused as Personal
    expect(response.statusCode, response.body).toBe(200);
    const [entry] = await exportsBy(reader.id);
    expect(entry?.details).toEqual({
      exported: "People",
      confidentialColumns: ["Hiring plan", "Start"],
    });
  });

  it("records nothing for an export holding only General columns", async () => {
    const reader = await test.signedIn(seesPeople);
    const response = await exported(reader.cookie, [name, "employeeId"]);
    expect(response.json()).toEqual({ recorded: false });
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("refuses a column the table no longer has, whose class can't be checked", async () => {
    const reader = await test.signedIn(seesPersonal);
    const response = await exported(reader.cookie, [
      start,
      "a-column-since-removed",
    ]);
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      worded: true,
      error:
        "The table's columns have changed since the page opened. Reload the page and export again.",
    });
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("finds the class of a column only drafted to be added, which the page shows", async () => {
    // Given a Confidential column drafted to be added, not yet approved
    const director = await test.signedIn("engineering-director");
    const added = await test.request(
      director.cookie,
      "POST",
      "/api/people/columns",
      {
        name: unique("Fictional Drafted"),
        type: "link",
        visibility: "confidential",
        required: false,
      },
    );
    expect(added.statusCode, added.body).toBe(201);
    const { field } = added.json<{ field: Field }>();

    // When its maker exports it
    await exported(director.cookie, [name, field.id]);

    // Then it is recorded as Confidential
    const [entry] = await exportsBy(director.id);
    expect(entry?.details).toMatchObject({ confidentialColumns: [field.name] });
  });

  it("reads back in the access history as recorded", async () => {
    const reader = await test.signedIn(seesPersonal);
    await exported(reader.cookie, [start]);
    const administrator = await test.signedIn([
      "administration:view",
      "people:view",
    ]);
    const history = await test.request(
      administrator.cookie,
      "GET",
      "/api/access-history",
    );
    const { entries } = history.json<{
      entries: { action: string; actor: { id: string }; details: object }[];
    }>();
    expect(
      entries.find(
        (entry) =>
          entry.action === "data-exported" && entry.actor.id === reader.id,
      )?.details,
    ).toEqual({ exported: "People", personalColumns: ["Start"] });
  });

  it.each([
    ["features", ["features:view"]],
    ["activities", ["features:view"]],
    ["proposals", ["plan:view"]],
    ["projects", ["plan:view"]],
    ["customers", ["plan:view"]],
    ["milestones", ["plan:view"]],
    ["releases", ["features:view"]],
    ["schedules", ["configuration:view"]],
  ] as const)(
    "records nothing for %s, whose columns are all General",
    async (table, permissions) => {
      const reader = await test.signedIn(permissions);
      const response = await exported(reader.cookie, ["name"], table);
      expect(response.json()).toEqual({ recorded: false });
    },
  );
});

describe("who may record an export", () => {
  it("refuses an export naming a column the role can't see, recording nothing", async () => {
    const reader = await test.signedIn(seesPeople);
    const response = await exported(reader.cookie, [name, start]);
    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      worded: true,
      error: "This file holds Personal data, which this role can't see.",
    });
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("refuses a Confidential column to a role that sees only Personal data", async () => {
    // Given start dates moved to Confidential
    const director = await test.signedIn("engineering-director");
    await test.request(director.cookie, "PUT", "/api/data-classes/startDate", {
      dataClass: "confidential",
    });
    const reader = await test.signedIn(seesPersonal);

    // When they export start and end dates
    const response = await exported(reader.cookie, [start, end]);

    // Then the export is refused for its Confidential data
    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({
      worded: true,
      error: "This file holds Confidential data, which this role can't see.",
    });
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it.each([
    ["people", ["plan:view"]],
    ["features", ["plan:view"]],
    ["activities", ["plan:view"]],
    ["proposals", ["features:view"]],
    ["projects", ["features:view"]],
    ["customers", ["features:view"]],
    ["milestones", ["features:view"]],
  ] as const)(
    "refuses an export of %s to a role that doesn't see it",
    async (table, permissions) => {
      const reader = await test.signedIn(permissions);
      const response = await exported(reader.cookie, [name], table);
      expect(response.statusCode).toBe(403);
    },
  );

  it.each([
    ["a table it doesn't know", [name], "salaries"],
    ["a column named twice", [start, start], "people"],
  ] as const)("refuses an export of %s", async (_case, columns, table) => {
    const reader = await test.signedIn(seesPersonal);
    const response = await exported(reader.cookie, columns, table);
    expect(response.statusCode).toBe(400);
    expect(await exportsBy(reader.id)).toEqual([]);
  });
});

describe("recording an export of Accounts", () => {
  const accountsColumns = ["name", "email", "roles", "status", "created"];

  it("records accounts' names and email addresses as Personal, for a role that sees no one's Personal details", async () => {
    // Given an Administrator, who reads accounts but not people's Personal details
    const administrator = await test.signedIn(["administration:view"]);

    // When they export every column of Accounts
    const response = await exported(
      administrator.cookie,
      accountsColumns,
      "accounts",
    );

    // Then the export is recorded with its Personal columns, not refused for their class
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ recorded: true });
    const [entry] = await exportsBy(administrator.id);
    expect(entry?.details).toEqual({
      exported: "Accounts",
      personalColumns: ["Name", "Email address"],
    });
  });

  it("refuses a role that doesn't see accounts", async () => {
    const reader = await test.signedIn(seesBoth);

    const response = await exported(reader.cookie, accountsColumns, "accounts");

    expect(response.statusCode).toBe(403);
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("records nothing for one holding only General columns", async () => {
    const administrator = await test.signedIn(["administration:view"]);

    const response = await exported(
      administrator.cookie,
      ["roles", "status"],
      "accounts",
    );

    expect(response.json()).toEqual({ recorded: false });
    expect(await exportsBy(administrator.id)).toEqual([]);
  });

  it("refuses details, since accounts' rows hold none apart from their columns", async () => {
    const administrator = await test.signedIn(["administration:view"]);

    const response = await exported(
      administrator.cookie,
      accountsColumns,
      "accounts",
      ["hiringPlan"],
    );

    expect(response.statusCode).toBe(400);
    expect(await exportsBy(administrator.id)).toEqual([]);
  });

  it("refuses a column Accounts doesn't have", async () => {
    const administrator = await test.signedIn(["administration:view"]);

    const response = await exported(
      administrator.cookie,
      ["name", "salary"],
      "accounts",
    );

    expect(response.statusCode).toBe(409);
    expect(await exportsBy(administrator.id)).toEqual([]);
  });
});

describe("recording an export of Drafts", () => {
  const draftsColumns = Object.keys(draftsColumnClasses);

  it("records What changes and Reason as every class the role sees, since a draft's words can hold any", async () => {
    // Given a reader of Personal and Confidential details
    const reader = await test.signedIn(seesBoth);

    // When they export every column of Drafts
    const response = await exported(reader.cookie, draftsColumns, "drafts");

    // Then What changes and Reason are recorded under both classes
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ recorded: true });
    const [entry] = await exportsBy(reader.id);
    expect(entry?.details).toEqual({
      exported: "Drafts",
      personalColumns: ["What changes", "Reason"],
      confidentialColumns: ["What changes", "Reason"],
    });
  });

  it("records What changes and Reason under only the classes the role sees", async () => {
    const reader = await test.signedIn(seesPersonal);

    await exported(reader.cookie, ["record", "reason"], "drafts");

    const [entry] = await exportsBy(reader.id);
    expect(entry?.details).toEqual({
      exported: "Drafts",
      personalColumns: ["Reason"],
    });
  });

  it("records nothing for one without What changes or Reason", async () => {
    const reader = await test.signedIn(seesBoth);

    const response = await exported(
      reader.cookie,
      ["record", "state"],
      "drafts",
    );

    expect(response.json()).toEqual({ recorded: false });
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("records nothing for a role that sees only General data", async () => {
    const reader = await test.signedIn(seesPeople);

    const response = await exported(reader.cookie, draftsColumns, "drafts");

    expect(response.json()).toEqual({ recorded: false });
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("refuses a role that doesn't see Drafts", async () => {
    const reader = await test.signedIn(["personal:view"]);

    const response = await exported(reader.cookie, draftsColumns, "drafts");

    expect(response.statusCode).toBe(403);
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it.each(roleSchema.options)(
    "takes Drafts from a %s only if the role sees the Drafts page",
    async (role) => {
      // The role is one of the starting roles, each a key of them.
      // eslint-disable-next-line security/detect-object-injection
      const permissions = withImplied(startingRoles[role].permissions);
      const reader = await test.signedIn(role);

      const response = await exported(reader.cookie, draftsColumns, "drafts");

      expect(response.statusCode).toBe(
        reaches(pageNeeds.drafts, permissions) ? 200 : 403,
      );
    },
  );

  it("refuses details, since drafts' rows hold none apart from their columns", async () => {
    const reader = await test.signedIn(seesBoth);

    const response = await exported(reader.cookie, draftsColumns, "drafts", [
      "hiringPlan",
    ]);

    expect(response.statusCode).toBe(400);
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("refuses a column Drafts doesn't have", async () => {
    const reader = await test.signedIn(seesBoth);

    const response = await exported(
      reader.cookie,
      ["record", "salary"],
      "drafts",
    );

    expect(response.statusCode).toBe(409);
    expect(await exportsBy(reader.id)).toEqual([]);
  });
});

describe("recording an export of Capacity's month grids", () => {
  const gridColumns = ["name", "2026-11", "2026-12"];
  const employment = ["startDate", "endDate"];

  it("records the details Allocations' months hold, each by its class", async () => {
    // Given start dates moved to Confidential
    const director = await test.signedIn("engineering-director");
    await test.request(director.cookie, "PUT", "/api/data-classes/startDate", {
      dataClass: "confidential",
    });
    const manager = await test.signedIn("engineering-manager");

    // When Allocations is exported
    const response = await exported(
      manager.cookie,
      gridColumns,
      "allocations",
      employment,
    );

    // Then the export names each detail under its class, and no column
    expect(response.json()).toEqual({ recorded: true });
    const [entry] = await exportsBy(manager.id);
    expect(entry?.details).toEqual({
      exported: "People on Capacity",
      personalColumns: ["End date"],
      confidentialColumns: ["Start date"],
    });
  });

  it("records Features by its own name", async () => {
    const manager = await test.signedIn("engineering-manager");

    await exported(
      manager.cookie,
      gridColumns,
      "capacity-features",
      employment,
    );

    const [entry] = await exportsBy(manager.id);
    expect(entry?.details).toEqual({
      exported: "Features on Capacity",
      personalColumns: ["Start date", "End date"],
    });
  });

  it("records the grid's details though the page names none, since every row's months hold them", async () => {
    const manager = await test.signedIn("engineering-manager");

    await exported(manager.cookie, gridColumns, "allocations", []);

    const [entry] = await exportsBy(manager.id);
    expect(entry?.details).toEqual({
      exported: "People on Capacity",
      personalColumns: ["Start date", "End date"],
    });
  });

  it("records the hiring plan, by its class, where the page says planned hires' rows are in the file", async () => {
    const director = await test.signedIn("engineering-director");

    await exported(director.cookie, gridColumns, "allocations", ["hiringPlan"]);

    const [entry] = await exportsBy(director.id);
    expect(entry?.details).toEqual({
      exported: "People on Capacity",
      personalColumns: ["Start date", "End date"],
      confidentialColumns: ["Hiring plan"],
    });
  });

  it("records nothing where Data classes make the grid's details General", async () => {
    const director = await test.signedIn("engineering-director");
    for (const field of employment) {
      await test.request(director.cookie, "PUT", `/api/data-classes/${field}`, {
        dataClass: "general",
      });
    }
    const manager = await test.signedIn("engineering-manager");

    const response = await exported(manager.cookie, gridColumns, "allocations");

    expect(response.json()).toEqual({ recorded: false });
    expect(await exportsBy(manager.id)).toEqual([]);
  });

  // The access control pattern: every role on its own, allowed exactly when it holds what shows the
  // grid, and recorded only when it sees the classes its months are made from.
  it.each(
    roleSchema.options.flatMap((role) =>
      monthGridTableSchema.options.map((grid) => [grid, role] as const),
    ),
  )(
    "records an export of %s by a %s only if the role sees it",
    async (grid, role) => {
      // The role is one of the starting roles, each a key of them.
      // eslint-disable-next-line security/detect-object-injection
      const permissions = withImplied(startingRoles[role].permissions);
      // The grid is one of the typed grids, each a key of the grids.
      // eslint-disable-next-line security/detect-object-injection
      const { needs } = monthGridTables[grid];
      const reader = await test.signedIn(role);

      const response = await exported(reader.cookie, gridColumns, grid);

      const sees = needs.every((permission) =>
        permissions.includes(permission),
      );
      const holdsMonths = seesEmployment({
        permissions,
        dataClasses: defaultClasses,
      });
      expect(response.statusCode).toBe(sees ? 200 : 403);
      expect(await exportsBy(reader.id)).toHaveLength(
        sees && holdsMonths ? 1 : 0,
      );
    },
  );

  it.each(roleSchema.options)(
    "takes the hiring plan from a %s only if the role is sent the plan",
    async (role) => {
      // The role is one of the starting roles, each a key of them.
      // eslint-disable-next-line security/detect-object-injection
      const permissions = withImplied(startingRoles[role].permissions);
      const reader = await test.signedIn(role);

      const response = await exported(
        reader.cookie,
        gridColumns,
        "capacity-features",
        ["hiringPlan"],
      );

      const access = { permissions, dataClasses: defaultClasses };
      const sees =
        monthGridTables["capacity-features"].needs.every((permission) =>
          permissions.includes(permission),
        ) && seesHiringPlan(access);
      expect(response.statusCode).toBe(sees ? 200 : 403);
    },
  );

  it("refuses the hiring plan to a role that sees the grid but isn't sent the plan, recording nothing", async () => {
    // Given a role seeing Features' Personal and Confidential data, but not the hiring plan
    const reader = await test.signedIn([
      "allocations:view",
      "feature-teams:view",
      "people:view",
      "personal:view",
      "confidential:view",
    ]);

    const response = await exported(
      reader.cookie,
      gridColumns,
      "capacity-features",
      ["hiringPlan"],
    );

    expect(response.statusCode).toBe(403);
    expect(await exportsBy(reader.id)).toEqual([]);
  });

  it("refuses an export from someone signed out", async () => {
    const response = await exported("", gridColumns, "allocations");

    expect(response.statusCode).toBe(401);
  });

  it("refuses a detail the grid doesn't hold, recording nothing", async () => {
    const manager = await test.signedIn("engineering-manager");

    const response = await exported(
      manager.cookie,
      gridColumns,
      "allocations",
      ["featureTeamDates"],
    );

    expect(response.statusCode).toBe(400);
    expect(await exportsBy(manager.id)).toEqual([]);
  });

  it("refuses a column that isn't a month, recording nothing", async () => {
    const manager = await test.signedIn("engineering-manager");

    const response = await exported(
      manager.cookie,
      ["name", "salary"],
      "allocations",
    );

    expect(response.statusCode).toBe(409);
    expect(await exportsBy(manager.id)).toEqual([]);
  });
});
