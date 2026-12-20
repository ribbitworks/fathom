// SPDX-License-Identifier: Apache-2.0

// Tests for Files columns, against a migrated PostgreSQL server: a file a save names going through
// a draft to live on every table and at once on a private page, which files a save may name, and
// Undo putting files back unless their bytes are gone.

import { fieldValues, files } from "@fathom/db";
import {
  type ChangeHistory,
  type FileRef,
  type Person,
  type PrivatePage,
  type ProjectPlan,
  type ReleaseStreams,
  startingRoles,
} from "@fathom/shared";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanUpFiles } from "./data/file-clean-up.ts";
import { giveUpFile } from "./data/files.ts";
import {
  builtInChoice,
  errorOf,
  ok,
  startTestApp,
  type TestApp,
  testPosition,
  unique,
} from "./test-app.ts";
import { addedColumnTests } from "./test-added-columns.ts";
import { filesKind, storedFile } from "./test-files.ts";
import { firstHalf, quarters } from "./test-releases.ts";
import {
  numberColumn,
  pageUrl,
  privatePageHelpers,
  type SavedPage,
} from "./test-private-pages.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const {
  send,
  editor,
  valued,
  column,
  addedId,
  addedHireId,
  approve,
  readPerson,
  readHire,
  valuesOf,
  historyFields,
} = addedColumnTests(() => test, filesKind);

const { sent, makePage, undone, read } = privatePageHelpers(() => test);

const uploaded = (
  by: string,
  fieldId: string,
  state?: "complete" | "unfinished" | "given up",
) => storedFile(test.connection, by, fieldId, state);

const heldFiles = async (fieldId: string) =>
  (
    await test.connection
      .select({ fileId: fieldValues.fileId })
      .from(fieldValues)
      .where(eq(fieldValues.fieldId, fieldId))
  ).map(({ fileId }) => fileId);

const editsPlan = () =>
  test.signedIn([
    ...startingRoles["workforce-administrator"].permissions,
    "features:edit",
    "plan:edit",
  ]);

const approvePlan = async (records: object[]) => {
  const { cookie } = await test.signedIn("project-manager");
  await ok(await send(cookie, "POST", "/api/drafts/approval", { records }));
};

// A person live with the files given, each uploaded by the editor to a new column.
async function livePerson(count = 1) {
  const user = await editor();
  const field = await column(user.cookie);
  const held: FileRef[] = [];
  for (let at = 0; at < count; at += 1) {
    held.unshift(await uploaded(user.id, field.id));
  }
  const id = await addedId(user.cookie, {
    [field.id]: held.map((file) => file.id),
  });
  await approve({ people: [id] });
  return { user, field, id, held };
}

const changePerson = (cookie: string, id: string, values: object) =>
  send(cookie, "PATCH", `/api/people/${id}`, valued(values));

describe("a file a save names", () => {
  it("goes through a draft to live on People, newest first, and is named in the change history", async () => {
    const { user, field, id, held } = await livePerson();
    const [first] = held;
    expect(valuesOf(await readPerson(user.cookie, id))).toEqual({
      [field.id]: [first],
    });
    expect(await heldFiles(field.id)).toEqual([first?.id]);

    const second = await uploaded(user.id, field.id);
    await ok(
      await changePerson(user.cookie, id, {
        [field.id]: [first?.id, second.id],
      }),
    );
    const drafted = await readPerson(user.cookie, id);
    expect(valuesOf(drafted)).toEqual({ [field.id]: [second, first] });
    expect(valuesOf(drafted?.draft?.live)).toEqual({ [field.id]: [first] });
    await approve({ people: [id] });

    expect(await historyFields(user.cookie)).toContainEqual({
      field: "value",
      column: field.name,
      oldValue: [first?.name],
      newValue: [second.name, first?.name],
      files: { added: [second.name], removed: [] },
    });
    const again = await changePerson(user.cookie, id, {
      [field.id]: [second.id, first?.id],
    });
    expect((await ok<{ changeSetId: null }>(again)).changeSetId).toBeNull();
  });

  it("goes through a draft to live on Features", async () => {
    const user = await editsPlan();
    const field = await column(user.cookie, { table: "features" });
    const file = await uploaded(user.id, field.id);
    const name = unique("Fictional Feature");
    const { plan } = await ok<{ plan: ProjectPlan }>(
      await send(user.cookie, "POST", "/api/features", {
        records: [{ name, ...valued({ [field.id]: [file.id] }) }],
      }),
      201,
    );
    const feature = plan.features.find((one) => one.name === name);
    expect(valuesOf(feature)).toEqual({ [field.id]: [file] });
    await approvePlan([{ type: "feature", id: feature?.id }]);
    expect(await heldFiles(field.id)).toEqual([file.id]);
  });

  it("is kept for a planned hire, shown live beside its draft", async () => {
    const user = await editor();
    const field = await column(user.cookie);
    const file = await uploaded(user.id, field.id);
    const id = await addedHireId(user.cookie, { [field.id]: [file.id] });
    await approve({ plannedHires: [id] });
    await ok(
      await send(
        user.cookie,
        "PATCH",
        `/api/planned-hires/${id}`,
        valued({ [field.id]: null }),
      ),
    );
    const hire = await readHire(user.cookie, id);
    expect(valuesOf(hire)).toEqual({});
    expect(valuesOf(hire?.draft?.live)).toEqual({ [field.id]: [file] });
  });

  // A table, and saving a record there with the values given, as the user, giving back the
  // records read.
  type TableCase = readonly [
    string,
    (cookie: string, values: object) => Promise<readonly object[]>,
  ];
  const otherTables: readonly TableCase[] = [
    ...(["proposals", "projects", "customers"] as const).map(
      (table): TableCase => [
        table,
        async (cookie: string, values: object) => {
          const { plan } = await ok<{ plan: ProjectPlan }>(
            await send(cookie, "POST", `/api/${table}`, {
              records: [{ name: unique("Fictional Record"), ...values }],
            }),
            201,
          );
          // The table is always one of those above.
          // eslint-disable-next-line security/detect-object-injection
          return plan[table];
        },
      ],
    ),
    ...(["activities", "milestones"] as const).map((table): TableCase => [
      table,
      async (cookie: string, values: object) => {
        const made = await ok<{ plan: ProjectPlan }>(
          await send(cookie, "POST", "/api/projects", {
            records: [{ name: unique("Fictional Project") }],
          }),
          201,
        );
        const projectId = made.plan.projects.at(-1)?.id;
        const { plan } = await ok<{ plan: ProjectPlan }>(
          await send(cookie, "POST", `/api/${table}`, {
            records: [
              {
                name: unique("Fictional Record"),
                projectId,
                date: "2030-01-01",
                ...values,
              },
            ],
          }),
          201,
        );
        return table === "activities"
          ? plan.activities
          : plan.projects.flatMap(({ milestones }) => milestones);
      },
    ]),
    [
      "schedules",
      async (cookie, values) => {
        await ok(
          await send(cookie, "POST", "/api/release-streams", {
            name: unique("Fictional Stream"),
            ...values,
          }),
          201,
        );
        const streams = await ok<ReleaseStreams>(
          await send(cookie, "GET", "/api/release-streams"),
        );
        return streams.streams;
      },
    ],
    [
      "releases",
      async (cookie, values) => {
        const { stream } = await ok<{ stream: { id: string } }>(
          await send(cookie, "POST", "/api/release-streams", {
            name: unique("Fictional Stream"),
          }),
          201,
        );
        await ok(
          await send(
            cookie,
            "POST",
            `/api/release-streams/${stream.id}/patterns`,
            quarters,
          ),
          201,
        );
        await ok(
          await send(
            cookie,
            "POST",
            `/api/release-streams/${stream.id}/releases`,
            {
              name: unique("Fictional Release"),
              ...firstHalf,
              ...values,
            },
          ),
          201,
        );
        const streams = await ok<ReleaseStreams>(
          await send(cookie, "GET", "/api/release-streams"),
        );
        return streams.streams.flatMap(({ releases }) => releases);
      },
    ],
  ];

  it.each(otherTables)("is kept with a record of %s", async (table, save) => {
    const user = await editsPlan();
    const field = await column(user.cookie, { table });
    const file = await uploaded(user.id, field.id);
    const records = await save(user.cookie, valued({ [field.id]: [file.id] }));
    expect(records.map(valuesOf)).toContainEqual({ [field.id]: [file] });
  });

  it("may name another person's file already in the cell, and one the editor took out of it in a draft", async () => {
    const { field, id, held } = await livePerson();
    const [theirs] = held;
    const other = await editor();
    const mine = await uploaded(other.id, field.id);
    await ok(await changePerson(other.cookie, id, { [field.id]: [mine.id] }));
    await ok(
      await changePerson(other.cookie, id, {
        [field.id]: [theirs?.id, mine.id],
      }),
    );
    expect(valuesOf(await readPerson(other.cookie, id))).toEqual({
      [field.id]: [mine, theirs],
    });
  });

  it("may name a file another's published draft added, once taken out of an unpublished change", async () => {
    const user = await editor();
    const field = await column(user.cookie);
    const id = await addedId(user.cookie);
    await approve({ people: [id] });
    const file = await uploaded(user.id, field.id);
    await ok(await changePerson(user.cookie, id, { [field.id]: [file.id] }));
    const other = await editor();
    const unpublished = (ids: string[] | null) =>
      send(
        other.cookie,
        "PATCH",
        `/api/people/${id}`,
        valued({ [field.id]: ids }),
        { publish: false },
      );
    await ok(await unpublished(null));
    expect((await unpublished([file.id])).statusCode).toBe(200);
  });

  it("may name a file another's published draft added to a project, once taken out of an unpublished change", async () => {
    const user = await editsPlan();
    const field = await column(user.cookie, { table: "projects" });
    const name = unique("Fictional Project");
    const { plan } = await ok<{ plan: ProjectPlan }>(
      await send(user.cookie, "POST", "/api/projects", {
        records: [{ name }],
      }),
      201,
    );
    const projectId = String(
      plan.projects.find((one) => one.name === name)?.id,
    );
    await approvePlan([{ type: "project", id: projectId }]);
    const file = await uploaded(user.id, field.id);
    const change = (cookie: string, ids: string[], publish = true) =>
      send(
        cookie,
        "PUT",
        `/api/projects/${projectId}`,
        { name, ...valued({ [field.id]: ids }) },
        { publish },
      );
    await ok(await change(user.cookie, [file.id]));
    const other = await editsPlan();
    await ok(await change(other.cookie, [], false));
    expect((await change(other.cookie, [file.id], false)).statusCode).toBe(200);
  });

  it("goes with a planned hire's other values to the new person filling it", async () => {
    const user = await editor();
    const field = await column(user.cookie);
    const file = await uploaded(user.id, field.id);
    const { ids } = await ok<{ ids: string[] }>(
      await send(user.cookie, "POST", "/api/planned-hires", {
        hires: [
          {
            positionId: testPosition,
            targetDate: "2099-03-15",
            stateId: await builtInChoice(
              test.connection,
              "hiring-states",
              "open",
            ),
            ...valued({ [field.id]: [file.id] }),
          },
        ],
      }),
      201,
    );
    const hireId = String(ids[0]);
    await approve({ plannedHires: [hireId] });
    const employeeId = unique("FF");
    await ok(
      await send(user.cookie, "POST", `/api/planned-hires/${hireId}/fill`, {
        by: "new person",
        preferredName: unique("Fictional Starter"),
        employeeId,
        startDate: "2099-04-01",
      }),
    );
    const { people } = await ok<{ people: Person[] }>(
      await send(user.cookie, "GET", "/api/people"),
    );
    expect(
      valuesOf(people.find((one) => one.employeeId === employeeId)),
    ).toEqual({ [field.id]: [file] });
  });

  it("may be put back on a project after a draft took it out", async () => {
    const user = await editsPlan();
    const field = await column(user.cookie, { table: "projects" });
    const file = await uploaded(user.id, field.id);
    const name = unique("Fictional Project");
    const { plan } = await ok<{ plan: ProjectPlan }>(
      await send(user.cookie, "POST", "/api/projects", {
        records: [{ name, ...valued({ [field.id]: [file.id] }) }],
      }),
      201,
    );
    const projectId = plan.projects.find((one) => one.name === name)?.id;
    await approvePlan([{ type: "project", id: projectId }]);
    const other = await editsPlan();
    const change = (ids: string[]) =>
      send(other.cookie, "PUT", `/api/projects/${String(projectId)}`, {
        name,
        ...valued({ [field.id]: ids }),
      });
    await ok(await change([]));
    expect((await change([file.id])).statusCode).toBe(200);
  });

  it("stays beside another added once its bytes are gone", async () => {
    const { user, field, id, held } = await livePerson();
    const [gone] = held;
    await giveUpFile(test.connection, String(gone?.id));
    const added = await uploaded(user.id, field.id);
    await ok(
      await changePerson(user.cookie, id, { [field.id]: [gone?.id, added.id] }),
    );
    expect(valuesOf(await readPerson(user.cookie, id))).toEqual({
      [field.id]: [added, gone],
    });
  });

  it.each([
    ["uploaded by someone else", "someone else"],
    ["uploaded to another column", "another column"],
    ["unfinished", "unfinished"],
    ["given up", "given up"],
    ["unknown", "unknown"],
  ] as const)("is refused when %s, in the same words", async (_case, kind) => {
    const user = await editor();
    const field = await column(user.cookie);
    const elsewhere = await column(user.cookie);
    const someone = await editor();
    const file =
      kind === "unknown"
        ? { id: randomUUID() }
        : await uploaded(
            kind === "someone else" ? someone.id : user.id,
            kind === "another column" ? elsewhere.id : field.id,
            kind === "unfinished" || kind === "given up" ? kind : "complete",
          );
    const id = await addedId(user.cookie);
    expect(
      errorOf(await changePerson(user.cookie, id, { [field.id]: [file.id] })),
    ).toBe(`${field.name} names a file that no longer exists.`);
  });

  it("is refused as an 11th in a cell", async () => {
    const user = await editor();
    const field = await column(user.cookie);
    const eleven = await Promise.all(
      Array.from({ length: 11 }, () => uploaded(user.id, field.id)),
    );
    const id = await addedId(user.cookie);
    expect(
      errorOf(
        await changePerson(user.cookie, id, {
          [field.id]: eleven.map((file) => file.id),
        }),
      ),
    ).toBe(`${field.name} takes up to 10 files.`);
  });
});

describe("Undo of a change to files", () => {
  const removed = async () => {
    const live = await livePerson(2);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await changePerson(live.user.cookie, live.id, { [live.field.id]: null }),
    );
    return { ...live, changeSetId };
  };

  const tables = {
    people: {
      added: addedId,
      approval: (id: string) => ({ people: [id] }),
      read: readPerson,
    },
    "planned-hires": {
      added: (cookie: string) => addedHireId(cookie, {}),
      approval: (id: string) => ({ plannedHires: [id] }),
      read: readHire,
    },
  };

  // A file drafted for a live person or planned hire, and the change set discarding that draft.
  const discarded = async (table: keyof typeof tables) => {
    // The table is one of those above.
    // eslint-disable-next-line security/detect-object-injection
    const { added, approval, read: readRecord } = tables[table];
    const user = await editor();
    const field = await column(user.cookie);
    const id = await added(user.cookie);
    await approve(approval(id));
    const file = await uploaded(user.id, field.id);
    await ok(
      await send(
        user.cookie,
        "PATCH",
        `/api/${table}/${id}`,
        valued({ [field.id]: [file.id] }),
      ),
    );
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(user.cookie, "DELETE", `/api/${table}/${id}/draft`),
    );
    const undo = () => send(user.cookie, "POST", `/api/undo/${changeSetId}`);
    const filesShown = async () => valuesOf(await readRecord(user.cookie, id));
    return { field, file, undo, filesShown };
  };

  it("puts back files an edit took out", async () => {
    const { user, field, id, held, changeSetId } = await removed();
    await ok(await send(user.cookie, "POST", `/api/undo/${changeSetId}`));
    expect(valuesOf(await readPerson(user.cookie, id))).toEqual({
      [field.id]: held,
    });
  });

  it.each(Object.keys(tables) as (keyof typeof tables)[])(
    "puts back a discarded draft's file on %s",
    async (table) => {
      const { field, file, undo, filesShown } = await discarded(table);
      await ok(await undo());
      expect(await filesShown()).toEqual({ [field.id]: [file] });
    },
  );

  it.each(Object.keys(tables) as (keyof typeof tables)[])(
    "is refused on %s once a discarded file's bytes are gone",
    async (table) => {
      const { file, undo } = await discarded(table);
      await giveUpFile(test.connection, file.id);
      const response = await undo();
      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toBe(
        "A file this would put back has been deleted.",
      );
    },
  );

  it("isn't stopped by a file whose bytes are gone that stays in the cell", async () => {
    const { user, field, id, held } = await livePerson();
    const [gone] = held;
    await giveUpFile(test.connection, String(gone?.id));
    const added = await uploaded(user.id, field.id);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await changePerson(user.cookie, id, { [field.id]: [gone?.id, added.id] }),
    );
    await ok(await send(user.cookie, "POST", `/api/undo/${changeSetId}`));
    expect(valuesOf(await readPerson(user.cookie, id))).toEqual({
      [field.id]: [gone],
    });
  });
});

describe("a private page's files", () => {
  const filesColumn = { name: "Files", type: "files", visibility: "general" };

  async function pageWithFile() {
    const maker = await test.signedIn("workforce-administrator");
    const { page } = await makePage(maker, [
      numberColumn("Number"),
      filesColumn,
    ]);
    const [named, held] = page.columns;
    const fieldId = String(held?.id);
    const file = await uploaded(maker.id, fieldId);
    const saved = await sent<SavedPage>(
      maker,
      "POST",
      `${pageUrl(page)}/rows`,
      { numbers: { [String(named?.id)]: 1 }, files: { [fieldId]: [file.id] } },
      201,
    );
    return { maker, page: saved.page, fieldId, file };
  }

  const filesOf = (page: PrivatePage, fieldId: string) =>
    page.rows.map((row) => new Map(Object.entries(row.files)).get(fieldId));

  it("are live at once, and taken out at once", async () => {
    const { maker, page, fieldId, file } = await pageWithFile();
    expect(filesOf(page, fieldId)).toEqual([[file]]);
    expect(await heldFiles(fieldId)).toEqual([file.id]);
    const rowId = String(page.rows[0]?.id);
    const { page: changed } = await sent<SavedPage>(
      maker,
      "PATCH",
      `${pageUrl(page)}/rows/${rowId}`,
      { files: { [fieldId]: null } },
    );
    expect(filesOf(changed, fieldId)).toEqual([undefined]);
    expect(await heldFiles(fieldId)).toEqual([]);
  });

  it.each([
    ["row", false],
    ["row", true],
    ["column", false],
    ["column", true],
    ["page", false],
    ["page", true],
  ] as const)(
    "come back when removing their %s is undone, unless their bytes are gone (%s)",
    async (removing, bytesGone) => {
      const { maker, page, fieldId, file } = await pageWithFile();
      const url = {
        row: `${pageUrl(page)}/rows/${String(page.rows[0]?.id)}`,
        column: `${pageUrl(page)}/columns/${fieldId}`,
        page: pageUrl(page),
      };
      const { changeSetId } = await sent<{ changeSetId: string }>(
        maker,
        "DELETE",
        // The place removed is one of those above.
        // eslint-disable-next-line security/detect-object-injection
        url[removing],
      );
      if (bytesGone) await giveUpFile(test.connection, file.id);
      await undone(maker, changeSetId);
      expect(filesOf(await read(maker, page), fieldId)).toEqual([
        bytesGone ? undefined : [file],
      ]);
    },
  );

  it("can't be in a page's first column", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const response = await test.request(
      maker.cookie,
      "POST",
      "/api/private-pages",
      { name: unique("Fictional Page"), columns: [filesColumn] },
    );
    expect(response.statusCode).toBe(400);
  });
});

describe("clean-up after a decision", () => {
  // Whether clean-up keeps a file once it's old enough to be given up if nothing names it.
  async function keptByCleanUp(fileId: string) {
    await test.connection
      .update(files)
      .set({ uploadedAt: sql`now() - interval '2 days'` })
      .where(eq(files.id, fileId));
    await cleanUpFiles(test.connection);
    const [row] = await test.connection
      .select({ deletedAt: files.deletedAt })
      .from(files)
      .where(eq(files.id, fileId));
    return row !== undefined && row.deletedAt === null;
  }

  // A live person, and a file uploaded to a new column, drafted for them.
  async function drafted() {
    const user = await editor();
    const field = await column(user.cookie);
    const id = await addedId(user.cookie);
    await approve({ people: [id] });
    const file = await uploaded(user.id, field.id);
    await ok(await changePerson(user.cookie, id, { [field.id]: [file.id] }));
    return { user, id, file };
  }

  it("keeps a file a rejected draft names", async () => {
    const { id, file } = await drafted();
    const { cookie } = await test.signedIn("engineering-director");
    await ok(
      await send(cookie, "POST", "/api/drafts/rejection", {
        people: [id],
        reason: "Fictional reason",
      }),
    );
    expect(await keptByCleanUp(file.id)).toBe(true);
  });

  it("gives up a file only a discarded draft named", async () => {
    const { user, id, file } = await drafted();
    await ok(await send(user.cookie, "DELETE", `/api/people/${id}/draft`));
    expect(await keptByCleanUp(file.id)).toBe(false);
  });

  it("gives up a file once its removal is approved", async () => {
    const { user, field, id, held } = await livePerson();
    await ok(await changePerson(user.cookie, id, { [field.id]: null }));
    await approve({ people: [id] });
    expect(await keptByCleanUp(String(held[0]?.id))).toBe(false);
  });

  it("gives up a file once its record's removal is approved", async () => {
    const user = await editor();
    const field = await column(user.cookie);
    const file = await uploaded(user.id, field.id);
    const id = await addedHireId(user.cookie, { [field.id]: [file.id] });
    await approve({ plannedHires: [id] });
    await ok(await send(user.cookie, "DELETE", `/api/planned-hires/${id}`));
    await approve({ plannedHires: [id] });
    expect(await keptByCleanUp(file.id)).toBe(false);
  });

  it("gives up a file once its column is removed", async () => {
    const { user, field, held } = await livePerson();
    await ok(
      await send(user.cookie, "DELETE", `/api/people/columns/${field.id}`),
    );
    await test.approveLists();
    expect(await keptByCleanUp(String(held[0]?.id))).toBe(false);
  });
});

describe("a Files column", () => {
  it("can be renamed without saying it takes several files", async () => {
    const { cookie } = await editor();
    const field = await column(cookie);
    const renamed = await send(
      cookie,
      "PUT",
      `/api/people/columns/${field.id}`,
      {
        name: unique("Fictional Renamed"),
        type: "files",
        visibility: "general",
      },
    );
    expect(renamed.statusCode, renamed.body).toBe(200);
  });
});

describe("the change history", () => {
  it("names a file removed with its column", async () => {
    const { user, field, held } = await livePerson();
    await ok(
      await send(user.cookie, "DELETE", `/api/people/columns/${field.id}`),
    );
    await test.approveLists();
    const history = await ok<ChangeHistory>(
      await send(user.cookie, "GET", "/api/changes"),
    );
    expect(
      history.entries[0]?.records.flatMap((record) => record.fields),
    ).toContainEqual({
      field: "value",
      column: field.name,
      oldValue: held.map((file) => file.name),
      newValue: null,
      files: { added: [], removed: held.map((file) => file.name) },
    });
  });

  it("names the files a change adds and removes only to a role that sees the column", async () => {
    const user = await editor();
    const field = await column(user.cookie, { visibility: "personal" });
    const before = await uploaded(user.id, field.id);
    const id = await addedId(user.cookie, { [field.id]: [before.id] });
    await approve({ people: [id] });
    const after = await uploaded(user.id, field.id);
    await ok(await changePerson(user.cookie, id, { [field.id]: [after.id] }));
    await approve({ people: [id] });
    expect(await historyFields(user.cookie)).toContainEqual(
      expect.objectContaining({
        column: field.name,
        files: { added: [after.name], removed: [before.name] },
      }),
    );
    const { cookie } = await test.signedIn(["people:view", "plan:view"]);
    const columns = (await historyFields(cookie)).map(({ column }) => column);
    expect(columns).not.toContain(field.name);
  });
});
