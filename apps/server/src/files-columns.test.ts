// SPDX-License-Identifier: Apache-2.0

// Tests for Files columns, against a migrated PostgreSQL server: a file a save names going through
// a draft to live on every table and at once on a private page, which files a save may name, and
// Undo putting files back unless their bytes are gone.

import { fieldValues, files } from "@fathom/db";
import {
  type ChangeHistory,
  type FileRef,
  type PrivatePage,
  type ProjectPlan,
  type ReleaseStreams,
  startingRoles,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { giveUpFile } from "./data/files.ts";
import { errorOf, ok, startTestApp, type TestApp, unique } from "./test-app.ts";
import { addedColumnTests, type ColumnKind } from "./test-added-columns.ts";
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

// Only the helpers that make columns and records are used, so the values are never read.
const attachments: ColumnKind = {
  type: "files",
  map: "files",
  name: "Fictional Attachments",
  value: null,
  changed: null,
  inHistory: null,
  changedInHistory: null,
  noneInHistory: null,
  stored: { column: "fileId", value: null },
};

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
} = addedColumnTests(() => test, attachments);

const { sent, makePage, undone, read } = privatePageHelpers(() => test);

// A file stored whole by the user given for the column given, as an upload leaves it, or
// unfinished, or given up.
async function uploaded(
  by: string,
  fieldId: string,
  state: "complete" | "unfinished" | "given up" = "complete",
): Promise<FileRef> {
  const file = {
    id: randomUUID(),
    name: `${unique("Fictional Survey")}.pdf`,
    type: "pdf" as const,
    size: 1024,
  };
  await test.connection.insert(files).values({
    ...file,
    fieldId,
    uploadedBy: by,
    complete: state !== "unfinished",
  });
  if (state === "given up") await giveUpFile(test.connection, file.id);
  return file;
}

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
    ).toBe(`${field.name} names a file that no longer exists`);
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
    ).toBe(`${field.name} takes up to 10 files`);
  });
});

describe("Undo of a change to a person's files", () => {
  const removed = async () => {
    const live = await livePerson(2);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await changePerson(live.user.cookie, live.id, { [live.field.id]: null }),
    );
    return { ...live, changeSetId };
  };

  // A file drafted for a live person, and the change set discarding that draft.
  const discarded = async () => {
    const user = await editor();
    const field = await column(user.cookie);
    const id = await addedId(user.cookie);
    await approve({ people: [id] });
    const file = await uploaded(user.id, field.id);
    await ok(await changePerson(user.cookie, id, { [field.id]: [file.id] }));
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(user.cookie, "DELETE", `/api/people/${id}/draft`),
    );
    return { user, field, id, file, changeSetId };
  };

  it("puts them back", async () => {
    const { user, field, id, held, changeSetId } = await removed();
    await ok(await send(user.cookie, "POST", `/api/undo/${changeSetId}`));
    expect(valuesOf(await readPerson(user.cookie, id))).toEqual({
      [field.id]: held,
    });
  });

  it("puts back a discarded draft's file", async () => {
    const { user, field, id, file, changeSetId } = await discarded();
    await ok(await send(user.cookie, "POST", `/api/undo/${changeSetId}`));
    expect(valuesOf(await readPerson(user.cookie, id))).toEqual({
      [field.id]: [file],
    });
  });

  it("is refused once a discarded file's bytes are gone", async () => {
    const { user, file, changeSetId } = await discarded();
    await giveUpFile(test.connection, file.id);
    const undo = await send(user.cookie, "POST", `/api/undo/${changeSetId}`);
    expect(undo.statusCode).toBe(409);
  });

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

  it("come back when removing their row is undone, unless their bytes are gone", async () => {
    for (const bytesGone of [false, true]) {
      const { maker, page, fieldId, file } = await pageWithFile();
      const { changeSetId } = await sent<SavedPage>(
        maker,
        "DELETE",
        `${pageUrl(page)}/rows/${String(page.rows[0]?.id)}`,
      );
      if (bytesGone) await giveUpFile(test.connection, file.id);
      await undone(maker, changeSetId);
      expect(filesOf(await read(maker, page), fieldId)).toEqual([
        bytesGone ? undefined : [file],
      ]);
    }
  });

  it("come back when removing their column, or the page, is undone", async () => {
    for (const removing of ["column", "page"] as const) {
      const { maker, page, fieldId, file } = await pageWithFile();
      const { changeSetId } = await sent<{ changeSetId: string }>(
        maker,
        "DELETE",
        removing === "page"
          ? pageUrl(page)
          : `${pageUrl(page)}/columns/${fieldId}`,
      );
      await undone(maker, changeSetId);
      expect(filesOf(await read(maker, page), fieldId)).toEqual([[file]]);
    }
  });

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
    });
  });
});
