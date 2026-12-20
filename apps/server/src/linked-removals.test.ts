// SPDX-License-Identifier: Apache-2.0

// Tests for removing a record a Record column links to, for each table beyond People and Features,
// against a PostgreSQL server of their own: refused, naming the column, while a value links to it,
// and taking private pages' links with it, a project's milestones' too.

import { type Field, type LinkedTable, permissionSchema } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  errorOf,
  ok,
  startTestApp,
  type TestApp,
  type TestUser,
  testPosition,
  unique,
} from "./test-app.ts";
import {
  numberColumn,
  pageUrl,
  privatePageHelpers,
  type SavedPage,
} from "./test-private-pages.ts";

let test: TestApp;
// Holds every permission, so edits and approves every kind of record.
let everything: TestUser;

beforeAll(async () => {
  test = await startTestApp();
  everything = await test.signedIn(permissionSchema.options);
});

afterAll(async () => {
  await test.close();
});

const { sent, makePage, read } = privatePageHelpers(() => test);

const approval = (body: object) =>
  test.request(everything.cookie, "POST", "/api/drafts/approval", body);

// How a record of each table is added and removed, each approved, by the drafts its own page makes.
interface Removable {
  add: () => Promise<string>;
  remove: (id: string) => ReturnType<typeof approval>;
}

const planRecord = (path: string, type: string): Removable => ({
  add: async () => {
    const { ids } = await sent<{ ids: string[] }>(
      everything,
      "POST",
      `/api/${path}`,
      { records: [{ name: unique("Fictional Record") }] },
      201,
    );
    const id = String(ids[0]);
    await ok(await approval({ records: [{ type, id }] }));
    return id;
  },
  remove: async (id) => {
    await sent(everything, "DELETE", `/api/${path}/${id}`);
    return approval({ records: [{ type, id }] });
  },
});

const removables = {
  projects: planRecord("projects", "project"),
  customers: planRecord("customers", "customer"),
  feature_teams: {
    add: async () => {
      const { id } = await sent<{ id: string }>(
        everything,
        "POST",
        "/api/feature-teams",
        { name: unique("Fictional Feature Team") },
        201,
      );
      await ok(await approval({ featureTeams: [id] }));
      return id;
    },
    remove: async (id) => {
      await sent(everything, "DELETE", `/api/feature-teams/${id}`);
      return approval({ featureTeams: [id] });
    },
  },
  planned_hires: {
    add: async () => {
      const { ids } = await sent<{ ids: string[] }>(
        everything,
        "POST",
        "/api/planned-hires",
        {
          hires: [
            {
              name: unique("Fictional Planned Hire"),
              positionId: testPosition,
              targetDate: "2027-03-15",
            },
          ],
        },
        201,
      );
      const id = String(ids[0]);
      await ok(await approval({ plannedHires: [id] }));
      return id;
    },
    remove: async (id) => {
      await sent(everything, "DELETE", `/api/planned-hires/${id}`);
      return approval({ plannedHires: [id] });
    },
  },
} as const satisfies Partial<Record<LinkedTable, Removable>>;

const recordColumn = (linkedTable: LinkedTable) => ({
  name: unique("Fictional Link"),
  type: "record",
  visibility: "general",
  linkedTable,
});

// A live People column linking to the table.
async function peopleColumn(linkedTable: LinkedTable): Promise<Field> {
  const { field } = await sent<{ field: Field }>(
    everything,
    "POST",
    "/api/people/columns",
    recordColumn(linkedTable),
    201,
  );
  await test.approveLists();
  return field;
}

// A live person whose value in the column links to the record.
const linkingPerson = (column: { id: string }, linked: string) =>
  approvedPerson(
    test,
    everything.cookie,
    async (id) => {
      await ok(await approval({ people: [id] }));
    },
    { linked: { [column.id]: [linked] } },
  );

// A private page whose row links to the records of the tables given.
async function privatelyLinked(
  links: readonly { table: LinkedTable; id: string }[],
) {
  const { page } = await makePage(everything, [
    numberColumn("Number"),
    ...links.map(({ table }) => recordColumn(table)),
  ]);
  const added = await sent<SavedPage>(
    everything,
    "POST",
    `${pageUrl(page)}/rows`,
    {
      numbers: { [String(page.firstFieldId)]: 1 },
      linked: Object.fromEntries(
        links.map(({ id }, index) => [
          String(page.columns[index + 1]?.id),
          [id],
        ]),
      ),
    },
    201,
  );
  expect(Object.keys(added.page.rows[0]?.linked ?? {})).toHaveLength(
    links.length,
  );
  return page;
}

describe.each(Object.keys(removables) as (keyof typeof removables)[])(
  "removing a record of %s",
  (table) => {
    // The table is always one of the listed tables.
    // eslint-disable-next-line security/detect-object-injection
    const { add, remove } = removables[table];

    it("is refused, naming the column, while a value links to it", async () => {
      const id = await add();
      const column = await peopleColumn(table);
      await linkingPerson(column, id);
      const refused = await remove(id);
      expect([refused.statusCode, errorOf(refused)]).toEqual([
        409,
        `This is linked from ${column.name}; remove that link first.`,
      ]);
    });

    it("goes ahead, taking a private page's link with it", async () => {
      const id = await add();
      const page = await privatelyLinked([{ table, id }]);
      await ok(await remove(id));
      expect((await read(everything, page)).rows[0]?.linked).toEqual({});
    });
  },
);

describe("removing a project with its milestones", () => {
  it("takes a private page's links to the project and to a milestone", async () => {
    // Given a project with a milestone, both linked from a private page's row
    const project = await removables.projects.add();
    const { ids } = await sent<{ ids: string[] }>(
      everything,
      "POST",
      "/api/milestones",
      {
        records: [
          {
            projectId: project,
            name: unique("Fictional Milestone"),
            date: "2027-03-01",
          },
        ],
      },
      201,
    );
    const milestone = String(ids[0]);
    await ok(
      await approval({ records: [{ type: "milestone", id: milestone }] }),
    );
    const page = await privatelyLinked([
      { table: "projects", id: project },
      { table: "milestones", id: milestone },
    ]);

    // When the project is removed, with its milestone
    await sent(everything, "DELETE", `/api/projects/${project}`);
    await ok(
      await approval({
        records: [
          { type: "project", id: project },
          { type: "milestone", id: milestone },
        ],
      }),
    );

    // Then the row keeps neither link
    expect((await read(everything, page)).rows[0]?.linked).toEqual({});
  });
});

describe("removing a record with the record linking to it", () => {
  it("goes ahead when both are removed in one approval, of different kinds", async () => {
    // Given a project, and a person whose People column links to it
    const project = await removables.projects.add();
    const column = await peopleColumn("projects");
    const person = await linkingPerson(column, project);

    // When both are removed in one approval
    await sent(everything, "DELETE", `/api/projects/${project}`);
    await sent(everything, "DELETE", `/api/people/${person}`);
    const approved = await approval({
      records: [{ type: "project", id: project }],
      people: [person],
    });

    // Then the approval goes ahead
    expect(approved.statusCode, approved.body).toBe(200);
  });
});

describe("a removal refused for a link", () => {
  it("doesn't name a column the approver can't see", async () => {
    // Given a customer linked from a People column, and an approver who doesn't see People
    const id = await removables.customers.add();
    const column = await peopleColumn("customers");
    await linkingPerson(column, id);
    await sent(everything, "DELETE", `/api/customers/${id}`);
    const approver = await test.signedIn(
      permissionSchema.options.filter(
        (permission) => !permission.startsWith("people:"),
      ),
    );

    // When the approver approves the removal
    const refused = await test.request(
      approver.cookie,
      "POST",
      "/api/drafts/approval",
      { records: [{ type: "customer", id }] },
    );

    // Then the column isn't named
    expect(errorOf(refused)).toBe(
      "A column this role can't see still links to this.",
    );
  });
});
