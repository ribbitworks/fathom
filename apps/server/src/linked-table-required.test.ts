// SPDX-License-Identifier: Apache-2.0

// Tests that a Record column linking to the other table is required, filled, viewed, exported and
// left behind only as roles that see both tables may, People's and Features' alike.

import { fields, listItems, lists } from "@fathom/db";
import {
  type ChangeHistory,
  type Permission,
  type Person,
  type Role,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";
import {
  errorOf,
  ok,
  publishKeeping,
  testPosition,
  unique,
} from "./test-app.ts";
import {
  addedPerson,
  approve,
  bothEditor,
  closeLinkedTableTests,
  cookieOf,
  featureApprover,
  featuresOnly,
  onFeatures,
  onPeople,
  peopleOnly,
  send,
  setUp,
  startLinkedTableTests,
  test,
} from "./test-linked-table-sight.ts";

beforeAll(startLinkedTableTests);
afterAll(closeLinkedTableTests);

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
        `${onPeople().name} must be filled in.`,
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

  it("is required of a person's draft by its author, never by a change given up on publishing", async () => {
    // Given an unpublished rename by an editor who sees the column, a rename since by one who
    // doesn't, approved, and the first editor's rename given up as they publish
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
    const rename = () =>
      send(editor.cookie, "PATCH", `/api/people/${id}`, {
        preferredName: unique("Fictional Person"),
      });
    await ok(await rename());
    await approve({ people: [id] });
    await ok(
      await publishKeeping(
        (body) => send(seeing, "POST", "/api/unpublished/publish", body),
        "theirs",
      ),
    );
    await ok(await rename());
    await required(true);
    try {
      // When the editor's next rename is approved, then it is, as its author doesn't see the column
      await approve({ people: [id] });
    } finally {
      await required(false);
    }
  });

  it("is required of a person's draft by its author, never by a change Submit leaves private", async () => {
    // Given an unpublished rename by an editor who sees the column, a rename since by one who
    // doesn't, published, and the first editor's rename left private as they publish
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
        preferredName: unique("Fictional Person"),
      }),
    );
    expect(
      await ok(await send(seeing, "POST", "/api/unpublished/publish", {})),
    ).toMatchObject({ waiting: 1 });
    onTestFinished(async () => {
      await ok(await send(seeing, "POST", "/api/unpublished/discard"));
    });
    await required(true);
    try {
      // When the draft is approved, then it is, as its author doesn't see the column
      await approve({ people: [id] });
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
      "A column this role can't see still links to this.",
    );
  });
});
