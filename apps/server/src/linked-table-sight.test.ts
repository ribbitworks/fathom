// SPDX-License-Identifier: Apache-2.0

// Tests that a Record column linking to the other table, People or Features, and its values, reach
// only roles that see both tables, on every path its values are read or changed by.

import { fields } from "@fathom/db";
import {
  type ChangeHistory,
  type Field,
  named,
  type Permission,
  type Person,
  type ProjectPlan,
  type Role,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  errorOf,
  ok,
  rejectedInPlace,
  testPosition,
  unique,
} from "./test-app.ts";
import {
  addedFeature,
  addedPerson,
  bothEditor,
  closeLinkedTableTests,
  cookieOf,
  featureApprover,
  featuresOnly,
  lead,
  linkedColumn,
  onFeatures,
  onPeople,
  peopleOnly,
  personAs,
  plan,
  relinked,
  send,
  setUp,
  startLinkedTableTests,
  test,
} from "./test-linked-table-sight.ts";

beforeAll(startLinkedTableTests);
afterAll(closeLinkedTableTests);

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
    expect(errorOf(response)).toBe("This role can't see Features.");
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
    expect(await subjects()).toEqual([`the column ${named(name)}`]);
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
    // Rejected where it stands, as a draft no account made is, so others see it and its reason.
    await rejectedInPlace(
      test,
      { type: "feature", id: feature.id },
      "Fictional reason naming the lead",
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
      "A draft here holds details this role can't see, so an Approver who sees them must decide it.",
    );
  });

  it("mark a feature's draft holding some as for another approver beneath a reader's own change or removal too", async () => {
    const feature = await addedFeature();
    await relinked(feature, [lead(1)], unique("Fictional Feature"));
    const cookie = await cookieOf([
      ...featureApprover,
      "plan:view",
      "features:edit",
    ]);
    for (const [method, body] of [
      ["PUT", { name: unique("Fictional Mine") }],
      ["DELETE", undefined],
    ] as const) {
      await ok(
        await test.request(
          cookie,
          method,
          `/api/features/${feature.id}`,
          body,
          { publish: false },
        ),
      );
      const { features } = await ok<ProjectPlan>(
        await send(cookie, "GET", "/api/projects"),
      );
      expect(features.find(({ id }) => id === feature.id)?.draft).toMatchObject(
        { unpublished: true, holdsUnseen: true },
      );
    }
  });
});

describe("changing a column linking to the other table", () => {
  const noColumn = "There is no such column.";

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
        `${onFeatures().name} must be filled in.`,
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
