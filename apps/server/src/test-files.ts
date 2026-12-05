// SPDX-License-Identifier: Apache-2.0

// What the tests of files share, against a migrated PostgreSQL server: a Files column's kind, files
// stored straight in the database, made-up file contents, uploading and downloading through the
// server, and records holding a file.

import { type Database, files } from "@fathom/db";
import { type FileRef, type ProjectPlan, startingRoles } from "@fathom/shared";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { expect } from "vitest";
import { giveUpFile, startFile, storeFileBytes } from "./data/files.ts";
import {
  approvedPerson,
  ok,
  publicUrl,
  type TestApp,
  type TestUser,
  unique,
} from "./test-app.ts";
import { addedColumnTests, type ColumnKind } from "./test-added-columns.ts";
import {
  numberColumn,
  pageUrl,
  privatePageHelpers,
  type SavedPage,
} from "./test-private-pages.ts";

// A Files column's kind, for the helpers that make columns and records; its values are never read
// through it.
export const filesKind: ColumnKind = {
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

export const pdfName = () => `${unique("Fictional Survey")}.pdf`;

// A PDF of the size given, in bytes.
export const pdfOf = (size: number) => {
  const bytes = Buffer.alloc(size, "x");
  bytes.write("%PDF-1.7");
  return bytes;
};

export const pngOf = (size: number) => {
  const bytes = Buffer.alloc(size, 0);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  return bytes;
};

// A file stored by the user given for the column given, as a whole upload leaves it, or
// unfinished, or given up, without its bytes.
export async function storedFile(
  connection: Database,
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
  await connection.insert(files).values({
    ...file,
    fieldId,
    uploadedBy: by,
    complete: state !== "unfinished",
  });
  if (state === "given up") await giveUpFile(connection, file.id);
  return file;
}

// Where a file is shown, as the download's address names it.
export interface Placed {
  kind: string;
  recordId: string;
  columnId: string;
  file: FileRef;
}

// Uploading and downloading through the server as a browser would, and records holding a file, made
// against the test app the function gives, as tests start their app only once their helpers are
// made.
export function fileTests(app: () => TestApp) {
  const { send, editor, column, addedHireId, approve, valued } =
    addedColumnTests(app, filesKind);
  const { sent, makePage } = privatePageHelpers(app);

  const upload = (
    cookie: string,
    columnId: string,
    body: Buffer | NodeJS.ReadableStream,
    name: string | undefined,
    headers: Record<string, string> = {},
  ) =>
    app().app.inject({
      method: "POST",
      url: `/api/files/${columnId}`,
      headers: {
        cookie,
        origin: publicUrl,
        "content-type": "application/octet-stream",
        ...(name === undefined
          ? {}
          : { "x-file-name": encodeURIComponent(name) }),
        ...headers,
      },
      payload: body,
    });

  const download = (
    cookie: string,
    kind: string,
    recordId: string,
    columnId: string,
    fileId: string,
    headers: Record<string, string> = {},
  ) =>
    app().app.inject({
      method: "GET",
      url: `/api/files/${kind}/${recordId}/${columnId}/${fileId}`,
      headers: { cookie, ...headers },
    });

  // A file the user uploads to the column, as a browser does.
  const added = async (
    user: TestUser,
    columnId: string,
    name = pdfName(),
    bytes = pdfOf(2048),
  ) => ok<FileRef>(await upload(user.cookie, columnId, bytes, name), 201);

  // A file stored whole with the name given, as no upload could name it.
  async function storedWhole(
    user: TestUser,
    columnId: string,
    name: string,
  ): Promise<FileRef> {
    const bytes = pdfOf(2048);
    const file = { name, type: "pdf" as const, size: bytes.length };
    const id = await startFile(
      app().connection,
      { ...file, fieldId: columnId, uploadedBy: user.id },
      Number.MAX_SAFE_INTEGER,
    );
    expect(
      await storeFileBytes(app().connection, id, file, Readable.from([bytes])),
    ).toBeUndefined();
    return { id, ...file };
  }

  const opened = (
    user: TestUser,
    { kind, recordId, columnId, file }: Placed,
    headers: Record<string, string> = {},
  ) => download(user.cookie, kind, recordId, columnId, file.id, headers);

  const editsPlan = () =>
    app().signedIn([
      ...startingRoles["workforce-administrator"].permissions,
      "features:edit",
      "plan:edit",
    ]);

  // A person, live, with a file in a new column of the class given.
  async function onPerson(visibility = "general", details: object = {}) {
    const user = await editor();
    const field = await column(user.cookie, { visibility });
    const file = await added(user, field.id);
    const recordId = await approvedPerson(
      app(),
      user.cookie,
      (id) => approve({ people: [id] }),
      { ...valued({ [field.id]: [file.id] }), ...details },
    );
    const placed: Placed = {
      kind: "person",
      recordId,
      columnId: field.id,
      file,
    };
    return { user, field, placed };
  }

  async function onHire(visibility = "general") {
    const user = await editor();
    const field = await column(user.cookie, { visibility });
    const file = await added(user, field.id);
    const recordId = await addedHireId(user.cookie, { [field.id]: [file.id] });
    await approve({ plannedHires: [recordId] });
    const placed: Placed = { kind: "hire", recordId, columnId: field.id, file };
    return { user, placed };
  }

  async function onFeature() {
    const user = await editsPlan();
    const field = await column(user.cookie, { table: "features" });
    const file = await added(user, field.id);
    const name = unique("Fictional Feature");
    const { plan } = await ok<{ plan: ProjectPlan }>(
      await send(user.cookie, "POST", "/api/features", {
        records: [{ name, ...valued({ [field.id]: [file.id] }) }],
      }),
      201,
    );
    const recordId = String(plan.features.find((one) => one.name === name)?.id);
    const approver = await app().signedIn("project-manager");
    await ok(
      await send(approver.cookie, "POST", "/api/drafts/approval", {
        records: [{ type: "feature", id: recordId }],
      }),
    );
    const placed: Placed = {
      kind: "feature",
      recordId,
      columnId: field.id,
      file,
    };
    return { user, placed };
  }

  async function onPrivatePage(visibility = "general") {
    const maker = await app().signedIn("workforce-administrator");
    const { page } = await makePage(maker, [
      numberColumn("Number"),
      { name: unique("Fictional Private Files"), type: "files", visibility },
    ]);
    const [named, held] = page.columns;
    const columnId = String(held?.id);
    const file = await added(maker, columnId);
    const saved = await sent<SavedPage>(
      maker,
      "POST",
      `${pageUrl(page)}/rows`,
      { numbers: { [String(named?.id)]: 1 }, files: { [columnId]: [file.id] } },
      201,
    );
    const recordId = String(saved.page.rows[0]?.id);
    const placed: Placed = { kind: "row", recordId, columnId, file };
    return { maker, placed, called: String(held?.name) };
  }

  const changePerson = (
    user: TestUser,
    placed: Placed,
    fileIds: string[],
    publish = true,
  ) =>
    app().request(
      user.cookie,
      "PATCH",
      `/api/people/${placed.recordId}`,
      valued({ [placed.columnId]: fileIds }),
      { publish },
    );

  return {
    send,
    editor,
    approve,
    column,
    upload,
    download,
    added,
    storedWhole,
    opened,
    editsPlan,
    onPerson,
    onHire,
    onFeature,
    onPrivatePage,
    changePerson,
  };
}
