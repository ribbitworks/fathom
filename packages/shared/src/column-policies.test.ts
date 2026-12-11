// SPDX-License-Identifier: Apache-2.0

// Tests for who sees and changes the columns added to each table.

import { describe, expect, it } from "vitest";
import {
  type Permission,
  permissionSchema,
  roleSchema,
  startingRoles,
  withImplied,
} from "./access.ts";
import {
  addedColumnsRefusal,
  canBeRequiredOn,
  canChangeOverTimeOn,
  columnTablePolicies,
  editsColumnsOf,
  firstLinkedTables,
  linkedTablePolicies,
  mayUploadTo,
  mostAddedColumns,
  seesColumnOf,
  seesColumnTable,
  seesLinkedTable,
  tooManyAddedColumns,
} from "./column-policies.ts";
import { type ColumnTable, columnTableSchema } from "./column-tables.ts";
import { type ClassAccess, defaultClasses } from "./data-classes.ts";
import { type LinkedTable, linkedTableSchema } from "./people.ts";

describe("seesColumnTable", () => {
  it.each([
    ["people", ["people:view"]],
    ["features", ["features:view"]],
    ["activities", ["features:view"]],
    ["proposals", ["plan:view"]],
    ["projects", ["plan:view"]],
    ["customers", ["plan:view"]],
    ["milestones", ["plan:view"]],
    ["releases", ["features:view"]],
    ["schedules", ["features:view", "configuration:view"]],
  ] as const)(
    "shows %s with any of %j and no other permission",
    (table, shows) => {
      expect(
        permissionSchema.options.filter((permission) =>
          seesColumnTable([permission], table),
        ),
      ).toEqual(shows);
    },
  );
});

describe("editsColumnsOf", () => {
  it.each([
    ["people", ["people:edit", "people:view"], true],
    ["people", ["people:edit"], false],
    ["people", ["people:view"], false],
    ["people", ["configuration:edit", "people:view"], false],
    ["features", ["features:edit", "features:view", "people:view"], true],
    ["features", ["features:edit", "people:view"], false],
    ["features", ["features:edit", "features:view"], false],
    ["features", ["configuration:edit", "people:view"], false],
    ["activities", ["features:edit", "features:view", "people:view"], true],
    ["activities", ["features:edit", "features:view"], false],
    ["activities", ["plan:edit", "people:view"], false],
    ["proposals", ["plan:edit", "plan:view", "people:view"], true],
    ["proposals", ["plan:edit", "plan:view"], false],
    ["proposals", ["features:edit", "people:view"], false],
    ["projects", ["plan:edit", "plan:view", "people:view"], true],
    ["customers", ["plan:edit", "plan:view", "people:view"], true],
    ["milestones", ["plan:edit", "plan:view", "people:view"], true],
    ["releases", ["features:edit", "features:view", "people:view"], true],
    ["releases", ["plan:edit", "features:view", "people:view"], false],
    ["schedules", ["plan:edit", "features:view", "people:view"], true],
    [
      "schedules",
      ["configuration:edit", "configuration:view", "people:view"],
      true,
    ],
    ["schedules", ["plan:edit", "configuration:view", "people:view"], true],
    ["schedules", ["plan:edit", "plan:view", "people:view"], false],
    ["schedules", ["plan:edit", "features:view"], false],
  ] as const)("on %s, with %j, is %s", (table, permissions, expected) => {
    expect(editsColumnsOf(permissions, table)).toBe(expected);
  });
});

// A role holding the permissions given, with the classes Fathom starts with.
const holding = (permissions: readonly Permission[]): ClassAccess => ({
  permissions,
  dataClasses: defaultClasses,
});

// Each table a Record column links to, with the least a role holds to see it.
const sightOf: readonly (readonly [LinkedTable, readonly Permission[]])[] = [
  ["people", ["people:view"]],
  ["features", ["features:view"]],
  ["projects", ["plan:view"]],
  ["proposals", ["plan:view"]],
  ["customers", ["plan:view"]],
  ["milestones", ["plan:view"]],
  ["releases", ["features:view"]],
  ["schedules", ["configuration:view"]],
  ["feature_teams", ["feature-teams:view"]],
  ["activities", ["features:view"]],
  ["planned_hires", ["people:view", "hiring-plan:view", "confidential:view"]],
];

describe("linkedTablePolicies", () => {
  it.each([
    ["people", "People", "person"],
    ["features", "Features", "feature"],
    ["projects", "Projects", "project"],
    ["proposals", "Proposals", "proposal"],
    ["customers", "Customers", "customer"],
    ["milestones", "Milestones", "milestone"],
    ["releases", "Releases", "release"],
    ["schedules", "Schedules", "schedule"],
    ["feature_teams", "Feature teams", "team"],
    ["activities", "Activities", "activity"],
    ["planned_hires", "Planned hires", "hire"],
  ] as const)("names %s as %s, its links opening a %s", (table, name, kind) => {
    // eslint-disable-next-line security/detect-object-injection
    expect(linkedTablePolicies[table]).toMatchObject({ name, kind });
  });

  it("names the least sight of every table", () => {
    expect(sightOf.map(([table]) => table).sort()).toEqual(
      [...linkedTableSchema.options].sort(),
    );
  });

  it.each(sightOf)(
    "shows links to %s with %j and without any one of them",
    (table, permissions) => {
      expect(seesLinkedTable(holding(permissions), table)).toBe(true);
      for (const missing of permissions) {
        expect(
          seesLinkedTable(
            holding(permissions.filter((held) => held !== missing)),
            table,
          ),
        ).toBe(false);
      }
    },
  );

  it("shows links to planned hires by the hiring plan's class", () => {
    const hiringPlan = holding(["people:view", "hiring-plan:view"]);
    expect(seesLinkedTable(hiringPlan, "planned_hires")).toBe(false);
    expect(
      seesLinkedTable(
        {
          ...hiringPlan,
          dataClasses: { ...defaultClasses, hiringPlan: "general" },
        },
        "planned_hires",
      ),
    ).toBe(true);
  });
});

describe("seesColumnOf", () => {
  // Whether a role sees a General column on a table linking to another.
  const seesColumn = (
    permissions: readonly Permission[],
    table: ColumnTable,
    linkedTable: LinkedTable | null,
  ) =>
    seesColumnOf(holding(permissions), {
      table,
      dataClass: "general",
      linkedTable,
    });

  // Each table whose columns may link to records, with each table it may link to and the least a
  // role holds to see that one.
  const pairs = columnTableSchema.options
    // eslint-disable-next-line security/detect-object-injection
    .filter((table) => firstLinkedTables[table] !== undefined)
    .flatMap((table) =>
      sightOf.map(([linked, sight]) => [table, linked, sight] as const),
    );

  it.each(pairs)(
    "shows a column on %s linking to %s to a role seeing both",
    (table, linked, sight) => {
      const seeing = [
        // The table is always one of the fixed tables.
        // eslint-disable-next-line security/detect-object-injection
        ...columnTablePolicies[table].readWith,
        ...sight,
      ];
      expect(seesColumn(seeing, table, linked)).toBe(true);
    },
  );

  it.each([
    ["people", "people", ["people:view"], true],
    ["people", "features", ["people:view"], false],
    ["features", "features", ["features:view"], true],
    ["features", "people", ["features:view"], false],
    ["activities", "features", ["features:view"], true],
    ["activities", "people", ["features:view"], false],
    ["people", "features", ["features:view"], false],
    ["features", "people", ["people:view"], false],
    ["people", null, ["features:view"], false],
    ["features", null, ["features:view"], true],
    ["features", "feature_teams", ["features:view"], false],
    [
      "features",
      "feature_teams",
      ["features:view", "feature-teams:view"],
      true,
    ],
  ] as const)(
    "shows a column on %s linking to %s, with %j, %s",
    (table, linked, permissions, expected) => {
      expect(seesColumn(permissions, table, linked)).toBe(expected);
    },
  );

  it.each(roleSchema.options)(
    "shows a %s every column on each table it sees, linking to a table it sees",
    (role) => {
      // The role is always one of the starting roles.
      // eslint-disable-next-line security/detect-object-injection
      const permissions = withImplied(startingRoles[role].permissions);
      for (const [table, linked] of pairs) {
        expect(seesColumn(permissions, table, linked)).toBe(
          seesColumn(permissions, table, null) &&
            seesLinkedTable(holding(permissions), linked),
        );
      }
    },
  );

  it.each([
    ["personal", ["people:view"], false],
    ["personal", ["people:view", "personal:view"], true],
    ["confidential", ["people:view", "personal:view"], false],
  ] as const)(
    "shows a %s column on People, with %j, %s",
    (dataClass, permissions, expected) => {
      expect(
        seesColumnOf(holding(permissions), {
          table: "people",
          dataClass,
          linkedTable: null,
        }),
      ).toBe(expected);
    },
  );

  it.each(linkedTableSchema.options)(
    "hides links to %s from a role with no permissions",
    (linked) => {
      expect(seesLinkedTable(holding([]), linked)).toBe(false);
    },
  );

  it("shows a column linking to no table, by its links, to anyone", () => {
    expect(seesLinkedTable(holding([]), null)).toBe(true);
  });
});

describe("firstLinkedTables", () => {
  it("starts Record columns on their own table's records, or on Features on Activities, and link to none on the plan's other tables", () => {
    expect(firstLinkedTables).toEqual({
      people: "people",
      features: "features",
      activities: "features",
    });
  });
});

describe("canBeRequiredOn", () => {
  it.each([
    ["features", "note", true],
    ["features", "flag", false],
    ["releases", "note", false],
    ["schedules", "note", false],
    ["releases", "text", true],
  ] as const)("on %s, for a %s column, is %s", (table, type, expected) => {
    expect(canBeRequiredOn(table, type)).toBe(expected);
  });
});

describe("canChangeOverTimeOn", () => {
  it.each([
    "choice",
    "link",
    "number",
    "flag",
    "text",
    "date",
    "duration",
    "effort",
    "record",
  ] as const)("lets a People %s column change over time", (type) => {
    expect(canChangeOverTimeOn("people", type)).toBe(true);
  });

  it.each([
    "note",
    "files",
    "calculated_date",
    "calculated_duration",
    "lookup",
  ] as const)("keeps a People %s column to one value", (type) => {
    expect(canChangeOverTimeOn("people", type)).toBe(false);
  });

  it.each(columnTableSchema.options.filter((table) => table !== "people"))(
    "keeps every column on %s to one value",
    (table) => {
      expect(canChangeOverTimeOn(table, "text")).toBe(false);
    },
  );
});

describe("mayUploadTo", () => {
  const uploader = (permissions: Permission[]) => ({
    id: "u1",
    permissions,
  });

  it.each(columnTableSchema.options)(
    "takes, on %s, sight of the column and its table's edit permission",
    (table) => {
      // The table is one of the fixed tables.
      // eslint-disable-next-line security/detect-object-injection
      const { readWith, editWith } = columnTablePolicies[table];
      const column = { table, dataClass: "general" as const };
      expect(mayUploadTo(uploader([...readWith, ...editWith]), column)).toBe(
        true,
      );
      expect(mayUploadTo(uploader([...readWith]), column)).toBe(false);
      expect(mayUploadTo(uploader([...editWith]), column)).toBe(false);
    },
  );

  it.each(["personal", "confidential"] as const)(
    "takes, for a %s column, editing its class as well as seeing it",
    (dataClass) => {
      const column = { table: "people" as const, dataClass };
      const holder = (permissions: Permission[]) =>
        uploader(withImplied(["people:edit", ...permissions]));
      expect(
        mayUploadTo(holder([`${dataClass}:view`, `${dataClass}:edit`]), column),
      ).toBe(true);
      expect(mayUploadTo(holder([`${dataClass}:view`]), column)).toBe(false);
    },
  );

  it("takes, on a private page, its maker in a role that may make pages, seeing the column's class", () => {
    const maker = startingRoles["workforce-administrator"].permissions;
    const page = { pageMaker: "u1", dataClass: "general" as const };
    expect(mayUploadTo(uploader([...maker]), page)).toBe(true);
    expect(mayUploadTo({ id: "u2", permissions: [...maker] }, page)).toBe(
      false,
    );
    expect(mayUploadTo(uploader(["people:view"]), page)).toBe(false);
    expect(
      mayUploadTo(
        uploader(
          maker.filter((permission) => permission !== "confidential:view"),
        ),
        { ...page, dataClass: "confidential" },
      ),
    ).toBe(false);
  });
});

describe("addedColumnsRefusal", () => {
  it("caps each table's added columns at 100, naming the table in its refusal", () => {
    expect(mostAddedColumns).toBe(100);
    expect(tooManyAddedColumns("features")).toBe(
      "The Features table holds at most 100 added columns.",
    );
  });

  it.each([
    ["allows one more on a table a column short", 99, 1, undefined],
    ["refuses one more on a full table", 100, 1, tooManyAddedColumns("people")],
    ["allows none more on a full table", 100, 0, undefined],
    ["refuses a table already past it", 101, 0, tooManyAddedColumns("people")],
  ])("%s", (_, held, adding, refusal) => {
    expect(addedColumnsRefusal("people", held, adding)).toBe(refusal);
  });

  it("adds one column unless told otherwise", () => {
    expect(addedColumnsRefusal("people", 99)).toBeUndefined();
    expect(addedColumnsRefusal("people", 100)).toBe(
      tooManyAddedColumns("people"),
    );
  });
});
