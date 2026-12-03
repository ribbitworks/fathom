// SPDX-License-Identifier: Apache-2.0

// Tests for the requests that change people and the People table's columns.

import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  canBeRequired,
  columnTableOf,
  editsColumnsOf,
  editsColumnsWith,
  fieldRequestSchema,
  firstLinkedTables,
  type LinkedTable,
  linkedTableSchema,
  seesColumnOf,
  seesColumnTable,
  seesLinkedTable,
  fieldTypeSchema,
  newListSchema,
  personChangeSchema,
  personRequestSchema,
  personSchema,
} from "./people.ts";
import {
  type Permission,
  permissionSchema,
  roleSchema,
  startingRoles,
  withImplied,
} from "./access.ts";
import { type ColumnTable, columnTableSchema } from "./column-tables.ts";
import { largestEffortHours } from "./effort.ts";
import { listLengths, mostChoicesAtOnce } from "./lists.ts";

const messages = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

describe("columnTableOf", () => {
  it("names the table a column is on, and People for one recorded before columns had tables", () => {
    expect(columnTableOf("features")).toBe("features");
    expect(columnTableOf("activities")).toBe("activities");
    expect(columnTableOf("people")).toBe("people");
    expect(columnTableOf(null)).toBe("people");
    expect(columnTableOf(undefined)).toBe("people");
  });

  it.each(["private", "planets"])(
    "refuses a column on %s rather than taking it for People",
    (tableName) => {
      expect(() => columnTableOf(tableName)).toThrow(
        "A column is on a table that takes no added columns",
      );
    },
  );
});

describe("seesColumnTable", () => {
  it.each([
    ["people", "people:view"],
    ["features", "features:view"],
    ["activities", "features:view"],
    ["proposals", "plan:view"],
    ["projects", "plan:view"],
    ["customers", "plan:view"],
    ["milestones", "plan:view"],
  ] as const)("shows %s with %s and no other permission", (table, shows) => {
    expect(
      permissionSchema.options.filter((permission) =>
        seesColumnTable([permission], table),
      ),
    ).toEqual([shows]);
  });
});

describe("editsColumnsWith", () => {
  const either = ["plan:edit", "configuration:edit"] as const;

  it.each([
    [["plan:edit", "people:view"], true],
    [["configuration:edit", "people:view"], true],
    [["plan:edit", "configuration:edit"], false],
    [["people:view"], false],
    [["features:edit", "people:view"], false],
  ] as const)(
    "where either of two permissions edits, with %j, is %s",
    (permissions, expected) => {
      expect(editsColumnsWith(permissions, either)).toBe(expected);
    },
  );
});

describe("editsColumnsOf", () => {
  it.each([
    ["people", ["people:edit", "people:view"], true],
    ["people", ["people:edit"], false],
    ["people", ["people:view"], false],
    ["people", ["configuration:edit", "people:view"], false],
    ["features", ["features:edit", "people:view"], true],
    ["features", ["features:edit"], false],
    ["features", ["configuration:edit", "people:view"], false],
    ["activities", ["features:edit", "people:view"], true],
    ["activities", ["features:edit"], false],
    ["activities", ["plan:edit", "people:view"], false],
    ["proposals", ["plan:edit", "people:view"], true],
    ["proposals", ["plan:edit"], false],
    ["proposals", ["features:edit", "people:view"], false],
    ["projects", ["plan:edit", "people:view"], true],
    ["customers", ["plan:edit", "people:view"], true],
    ["milestones", ["plan:edit", "people:view"], true],
  ] as const)("on %s, with %j, is %s", (table, permissions, expected) => {
    expect(editsColumnsOf(permissions, table)).toBe(expected);
  });
});

describe("seesColumnOf", () => {
  // Whether a role sees a General column on a table linking to another.
  const seesColumn = (
    permissions: readonly Permission[],
    table: ColumnTable,
    linkedTable: LinkedTable | null,
  ) => seesColumnOf(permissions, { table, dataClass: "general", linkedTable });

  // Each table whose columns may link to records, with each table it may link to.
  const pairs = columnTableSchema.options
    // eslint-disable-next-line security/detect-object-injection
    .filter((table) => firstLinkedTables[table] !== undefined)
    .flatMap((table) =>
      linkedTableSchema.options.map((linked) => [table, linked] as const),
    );

  it.each(pairs)(
    "shows a column on %s linking to %s to a role seeing both",
    (table, linked) => {
      expect(seesColumn(["people:view", "features:view"], table, linked)).toBe(
        true,
      );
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
  ] as const)(
    "shows a column on %s linking to %s, with %j, %s",
    (table, linked, permissions, expected) => {
      expect(seesColumn(permissions, table, linked)).toBe(expected);
    },
  );

  it.each(roleSchema.options)(
    "shows a %s every column on each table it sees",
    (role) => {
      // The role is always one of the starting roles.
      // eslint-disable-next-line security/detect-object-injection
      const permissions = withImplied(startingRoles[role].permissions);
      for (const [table, linked] of pairs) {
        expect(seesColumn(permissions, table, linked)).toBe(
          seesColumn(permissions, table, null),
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
        seesColumnOf(permissions, {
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
      expect(seesLinkedTable([], linked)).toBe(false);
    },
  );

  it("shows a column linking to no table, by its links, to anyone", () => {
    expect(seesLinkedTable([], null)).toBe(true);
  });
});

describe("fieldRequestSchema", () => {
  it("takes a choice column's tier from its list, so drops any visibility sent", () => {
    const listId = randomUUID();
    expect(
      fieldRequestSchema.parse({
        name: " Site ",
        listId,
        visibility: "personal",
      }),
    ).toEqual({
      name: "Site",
      type: "choice",
      listId,
      visibility: undefined,
      multiple: false,
      required: false,
    });
  });

  it("asks a Duration column for its unit, and refuses one on any other type", () => {
    expect(
      fieldRequestSchema.parse({
        name: "Notice given",
        type: "duration",
        visibility: "general",
        unit: "wd",
      }),
    ).toMatchObject({ type: "duration", unit: "wd" });
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Notice given",
          type: "duration",
          visibility: "general",
        }),
      ),
    ).toEqual(["Choose a unit"]);
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Headcount",
          type: "number",
          visibility: "general",
          unit: "wk",
        }),
      ),
    ).toEqual(["Only a Duration column has a unit"]);
  });

  it("asks a calculated column for a calculation that can change, and no other column for one", () => {
    const ask = (type: string, calculation?: object) =>
      messages(
        fieldRequestSchema.safeParse({
          name: "Kick-off",
          type,
          visibility: "general",
          calculation,
        }),
      );
    expect(ask("calculated_date")).toEqual(["Choose a start"]);
    expect(
      ask("calculated_date", {
        start: { day: "2027-05-31" },
        add: { length: { amount: 10, unit: "wd" } },
      }),
    ).toEqual(["Start or Add needs to be a column"]);
    expect(
      ask("calculated_duration", {
        start: { today: true },
        end: { day: "2027-12-31" },
      }),
    ).toEqual([]);
    expect(
      ask("date", { start: { today: true }, end: { day: "2027-12-31" } }),
    ).toEqual(["Only a calculated column has a start"]);
  });

  it("asks a choice column for a list, or a new one, not both", () => {
    expect(messages(fieldRequestSchema.safeParse({ name: "Site" }))).toEqual([
      "Choose a list",
    ]);
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Site",
          listId: randomUUID(),
          newList: { name: "Sites", choices: [{ label: "Harbourside" }] },
        }),
      ),
    ).toEqual(["Choose a list or a new one, not both"]);
  });

  it("takes a new list with its choices, each once, whatever its case", () => {
    expect(
      fieldRequestSchema.parse({
        name: "Tier",
        newList: {
          name: " Tiers ",
          choices: [
            { label: " Gold ", description: "Top" },
            { label: "Silver" },
          ],
        },
      }).newList,
    ).toEqual({
      name: "Tiers",
      choices: [
        { label: "Gold", description: "Top" },
        { label: "Silver", description: "" },
      ],
    });
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Tier",
          newList: {
            name: "Tiers",
            choices: [{ label: "Gold" }, { label: "gold" }],
          },
        }),
      ),
    ).toEqual(["A choice is in the list twice"]);
    expect(
      fieldRequestSchema.safeParse({
        name: "Tier",
        newList: { name: "Tiers", choices: [] },
      }).success,
    ).toBe(false);
  });

  it("keeps a web link column's visibility", () => {
    expect(
      fieldRequestSchema.parse({
        name: "Profile",
        type: "link",
        visibility: "general",
      }).visibility,
    ).toBe("general");
  });

  it("refuses a web link column with a list", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Profile",
          type: "link",
          visibility: "general",
          listId: randomUUID(),
        }),
      ),
    ).toEqual(["A web link column has no list"]);
  });

  it("refuses a web link column without a visibility, with a new list, or with several links", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Profile",
          type: "link",
          newList: { name: "Sites", choices: [{ label: "Harbourside" }] },
          multiple: true,
        }),
      ),
    ).toEqual([
      "Choose a visibility",
      "A web link column has no list",
      "A web link column holds one link",
    ]);
  });

  it("refuses a number column without a visibility, with a list, or with several numbers", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Score",
          type: "number",
          listId: randomUUID(),
          multiple: true,
        }),
      ),
    ).toEqual([
      "Choose a visibility",
      "A number column has no list",
      "A number column holds one number",
    ]);
  });

  it("keeps a note column's visibility", () => {
    expect(
      fieldRequestSchema.parse({
        name: "Review notes",
        type: "note",
        visibility: "confidential",
      }).visibility,
    ).toBe("confidential");
  });

  it("refuses a note column without a visibility, with a list, or with several notes", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Review notes",
          type: "note",
          listId: randomUUID(),
          multiple: true,
        }),
      ),
    ).toEqual([
      "Choose a visibility",
      "A note column has no list",
      "A note column holds one note",
    ]);
  });
});

describe("checkbox columns", () => {
  it("keep a visibility of their own", () => {
    expect(
      fieldRequestSchema.parse({
        name: "First aider",
        type: "flag",
        visibility: "personal",
      }),
    ).toMatchObject({ type: "flag", visibility: "personal", required: false });
  });

  it("refuse no visibility, a list, several boxes, or being required", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "First aider",
          type: "flag",
          listId: randomUUID(),
          multiple: true,
          required: true,
        }),
      ),
    ).toEqual([
      "Choose a visibility",
      "A checkbox column has no list",
      "A checkbox column holds one box",
      "A checkbox column can't be required",
    ]);
  });

  it("are ticked by column, with null unticking one", () => {
    const column = randomUUID();
    expect(
      personChangeSchema.parse({ flags: { [column]: true } }).flags,
    ).toEqual({ [column]: true });
    expect(
      personChangeSchema.parse({ flags: { [column]: null } }).flags,
    ).toEqual({ [column]: null });
    expect(
      personChangeSchema.safeParse({ flags: { [column]: false } }).success,
    ).toBe(false);
  });

  it("are, with the calculated types, which are worked out, the types that can't be required", () => {
    expect(
      fieldTypeSchema.options.filter((type) => !canBeRequired(type)),
    ).toEqual(["flag", "calculated_date", "calculated_duration"]);
  });
});

describe("date columns", () => {
  it("keep a visibility of their own, and may be required", () => {
    expect(
      fieldRequestSchema.parse({
        name: "Last review",
        type: "date",
        visibility: "personal",
        required: true,
      }),
    ).toMatchObject({ type: "date", visibility: "personal", required: true });
  });

  it("refuse a list, several days, or no visibility", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Last review",
          type: "date",
          listId: randomUUID(),
          multiple: true,
        }),
      ),
    ).toEqual([
      "Choose a visibility",
      "A date column has no list",
      "A date column holds one date",
    ]);
  });

  it("are asked for by column as a day that exists, with null removing one", () => {
    const column = randomUUID();
    expect(
      personChangeSchema.parse({ days: { [column]: "2028-02-29" } }).days,
    ).toEqual({ [column]: "2028-02-29" });
    expect(personChangeSchema.parse({ days: { [column]: null } }).days).toEqual(
      { [column]: null },
    );
    for (const refused of ["2026-02-30", "2026-3-14", "14/03/2026", ""]) {
      expect(
        personChangeSchema.safeParse({ days: { [column]: refused } }).success,
      ).toBe(false);
    }
  });
});

describe("effort columns", () => {
  it("keep a visibility of their own, and may be required", () => {
    expect(
      fieldRequestSchema.parse({
        name: "Rework",
        type: "effort",
        visibility: "confidential",
        required: true,
      }),
    ).toMatchObject({
      type: "effort",
      visibility: "confidential",
      required: true,
    });
  });

  it("refuse a list, several amounts, or no visibility", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Rework",
          type: "effort",
          listId: randomUUID(),
          multiple: true,
        }),
      ),
    ).toEqual([
      "Choose a visibility",
      "An effort column has no list",
      "An effort column holds one amount",
    ]);
  });

  it("are asked for by column in hours, kept to hundredths, with null removing one", () => {
    const column = randomUUID();
    const efforts = (hours: unknown) =>
      personChangeSchema.safeParse({ efforts: { [column]: hours } });
    expect(efforts(12.346).data?.efforts).toEqual({ [column]: 12.35 });
    expect(efforts(null).data?.efforts).toEqual({ [column]: null });
    for (const refused of [-1, largestEffortHours + 1, "12"]) {
      expect(efforts(refused).success).toBe(false);
    }
  });
});

describe("link columns", () => {
  it("name their table and a visibility, and may take several records and be required", () => {
    expect(
      fieldRequestSchema.parse({
        name: "Mentor",
        type: "record",
        visibility: "personal",
        linkedTable: "people",
        multiple: true,
        required: true,
      }),
    ).toMatchObject({
      type: "record",
      linkedTable: "people",
      multiple: true,
      required: true,
    });
  });

  it("refuse no table, a table Fathom doesn't link to, a list, or no visibility", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Mentor",
          type: "record",
          listId: randomUUID(),
        }),
      ),
    ).toEqual([
      "Choose a visibility",
      "A link column has no list",
      "Choose a table",
    ]);
    expect(
      fieldRequestSchema.safeParse({
        name: "Mentor",
        type: "record",
        visibility: "general",
        linkedTable: "lists",
      }).success,
    ).toBe(false);
  });

  it("start on their own table's records, or on Features on Activities, and link to none on the plan's other tables", () => {
    expect(firstLinkedTables).toEqual({
      people: "people",
      features: "features",
      activities: "features",
    });
  });

  it("are the only columns naming a table", () => {
    expect(
      messages(
        fieldRequestSchema.safeParse({
          name: "Desk",
          type: "text",
          visibility: "general",
          linkedTable: "people",
        }),
      ),
    ).toEqual(["Only a link column links to a table"]);
  });

  it("are asked for by column as records named once each, with null removing them", () => {
    const column = randomUUID();
    const [one, two] = [randomUUID(), randomUUID()];
    expect(
      personChangeSchema.parse({ linked: { [column]: [one, two] } }).linked,
    ).toEqual({ [column]: [one, two] });
    expect(
      personChangeSchema.parse({ linked: { [column]: null } }).linked,
    ).toEqual({ [column]: null });
    for (const refused of [[one, one], ["Ada"]]) {
      expect(
        personChangeSchema.safeParse({ linked: { [column]: refused } }).success,
      ).toBe(false);
    }
  });
});

describe("text columns", () => {
  it("keep a visibility of their own, and may be required", () => {
    expect(
      fieldRequestSchema.parse({
        name: "Desk",
        type: "text",
        visibility: "general",
        required: true,
      }),
    ).toMatchObject({ type: "text", visibility: "general", required: true });
  });

  it("are asked for by column, with null removing one", () => {
    const column = randomUUID();
    expect(
      personChangeSchema.parse({ texts: { [column]: " North 4-12 " } }).texts,
    ).toEqual({ [column]: "North 4-12" });
    expect(
      personChangeSchema.parse({ texts: { [column]: null } }).texts,
    ).toEqual({ [column]: null });
  });
});

describe("notes", () => {
  it("are asked for by column, with null removing one", () => {
    const column = randomUUID();
    expect(
      personChangeSchema.parse({ notes: { [column]: "*Kind*" } }).notes,
    ).toEqual({ [column]: "*Kind*" });
    expect(
      personChangeSchema.parse({ notes: { [column]: null } }).notes,
    ).toEqual({ [column]: null });
    expect(
      personChangeSchema.safeParse({ notes: { column: "Kind" } }).success,
    ).toBe(false);
  });

  it("may be left out of a person, their draft, and a request to add them", () => {
    const person = personSchema.parse({
      id: "p1",
      keyNumber: 1,
      preferredName: "Fictional Person",
      employeeId: "E-1",
      values: {},
      draft: {
        action: "changed",
        changed: [],
        live: { values: {} },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
    });
    expect(person.notes).toBeUndefined();
    expect(person.draft?.live.notes).toBeUndefined();
    expect(
      personRequestSchema.parse({
        preferredName: "Fictional Person",
        employeeId: "E-1",
        positionId: randomUUID(),
      }).notes,
    ).toBeUndefined();
  });
});

describe("newListSchema", () => {
  const most = (length: number) => "x".repeat(length);

  it.each([
    ["an empty name", { name: " ", choices: [{ label: "Gold" }] }],
    [
      "a name too long",
      { name: most(listLengths.name + 1), choices: [{ label: "Gold" }] },
    ],
    ["no choices", { name: "Tiers", choices: [] }],
    ["a blank choice", { name: "Tiers", choices: [{ label: " " }] }],
    [
      "a description too long",
      {
        name: "Tiers",
        choices: [
          { label: "Gold", description: most(listLengths.description + 1) },
        ],
      },
    ],
    [
      "a choice too long",
      { name: "Tiers", choices: [{ label: most(listLengths.choice + 1) }] },
    ],
    [
      "too many choices",
      {
        name: "Tiers",
        choices: Array.from({ length: mostChoicesAtOnce + 1 }, (_, at) => ({
          label: `Choice ${String(at)}`,
        })),
      },
    ],
  ])("refuses %s", (_, list) => {
    expect(newListSchema.safeParse(list).success).toBe(false);
  });

  it("trims each choice's name and description, and gives a missing description none", () => {
    expect(
      newListSchema.parse({
        name: "Tiers",
        choices: [
          { label: " Gold ", description: " Top " },
          { label: "Silver" },
        ],
      }).choices,
    ).toEqual([
      { label: "Gold", description: "Top" },
      { label: "Silver", description: "" },
    ]);
  });

  it("takes the longest name and choice, and the most choices", () => {
    expect(
      newListSchema.safeParse({
        name: most(listLengths.name),
        choices: Array.from({ length: mostChoicesAtOnce }, (_, at) => ({
          label: `Choice ${String(at)}`,
        })),
      }).success,
    ).toBe(true);
  });
});

describe("personChangeSchema", () => {
  it("takes each choice in a column once", () => {
    const column = randomUUID();
    const choice = randomUUID();
    expect(
      personChangeSchema.safeParse({ values: { [column]: [choice] } }).success,
    ).toBe(true);
    expect(
      messages(
        personChangeSchema.safeParse({
          values: { [column]: [choice, choice] },
        }),
      ),
    ).toEqual(["Each choice once"]);
  });
});

describe("a team name in a change to a person", () => {
  it("is trimmed, and removed when empty", () => {
    expect(personChangeSchema.parse({ teamName: " Platform " })).toEqual({
      teamName: "Platform",
    });
    expect(personChangeSchema.parse({ teamName: "  " })).toEqual({
      teamName: null,
    });
  });

  it("is at most 60 characters", () => {
    expect(
      personChangeSchema.safeParse({ teamName: "x".repeat(61) }).success,
    ).toBe(false);
  });
});
