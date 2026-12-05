// SPDX-License-Identifier: Apache-2.0

// Tests for downloading files, against a migrated PostgreSQL server: the answers that tell nothing
// of what a reader can't see, the headers a download carries, and what it adds to the access
// history.

import { accessHistory, users } from "@fathom/db";
import { and, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileDeleted, noFile } from "./data/file-transfers.ts";
import { giveUpFile } from "./data/files.ts";
import {
  approvedPerson,
  errorOf,
  missingRecord,
  moveClass,
  ok,
  startTestApp,
  type TestApp,
  type TestUser,
  unique,
} from "./test-app.ts";
import { fileTests, pdfOf, pngOf } from "./test-files.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const {
  approve,
  column,
  download,
  added,
  storedWhole,
  opened,
  onPerson,
  onHire,
  onPrivatePage,
  changePerson,
} = fileTests(() => test);

describe("downloading a file", () => {
  it("opens a file only in a private change for its maker alone, and the live file it removes for both", async () => {
    const { user, placed } = await onPerson();
    const other = await test.signedIn("workforce-administrator");
    const file = await added(user, placed.columnId);
    await ok(await changePerson(user, placed, [file.id], false));
    const drafted = { ...placed, file };
    expect((await opened(user, drafted)).statusCode).toBe(200);
    const refused = await opened(other, drafted);
    expect(refused.statusCode).toBe(404);
    expect(errorOf(refused)).toBe(noFile);
    expect((await opened(user, placed)).statusCode).toBe(200);
    expect((await opened(other, placed)).statusCode).toBe(200);
  });

  it("opens a published draft's file for those who see the draft", async () => {
    const { user, placed } = await onPerson();
    const file = await added(user, placed.columnId);
    await ok(await changePerson(user, placed, [file.id]));
    const other = await test.signedIn("workforce-administrator");
    expect((await opened(other, { ...placed, file })).statusCode).toBe(200);
  });

  it("refuses a private page's file to its maker once their role no longer sees the column's class", async () => {
    const { maker, placed } = await onPrivatePage("personal");
    expect((await opened(maker, placed)).statusCode).toBe(200);
    await test.holdOnly(maker.id, ["people:view", "private-pages:make"]);
    const response = await opened(maker, placed);
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe(noFile);
  });

  it("refuses the next download once the column moves to a stricter class", async () => {
    const { placed } = await onPerson();
    const reader = await test.signedIn("team-member");
    expect((await opened(reader, placed)).statusCode).toBe(200);
    await moveClass(test, `/api/columns/${placed.columnId}/class`, "personal");
    expect((await opened(reader, placed)).statusCode).toBe(404);
  });

  it("answers another user's private row as it answers a row that doesn't exist", async () => {
    const { placed } = await onPrivatePage();
    const other = await test.signedIn("workforce-administrator");
    const theirs = await opened(other, placed);
    const missing = await opened(other, { ...placed, recordId: missingRecord });
    expect([theirs.statusCode, theirs.body]).toEqual([
      missing.statusCode,
      missing.body,
    ]);
  });

  it("refuses the right file with another record, column or kind in its address, as an unknown file", async () => {
    const { user, placed } = await onPerson();
    const reader = await test.signedIn("workforce-administrator");
    const otherPerson = await approvedPerson(test, user.cookie, (id) =>
      approve({ people: [id] }),
    );
    const otherColumn = await column(user.cookie);
    const unknown = await opened(reader, {
      ...placed,
      file: { ...placed.file, id: randomUUID() },
    });
    expect(unknown.statusCode).toBe(404);
    for (const address of [
      { ...placed, recordId: otherPerson },
      { ...placed, columnId: otherColumn.id },
      { ...placed, kind: "hire" },
      { ...placed, kind: "feature" },
      { ...placed, kind: "employee" },
    ]) {
      const response = await opened(reader, address);
      expect([response.statusCode, response.body]).toEqual([
        unknown.statusCode,
        unknown.body,
      ]);
    }
  });

  it.each([
    ["an image", "Fictional Chart.png", pngOf(2048), "image/png"],
    [
      "a document",
      "Fictional Survey.pdf",
      pdfOf(2048),
      "application/octet-stream",
    ],
  ])(
    "sends %s as an attachment the browser can't run",
    async (_kind, name, bytes, type) => {
      const { user, placed } = await onPerson();
      const file = await added(user, placed.columnId, name, bytes);
      await ok(await changePerson(user, placed, [file.id]));
      const response = await opened(user, { ...placed, file });
      expect(response.statusCode).toBe(200);
      expect(response.headers).toMatchObject({
        "content-type": type,
        "content-length": String(bytes.length),
        "content-disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "x-content-type-options": "nosniff",
        "cache-control": "private, no-store",
        "content-security-policy": "default-src 'none'; sandbox",
      });
      expect(response.rawPayload).toEqual(bytes);
    },
  );

  it("keeps a name with quotes, accents and a line break inside its header", async () => {
    const { user, placed } = await onPerson();
    const name = 'Fictional "Q3" Résumé (v2)\r\nX-Injected: yes.pdf';
    const file = await storedWhole(user, placed.columnId, name);
    await ok(await changePerson(user, placed, [file.id]));
    const response = await opened(user, { ...placed, file });
    expect(response.statusCode).toBe(200);
    expect(response.headers["x-injected"]).toBeUndefined();
    const disposition = String(response.headers["content-disposition"]);
    expect(disposition).toBe(
      "attachment; filename=\"Fictional _Q3_ R_sum_ (v2)__X-Injected: yes.pdf\"; filename*=UTF-8''Fictional%20%22Q3%22%20R%C3%A9sum%C3%A9%20%28v2%29%0D%0AX-Injected%3A%20yes.pdf",
    );
    expect(
      decodeURIComponent(disposition.split("filename*=UTF-8''")[1] ?? ""),
    ).toBe(name);
  });

  it("answers a deleted file in its own words, only to someone who could have opened it", async () => {
    const { user, placed } = await onPerson();
    await giveUpFile(test.connection, placed.file.id);
    const response = await opened(user, placed);
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe(fileDeleted);
    const outsider = await opened(await test.signedIn("administrator"), placed);
    expect(errorOf(outsider)).toBe(noFile);
  });

  it("refuses a reader signed out, and one whose password must be changed", async () => {
    const { user, placed } = await onPerson();
    expect((await opened({ ...user, cookie: "" }, placed)).statusCode).toBe(
      401,
    );
    await test.connection
      .update(users)
      .set({ mustChangePassword: true })
      .where(eq(users.id, user.id));
    expect((await opened(user, placed)).statusCode).toBe(403);
  });

  it.each([
    ["record", { recordId: "not-an-id" }],
    ["column", { columnId: "not-an-id" }],
    ["file", { fileId: "not-an-id" }],
  ])("answers a malformed %s ID as an unknown file", async (_part, part) => {
    const { user, placed } = await onPerson();
    const { kind, recordId, columnId, file } = placed;
    const address = { kind, recordId, columnId, fileId: file.id, ...part };
    const response = await download(
      user.cookie,
      address.kind,
      address.recordId,
      address.columnId,
      address.fileId,
    );
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe(noFile);
  });
  it("has no HEAD route, which would record opening a file without sending it", async () => {
    const { user, placed } = await onPerson();
    const { kind, recordId, columnId, file } = placed;
    const response = await test.app.inject({
      method: "HEAD",
      url: `/api/files/${kind}/${recordId}/${columnId}/${file.id}`,
      headers: { cookie: user.cookie },
    });
    expect(response.statusCode).toBe(404);
  });
});

describe("the access history of a download", () => {
  const entriesOf = async (reader: TestUser) =>
    test.connection
      .select({
        action: accessHistory.action,
        subjectId: accessHistory.subjectId,
      })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, reader.id),
          inArray(accessHistory.action, [
            "file-opened",
            "personal-viewed",
            "hiring-plan-viewed",
          ]),
        ),
      );

  it("records a file from a column only drafted at the class its draft gives", async () => {
    const { user, placed } = await onPerson();
    const response = await test.request(
      user.cookie,
      "POST",
      "/api/people/columns",
      {
        name: unique("Fictional Drafted"),
        type: "files",
        visibility: "personal",
      },
      { publish: false },
    );
    const { field } = await ok<{ field: { id: string } }>(response, 201);
    const file = await added(user, field.id);
    const drafted = { ...placed, columnId: field.id, file };
    await ok(
      await test.request(
        user.cookie,
        "PATCH",
        `/api/people/${placed.recordId}`,
        { files: { [field.id]: [file.id] } },
        { publish: false },
      ),
    );
    expect((await opened(user, drafted)).statusCode).toBe(200);
    expect(await entriesOf(user)).toContainEqual({
      action: "file-opened",
      subjectId: placed.recordId,
    });
  });

  it("names the person once a day for each reader, and records nothing for a General column", async () => {
    const first = await onPerson("personal");
    const second = await onPerson("confidential");
    const general = await onPerson();
    const reader = await test.signedIn("project-manager");
    for (const placed of [
      first.placed,
      first.placed,
      second.placed,
      general.placed,
    ]) {
      expect((await opened(reader, placed)).statusCode).toBe(200);
    }
    const entries = await entriesOf(reader);
    expect(entries).toHaveLength(2);
    expect(entries).toEqual(
      expect.arrayContaining([
        { action: "file-opened", subjectId: first.placed.recordId },
        { action: "file-opened", subjectId: second.placed.recordId },
      ]),
    );
    const another = await test.signedIn("project-manager");
    await opened(another, first.placed);
    expect(await entriesOf(another)).toEqual([
      { action: "file-opened", subjectId: first.placed.recordId },
    ]);
  });

  it.each([
    ["sees the hiring plan", "project-manager", "hiring-plan-viewed"],
    [
      "doesn't see the hiring plan",
      ["people:view", "personal:view"],
      "personal-viewed",
    ],
  ] as const)(
    "names nobody for a planned hire's file, to a reader who %s",
    async (_case, role, action) => {
      const { placed } = await onHire("personal");
      const reader = await test.signedIn(role);
      expect((await opened(reader, placed)).statusCode).toBe(200);
      expect(await entriesOf(reader)).toEqual([{ action, subjectId: null }]);
    },
  );

  it("refuses a download another site's page starts, as an unknown file, recording nothing", async () => {
    const { placed } = await onPerson("personal");
    const reader = await test.signedIn("project-manager");
    for (const site of ["cross-site", "same-site"]) {
      const response = await opened(reader, placed, { "sec-fetch-site": site });
      expect(response.statusCode).toBe(404);
      expect(errorOf(response)).toBe(noFile);
    }
    expect(await entriesOf(reader)).toEqual([]);
    for (const site of ["same-origin", "none"]) {
      const response = await opened(reader, placed, { "sec-fetch-site": site });
      expect(response.statusCode).toBe(200);
    }
  });

  it("names nobody for a private page's file", async () => {
    const { maker, placed } = await onPrivatePage("personal");
    expect((await opened(maker, placed)).statusCode).toBe(200);
    expect(await entriesOf(maker)).toEqual([
      { action: "personal-viewed", subjectId: null },
    ]);
  });
});
