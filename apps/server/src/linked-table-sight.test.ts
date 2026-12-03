// SPDX-License-Identifier: Apache-2.0

// Tests that a Record column linking to the other table, People or Features, and its values, reach
// only roles that see both tables, on every path its values are read or changed by.

import { fields, listItems, lists } from "@fathom/db";
import {
  type ChangeHistory,
  type Field,
  type Permission,
  type Person,
  type ProjectPlan,
  type Role,
  startingRoles,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  errorOf,
  ok,
  sender,
  startTestApp,
  type TestApp,
  testPosition,
  unique,
} from "./test-app.ts";

let test: TestApp;
const send = sender(() => test);

// Roles that see one of People and Features but not the other.
const peopleOnly: Permission[] = ["people:view"];
const featuresOnly: Permission[] = ["plan:view", "features:view"];
// Sees Features and People, and adds columns to both.
const bothEditor: Permission[] = [
  ...startingRoles["workforce-administrator"].permissions,
  "features:edit",
];
// Approves features without seeing People.
const featureApprover: Permission[] = ["features:approve", "features:view"];

const setUp = {
  feature: "",
  person: "",
  linked: [] as string[],
  linkingFeature: "",
  onPeople: undefined as Field | undefined,
  onFeatures: undefined as Field | undefined,
  onActivities: undefined as Field | undefined,
};
const onPeople = () => setUp.onPeople as Field;
const onFeatures = () => setUp.onFeatures as Field;
// The people the plan's columns link to, made before the tests.
const lead = (index: number) => setUp.linked.at(index) as string;

const cookieOf = async (role: Role | Permission[]) =>
  (await test.signedIn(role)).cookie;

async function approve(body: object) {
  await ok(
    await send(
      await cookieOf("engineering-director"),
      "POST",
      "/api/drafts/approval",
      body,
    ),
  );
}

// A column linking to a table, published and approved unless asked otherwise.
async function linkedColumn(
  cookie: string,
  table: "people" | "features" | "activities",
  linkedTable: "people" | "features",
  {
    publish = true,
    approved = publish,
  }: { publish?: boolean; approved?: boolean } = {},
): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await send(
      cookie,
      "POST",
      `/api/${table}/columns`,
      {
        name: unique("Fictional Link"),
        type: "record",
        visibility: "general",
        linkedTable,
      },
      { publish },
    ),
    201,
  );
  if (approved) await test.approveLists();
  return field;
}

async function addedFeature(record: object = {}) {
  const name = unique("Fictional Feature");
  const { plan } = await ok<{ plan: ProjectPlan }>(
    await send(await cookieOf("product-manager"), "POST", "/api/features", {
      records: [{ name, ...record }],
    }),
    201,
  );
  const id = String(plan.features.find((one) => one.name === name)?.id);
  await approve({ records: [{ type: "feature", id }] });
  return { id, name };
}

async function addedPerson(cookie: string, linked: object = {}) {
  const { ids } = await ok<{ ids: string[] }>(
    await send(cookie, "POST", "/api/people", {
      people: [
        {
          preferredName: unique("Fictional Person"),
          employeeId: unique("F"),
          positionId: testPosition,
          linked,
        },
      ],
    }),
    201,
  );
  const id = String(ids[0]);
  await approve({ people: [id] });
  return id;
}

const plan = async (role: Role | Permission[]) =>
  ok<ProjectPlan>(await send(await cookieOf(role), "GET", "/api/projects"));

async function personAs(role: Role | Permission[], id: string) {
  const { people } = await ok<{ people: Person[] }>(
    await send(await cookieOf(role), "GET", "/api/people"),
  );
  return people.find((person) => person.id === id);
}

// Changes a feature's link, as a draft, keeping its name unless another is given.
const relinked = async (
  feature: { id: string; name: string },
  ids: readonly string[],
  name = feature.name,
) =>
  ok(
    await send(
      await cookieOf("product-manager"),
      "PUT",
      `/api/features/${feature.id}`,
      { name, linked: { [onFeatures().id]: ids } },
    ),
  );

beforeAll(async () => {
  test = await startTestApp();
  const cookie = await cookieOf(bothEditor);
  for (const name of ["Fictional Lead Ada", "Fictional Lead Bo"]) {
    setUp.linked.push(
      await approvedPerson(test, cookie, (id) => approve({ people: [id] }), {
        preferredName: unique(name),
      }),
    );
  }
  setUp.feature = (await addedFeature()).id;
  setUp.onPeople = await linkedColumn(cookie, "people", "features");
  setUp.person = await addedPerson(cookie, {
    [onPeople().id]: [setUp.feature],
  });
  setUp.onFeatures = await linkedColumn(cookie, "features", "people");
  setUp.onActivities = await linkedColumn(cookie, "activities", "people");
  setUp.linkingFeature = (
    await addedFeature({ linked: { [onFeatures().id]: [lead(0)] } })
  ).id;
});

afterAll(async () => {
  await test.close();
});

describe("adding a column linking to the other table", () => {
  it("is refused to an editor who can't see that table", async () => {
    const response = await send(
      await cookieOf(["people:edit"]),
      "POST",
      "/api/people/columns",
      {
        name: unique("Fictional Main Feature"),
        type: "record",
        visibility: "general",
        linkedTable: "features",
      },
    );
    expect(errorOf(response)).toBe("This role can't see Features");
  });
});

describe("reading a column linking to the other table", () => {
  it("shows it on People, with its values, only to a role that sees Features too", async () => {
    const read = async (role: Role | Permission[]) => {
      const { fields: shown } = await ok<{ fields: Field[] }>(
        await send(await cookieOf(role), "GET", "/api/people"),
      );
      return {
        column: shown.some(({ id }) => id === onPeople().id),
        values: (await personAs(role, setUp.person))?.linked?.[onPeople().id],
      };
    };
    expect(await read("team-member")).toEqual({
      column: true,
      values: [setUp.feature],
    });
    expect(await read(peopleOnly)).toEqual({
      column: false,
      values: undefined,
    });
  });

  it("shows it on Features and Activities, with its values, only to a role that sees People too", async () => {
    const read = async (role: Role | Permission[]) => {
      const { featureColumns, activityColumns, features } = await plan(role);
      return {
        columns: [
          featureColumns.fields.some(({ id }) => id === onFeatures().id),
          activityColumns.fields.some(
            ({ id }) => id === setUp.onActivities?.id,
          ),
        ],
        values: features.find(({ id }) => id === setUp.linkingFeature)?.linked,
      };
    };
    expect(await read("team-member")).toEqual({
      columns: [true, true],
      values: { [onFeatures().id]: [lead(0)] },
    });
    expect(await read(featuresOnly)).toEqual({
      columns: [false, false],
      values: {},
    });
  });

  it("shows a planned hire's values in it only to a role that sees the table", async () => {
    const cookie = await cookieOf(bothEditor);
    const { ids } = await ok<{ ids: string[] }>(
      await send(cookie, "POST", "/api/planned-hires", {
        hires: [
          {
            positionId: testPosition,
            targetDate: "2099-03-15",
            linked: { [onPeople().id]: [setUp.feature] },
          },
        ],
      }),
      201,
    );
    const valueAs = async (role: Permission[]) => {
      const { hires } = await ok<{ hires: Person[] }>(
        await send(await cookieOf(role), "GET", "/api/planned-hires"),
      );
      return hires.find(({ id }) => id === ids[0])?.linked?.[onPeople().id];
    };
    const hiringPlan: Permission[] = [
      "people:view",
      "hiring-plan:view",
      "personal:view",
      "confidential:view",
    ];
    expect(await valueAs([...hiringPlan, "features:view"])).toEqual([
      setUp.feature,
    ]);
    expect(await valueAs(hiringPlan)).toBeUndefined();
  });

  it("hides from the change history the column's own changes and its values' to a role that doesn't see the table", async () => {
    const shown = async (role: Permission[]) => {
      const history = await ok<ChangeHistory>(
        await send(await cookieOf(role), "GET", "/api/changes"),
      );
      const records = history.entries.flatMap((entry) => entry.records);
      return {
        column: records.some(({ name }) => name === onPeople().name),
        values: records.some((record) =>
          record.fields.some(({ column }) => column === onPeople().name),
        ),
      };
    };
    // Only a change, not an addition, names the values it changes.
    const cookie = await cookieOf(bothEditor);
    const id = await addedPerson(cookie);
    await ok(
      await send(cookie, "PATCH", `/api/people/${id}`, {
        linked: { [onPeople().id]: [setUp.feature] },
      }),
    );
    const configuration: Permission[] = ["people:view", "configuration:view"];
    expect(await shown([...configuration, "features:view"])).toEqual({
      column: true,
      values: true,
    });
    expect(await shown(configuration)).toEqual({
      column: false,
      values: false,
    });
  });

  it("finds no column by its key for a role that doesn't see the table", async () => {
    const found = async (role: Role | Permission[]) =>
      (
        await send(
          await cookieOf(role),
          "GET",
          `/api/go/column/${String(onPeople().keyNumber)}`,
        )
      ).json<{ result: string }>().result;
    expect(await found("team-member")).toBe("found");
    expect(await found(peopleOnly)).not.toBe("found");
  });

  it("names its column among unpublished changes only to a role that sees the table", async () => {
    const maker = await test.signedIn(bothEditor);
    const { name } = await linkedColumn(maker.cookie, "people", "features", {
      publish: false,
    });
    const subjects = async () =>
      (
        await ok<{ changes: { subject: string }[] }>(
          await send(maker.cookie, "GET", "/api/unpublished"),
        )
      ).changes.map(({ subject }) => subject);
    expect(await subjects()).toEqual([`the column ${name}`]);
    await test.holdOnly(maker.id, ["people:edit", "configuration:view"]);
    expect(await subjects()).toEqual(["a column"]);
  });
});

describe("drafts holding values in a column linking to the other table", () => {
  it("show no draft changing only those values to a role that doesn't see the table", async () => {
    const cookie = await cookieOf(bothEditor);
    const id = await addedPerson(cookie);
    await ok(
      await send(cookie, "PATCH", `/api/people/${id}`, {
        linked: { [onPeople().id]: [setUp.feature] },
      }),
    );
    expect((await personAs("team-member", id))?.draft?.changed).toEqual([
      onPeople().id,
    ]);
    expect((await personAs(peopleOnly, id))?.draft).toBeUndefined();
    const feature = await addedFeature();
    await relinked(feature, [lead(1)]);
    const draftAs = async (role: Role | Permission[]) =>
      (await plan(role)).features.find(({ id: shown }) => shown === feature.id)
        ?.draft;
    expect((await draftAs("team-member"))?.changed).toEqual([onFeatures().id]);
    expect(await draftAs(featuresOnly)).toBeUndefined();
  });

  it("show no one holding a record whose unpublished changes are only to those values to a role that doesn't see the table", async () => {
    const feature = await addedFeature();
    await send(
      await cookieOf("product-manager"),
      "PUT",
      `/api/features/${feature.id}`,
      { name: feature.name, linked: { [onFeatures().id]: [lead(1)] } },
      { publish: false },
    );
    const heldAs = async (role: Role | Permission[]) =>
      (await plan(role)).features.find(({ id }) => id === feature.id)?.heldBy;
    expect(await heldAs("team-member")).toBeDefined();
    expect(await heldAs(featuresOnly)).toBeUndefined();
  });

  it("answer a person's draft changing only those values as no draft to an approver who doesn't see them", async () => {
    const cookie = await cookieOf(bothEditor);
    const id = await addedPerson(cookie);
    await ok(
      await send(cookie, "PATCH", `/api/people/${id}`, {
        linked: { [onPeople().id]: [setUp.feature] },
      }),
    );
    const response = await send(
      await cookieOf(["people:view", "people:approve"]),
      "POST",
      "/api/drafts/approval",
      { people: [id] },
    );
    expect(response.statusCode).toBe(404);
  });

  it("answer a feature's draft changing only those values as no draft to an approver who doesn't see them", async () => {
    const feature = await addedFeature();
    await relinked(feature, [lead(1)]);
    const response = await send(
      await cookieOf(featureApprover),
      "POST",
      "/api/drafts/rejection",
      { records: [{ type: "feature", id: feature.id }], reason: "Fictional" },
    );
    expect(response.statusCode).toBe(404);
  });

  it("mark a feature's draft holding some as for another approver, without its reason, and refuse deciding it", async () => {
    const feature = await addedFeature();
    await relinked(feature, [lead(1)], unique("Fictional Feature"));
    await ok(
      await send(
        await cookieOf("engineering-director"),
        "POST",
        "/api/drafts/rejection",
        {
          records: [{ type: "feature", id: feature.id }],
          reason: "Fictional reason naming the lead",
        },
      ),
    );
    const draftAs = async (role: Role | Permission[]) =>
      (await plan(role)).features.find(({ id }) => id === feature.id)?.draft;
    expect(await draftAs("team-member")).toMatchObject({
      reason: "Fictional reason naming the lead",
    });
    const partly = await draftAs(featureApprover);
    expect(partly).toMatchObject({ changed: ["name"], holdsUnseen: true });
    expect(partly?.reason).toBeUndefined();
    expect(await draftAs(featuresOnly)).not.toHaveProperty("holdsUnseen");
    const decided = await send(
      await cookieOf(featureApprover),
      "POST",
      "/api/drafts/approval",
      { records: [{ type: "feature", id: feature.id }] },
    );
    expect(errorOf(decided)).toBe(
      "One of these drafts holds details this role can't see, so an Approver who sees them must decide it",
    );
  });
});

describe("changing a column linking to the other table", () => {
  const noColumn = "There is no such column";

  it("answers each change to it as to no column for an editor who doesn't see the table", async () => {
    const field = onPeople();
    const cookie = await cookieOf(["people:edit", "data:classify"]);
    const path = `/api/people/columns/${field.id}`;
    const edited = await send(cookie, "PUT", path, {
      name: field.name,
      type: "record",
      visibility: "general",
      linkedTable: "features",
    });
    expect(errorOf(edited)).toBe(noColumn);
    expect(errorOf(await send(cookie, "DELETE", path))).toBe(noColumn);
    const moved = await send(cookie, "PUT", `/api/columns/${field.id}/class`, {
      dataClass: "personal",
    });
    expect(errorOf(moved)).toBe(noColumn);
  });

  it("answers a column's draft as no draft to those who don't see the table", async () => {
    const drafted = await linkedColumn(
      await cookieOf(bothEditor),
      "people",
      "features",
      { approved: false },
    );
    const cookie = await cookieOf([
      "people:edit",
      "people:approve",
      "configuration:view",
    ]);
    const path = `/api/people/columns/${drafted.id}/draft`;
    expect((await send(cookie, "DELETE", path)).statusCode).toBe(404);
    expect((await send(cookie, "DELETE", `${path}/rejection`)).statusCode).toBe(
      404,
    );
    const decided = await send(cookie, "POST", "/api/drafts/approval", {
      columns: [drafted.id],
    });
    expect(decided.statusCode).toBe(404);
  });

  it("takes no values from an editor who doesn't see the table", async () => {
    const response = await send(
      await cookieOf(["features:edit"]),
      "POST",
      "/api/features",
      {
        records: [
          {
            name: unique("Fictional Feature"),
            linked: { [onFeatures().id]: [lead(0)] },
          },
        ],
      },
    );
    expect(errorOf(response)).toBe(noColumn);
  });

  it("is required only of an editor who sees it, and never named to another", async () => {
    await test.connection
      .update(fields)
      .set({ required: true })
      .where(eq(fields.id, onFeatures().id));
    try {
      const adding = async (role: Role | Permission[]) =>
        send(await cookieOf(role), "POST", "/api/features", {
          records: [{ name: unique("Fictional Feature") }],
        });
      expect(errorOf(await adding("product-manager"))).toBe(
        `${onFeatures().name} must be filled in`,
      );
      expect((await adding(["features:edit"])).statusCode).toBe(201);
    } finally {
      await test.connection
        .update(fields)
        .set({ required: false })
        .where(eq(fields.id, onFeatures().id));
    }
  });
});

describe("required columns and fills with a column linking to the other table", () => {
  const required = async (on: boolean) =>
    test.connection
      .update(fields)
      .set({ required: on })
      .where(eq(fields.id, onPeople().id));

  it("is required of a person's draft only when its author sees it, through approval and undo", async () => {
    await required(true);
    try {
      const adding = async (role: Permission[]) =>
        send(await cookieOf(role), "POST", "/api/people", {
          people: [
            {
              preferredName: unique("Fictional Person"),
              employeeId: unique("F"),
              positionId: testPosition,
            },
          ],
        });
      expect(errorOf(await adding(bothEditor))).toBe(
        `${onPeople().name} must be filled in`,
      );
      const editor = await test.signedIn(["people:edit"]);
      const id = await addedPerson(editor.cookie);
      const { changeSetId } = await ok<{ changeSetId: string }>(
        await send(editor.cookie, "PATCH", `/api/people/${id}`, {
          preferredName: unique("Fictional Person"),
        }),
      );
      await ok(await send(editor.cookie, "POST", `/api/undo/${changeSetId}`));
    } finally {
      await required(false);
    }
  });

  it("is required of a person's draft by its published author, not someone changing it unpublished", async () => {
    // Given a published change to a person by an editor who doesn't see the column, and an
    // unpublished change to them by one who does
    const editor = await test.signedIn(["people:edit"]);
    const id = await addedPerson(editor.cookie);
    await required(true);
    try {
      await ok(
        await send(editor.cookie, "PATCH", `/api/people/${id}`, {
          preferredName: unique("Fictional Person"),
        }),
      );
      const other = await cookieOf(bothEditor);
      await ok(
        await send(
          other,
          "PATCH",
          `/api/people/${id}`,
          { linked: { [onPeople().id]: [setUp.feature] } },
          { publish: false },
        ),
      );

      // When the published draft is approved, then it is, as its author doesn't see the column
      await approve({ people: [id] });
      await ok(await send(other, "POST", "/api/unpublished/discard"));
    } finally {
      await required(false);
    }
  });

  it("is required of a person's draft by whoever published a change to it last", async () => {
    // Given a person's draft changed unpublished by an editor who sees the column, then published
    // by one who doesn't, before the first publishes theirs
    const editor = await test.signedIn(["people:edit"]);
    const id = await addedPerson(editor.cookie);
    const seeing = await cookieOf(bothEditor);
    await ok(
      await send(
        seeing,
        "PATCH",
        `/api/people/${id}`,
        { preferredName: unique("Fictional Person") },
        { publish: false },
      ),
    );
    await ok(
      await send(editor.cookie, "PATCH", `/api/people/${id}`, {
        employeeId: unique("F"),
      }),
    );
    await ok(await send(seeing, "POST", "/api/unpublished/publish"));
    await required(true);
    try {
      // When the draft is approved
      const response = await send(
        await cookieOf("engineering-director"),
        "POST",
        "/api/drafts/approval",
        { people: [id] },
      );

      // Then it is refused, as its last published author sees the column, which it leaves empty
      expect(response.statusCode).toBe(409);
    } finally {
      await required(false);
    }
  });

  it("fills a planned hire linking to a feature by a filler who doesn't see Features, keeping the link", async () => {
    const [state] = await test.connection
      .select({ id: listItems.id })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(
        and(
          eq(lists.builtIn, "hiring-states"),
          eq(listItems.label, "Approved to hire"),
        ),
      );
    const { ids } = await ok<{ ids: string[] }>(
      await send(await cookieOf(bothEditor), "POST", "/api/planned-hires", {
        hires: [
          {
            positionId: testPosition,
            targetDate: "2099-03-15",
            stateId: state?.id,
            linked: { [onPeople().id]: [setUp.feature] },
          },
        ],
      }),
      201,
    );
    const hireId = String(ids[0]);
    await approve({ plannedHires: [hireId] });
    const employeeId = unique("FS");
    await ok(
      await send(
        await cookieOf(
          bothEditor.filter((permission) => permission !== "features:view"),
        ),
        "POST",
        `/api/planned-hires/${hireId}/fill`,
        {
          by: "new person",
          preferredName: unique("Fictional Starter"),
          employeeId,
          startDate: "2099-04-01",
        },
      ),
    );
    const { people: shown } = await ok<{ people: Person[] }>(
      await send(await cookieOf(bothEditor), "GET", "/api/people"),
    );
    expect(
      shown.find((one) => one.employeeId === employeeId)?.linked?.[
        onPeople().id
      ],
    ).toEqual([setUp.feature]);
  });
});

describe("views and exports using a column linking to the other table", () => {
  const viewIds = async (role: Role | Permission[], table: string) =>
    (
      await ok<{ id: string }[]>(
        await send(await cookieOf(role), "GET", `/api/views/${table}`),
      )
    ).map(({ id }) => id);

  async function saved(
    role: Role | Permission[],
    table: string,
    key: string,
    name: string,
  ) {
    return (
      await ok<{ view: { id: string } }>(
        await send(await cookieOf(role), "POST", `/api/views/${table}`, {
          name,
          scope: "shared",
          definition: { sort: [key] },
        }),
        201,
      )
    ).view.id;
  }

  it("keeps a view sorting by it, and its history, from a role that doesn't see the table", async () => {
    const name = unique("Fictional View");
    const onPeopleView = await saved(
      bothEditor,
      "people",
      onPeople().id,
      unique("Fictional View"),
    );
    const onFeaturesView = await saved(
      "product-manager",
      "features",
      onFeatures().id,
      name,
    );
    expect(await viewIds("team-member", "people")).toContain(onPeopleView);
    expect(await viewIds("team-member", "features")).toContain(onFeaturesView);
    expect(await viewIds(peopleOnly, "people")).not.toContain(onPeopleView);
    expect(await viewIds(featuresOnly, "features")).not.toContain(
      onFeaturesView,
    );
    const historyNames = async (role: Role | Permission[]) =>
      (
        await ok<ChangeHistory>(
          await send(await cookieOf(role), "GET", "/api/changes"),
        )
      ).entries.flatMap((entry) => entry.records.map((record) => record.name));
    expect(await historyNames("team-member")).toContain(name);
    expect(await historyNames(featuresOnly)).not.toContain(name);
  });

  it("can't be exported by a role that doesn't see the table", async () => {
    const exported = async (role: Role | Permission[]) =>
      (
        await send(await cookieOf(role), "POST", "/api/exports", {
          table: "people",
          columns: ["preferredName", onPeople().id],
        })
      ).statusCode;
    expect(await exported("team-member")).toBe(200);
    expect(await exported(peopleOnly)).toBe(409);
  });
});

describe("removing a record a column linking to the other table links to", () => {
  it("names the column only to an approver who sees it", async () => {
    await ok(
      await send(
        await cookieOf("product-manager"),
        "DELETE",
        `/api/features/${setUp.feature}`,
      ),
    );
    const refused = await send(
      await cookieOf(featureApprover),
      "POST",
      "/api/drafts/approval",
      { records: [{ type: "feature", id: setUp.feature }] },
    );
    expect(errorOf(refused)).toBe(
      "A column this role can't see still links to this",
    );
  });
});
