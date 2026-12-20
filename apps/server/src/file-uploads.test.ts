// SPDX-License-Identifier: Apache-2.0

// Tests for uploading files, against a migrated PostgreSQL server: each refusal and its words, who
// may add a file to a column only drafted or on a private page, each limit, and the request log.

import { fileParts, files } from "@fathom/db";
import { fileLimits } from "@fathom/shared";
import { count, eq, inArray } from "drizzle-orm";
import { PassThrough, Readable } from "node:stream";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { noField } from "./data/column-state.ts";
import { rawBodyOnly } from "./data/file-transfers.ts";
import { noRoom, tooManyToday } from "./data/files.ts";
import {
  errorOf,
  missingRecord,
  ok,
  startTestApp,
  type TestApp,
  type TestUser,
  unique,
} from "./test-app.ts";
import { tooManyAtOnce } from "./routes/files.ts";
import { filesKind, fileTests, pdfName, pdfOf } from "./test-files.ts";

let test: TestApp;
const logLines: string[] = [];

beforeAll(async () => {
  test = await startTestApp({
    logStream: { write: (line) => logLines.push(line) },
  });
});

afterAll(async () => {
  await test.close();
});

const {
  send,
  editor,
  column,
  upload,
  added,
  opened,
  onPerson,
  onPrivatePage,
  changePerson,
} = fileTests(() => test);

describe("uploading a file", () => {
  let user: TestUser;
  let columnId: string;
  let called: string;

  beforeAll(async () => {
    user = await editor();
    const field = await column(user.cookie);
    columnId = field.id;
    called = field.name;
  });

  const filesOf = (uploader: TestUser) =>
    test.connection
      .select({ id: files.id, name: files.name, complete: files.complete })
      .from(files)
      .where(eq(files.uploadedBy, uploader.id));

  it("keeps a file up to 10 MB whole, and answers with what a save names it by", async () => {
    const name = pdfName();
    const file = await added(user, columnId, name, pdfOf(fileLimits.bytes));
    expect(file).toEqual({
      id: expect.any(String) as unknown,
      name,
      type: "pdf",
      size: fileLimits.bytes,
    });
    expect((await filesOf(user)).find(({ id }) => id === file.id)).toEqual({
      id: file.id,
      name,
      complete: true,
    });
  });

  // A body that tells whether any of it was read.
  const watched = () => {
    const body = { read: false };
    async function* bytes() {
      body.read = true;
      yield await Promise.resolve(pdfOf(2048));
    }
    return { body, stream: Readable.from(bytes()) };
  };

  // The words for each file refused are the shared check's, tested in packages/shared; these are
  // the ways a request reaches it.
  it.each([
    [
      "no name",
      () => upload(user.cookie, columnId, pdfOf(9), undefined),
      () => `Choose a file with a name for ${called}.`,
    ],
    [
      "a badly encoded name",
      () =>
        upload(user.cookie, columnId, pdfOf(9), undefined, {
          "x-file-name": "%E0%A4%A",
        }),
      () => `Choose a file with a name for ${called}.`,
    ],
    [
      "content that isn't what its ending says",
      () => upload(user.cookie, columnId, pdfOf(9), "chart.png"),
      () => `Choose an image, PDF or document for ${called}, not chart.png.`,
    ],
    [
      "no declared size",
      () =>
        upload(user.cookie, columnId, Readable.from([pdfOf(9)]), "notes.pdf"),
      () => `Choose a file with something in it for ${called}, not notes.pdf.`,
    ],
  ])(
    "refuses %s in words naming the column",
    async (_case, sentFile, words) => {
      const response = await sentFile();
      expect(response.statusCode).toBe(400);
      expect(errorOf(response)).toBe(words());
    },
  );

  it("refuses a column that isn't there or isn't a Files column as one not seen", async () => {
    const { field } = await ok<{ field: { id: string } }>(
      await send(user.cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Count"),
        type: "number",
        visibility: "general",
      }),
      201,
    );
    for (const id of [missingRecord, field.id, "not-an-id"]) {
      const response = await upload(user.cookie, id, pdfOf(9), pdfName());
      expect(response.statusCode).toBe(404);
      expect(errorOf(response)).toBe(noField);
    }
  });

  it("refuses a file over 10 MB before reading any of it", async () => {
    const { body, stream } = watched();
    const name = pdfName();
    const response = await upload(user.cookie, columnId, stream, name, {
      "content-length": String(fileLimits.bytes + 1),
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(
      `Choose a file up to 10 MB for ${called}, not ${name}.`,
    );
    expect(body.read).toBe(false);
  });

  it("keeps none of a body cut off part way", async () => {
    const name = pdfName();
    const response = await upload(
      user.cookie,
      columnId,
      Readable.from([pdfOf(2048)]),
      name,
      { "content-length": "4096" },
    );
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(
      `${name} didn't arrive whole. Add it to ${called} again.`,
    );
    const [cut] = (await filesOf(user)).filter((file) => file.name === name);
    const pieces = await test.connection
      .select({ part: fileParts.part })
      .from(fileParts)
      .where(eq(fileParts.fileId, String(cut?.id)));
    expect(pieces).toEqual([]);
  });

  it("refuses a body sent as anything but bytes, keeping no file", async () => {
    const before = (await filesOf(user)).length;
    for (const sentAs of ["text/plain", "application/json"]) {
      const response = await upload(
        user.cookie,
        columnId,
        Buffer.from("{}"),
        pdfName(),
        {
          "content-type": sentAs,
        },
      );
      expect(response.statusCode).toBe(400);
      expect(errorOf(response)).toBe(rawBodyOnly);
    }
    expect(await filesOf(user)).toHaveLength(before);
  });

  it("refuses an upload from another site's page", async () => {
    const response = await upload(user.cookie, columnId, pdfOf(9), pdfName(), {
      origin: "https://another.example.test",
    });
    expect(response.statusCode).toBe(403);
  });

  it("takes a file for a column only drafted from those who see its draft", async () => {
    const maker = await editor();
    const response = await test.request(
      maker.cookie,
      "POST",
      "/api/people/columns",
      { name: unique(filesKind.name), type: "files", visibility: "general" },
      { publish: false },
    );
    const { field } = await ok<{ field: { id: string } }>(response, 201);
    const other = await editor();
    const refused = await upload(other.cookie, field.id, pdfOf(9), pdfName());
    expect(refused.statusCode).toBe(404);
    expect(errorOf(refused)).toBe(noField);
    expect(
      (await upload(maker.cookie, field.id, pdfOf(9), pdfName())).statusCode,
    ).toBe(201);
    await ok(
      await test.request(maker.cookie, "POST", "/api/unpublished/publish"),
    );
    expect(
      (await upload(other.cookie, field.id, pdfOf(9), pdfName())).statusCode,
    ).toBe(201);
  });

  it.each([
    ["a file it would take", () => pdfOf(9), pdfName],
    ["a file it would refuse", () => Buffer.alloc(0), () => "tool.exe"],
  ])(
    "answers another user's private column as an unknown one, with %s",
    async (_case, bytes, name) => {
      const { placed, called: theirs } = await onPrivatePage();
      const other = await editor();
      const response = await upload(
        other.cookie,
        placed.columnId,
        bytes(),
        name(),
      );
      const unknown = await upload(
        other.cookie,
        missingRecord,
        bytes(),
        name(),
      );
      expect([response.statusCode, response.body]).toEqual([
        unknown.statusCode,
        unknown.body,
      ]);
      expect(response.body).not.toContain(theirs);
    },
  );
});

describe("upload limits", () => {
  // Files the user uploaded today, stored straight in the database, each of the size given.
  async function uploadedAlready(
    user: TestUser,
    columnId: string,
    total: number,
    size: number,
  ): Promise<string[]> {
    const rows = await test.connection
      .insert(files)
      .values(
        Array.from({ length: total }, () => ({
          fieldId: columnId,
          name: "fictional-filler.pdf",
          type: "pdf" as const,
          size,
          uploadedBy: user.id,
          complete: true,
        })),
      )
      .returning({ id: files.id });
    return rows.map(({ id }) => id);
  }

  const countOf = async (user: TestUser) => {
    const [row] = await test.connection
      .select({ total: count() })
      .from(files)
      .where(eq(files.uploadedBy, user.id));
    return row?.total;
  };

  it("counts a failed upload toward the day's 500 files, and not one the limit refused", async () => {
    const user = await editor();
    const { id: columnId } = await column(user.cookie);
    const filler = await uploadedAlready(user, columnId, 499, 1);
    const failed = await upload(user.cookie, columnId, pdfOf(9), "chart.png");
    expect(failed.statusCode).toBe(400);
    const refused = await upload(user.cookie, columnId, pdfOf(9), pdfName());
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyToday);
    expect(await countOf(user)).toBe(500);
    await test.connection.delete(files).where(eq(files.id, String(filler[0])));
    expect(
      (await upload(user.cookie, columnId, pdfOf(9), pdfName())).statusCode,
    ).toBe(201);
  });

  it("refuses more than 500 MB in a day", async () => {
    const user = await editor();
    const { id: columnId } = await column(user.cookie);
    await uploadedAlready(user, columnId, 50, fileLimits.bytes);
    const refused = await upload(user.cookie, columnId, pdfOf(9), pdfName());
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused)).toBe(tooManyToday);
  });

  it("refuses a file once every file's room is taken", async () => {
    const filler = await editor();
    const { id: columnId } = await column(filler.cookie);
    const taken = await uploadedAlready(
      filler,
      columnId,
      512,
      fileLimits.bytes,
    );
    try {
      const user = await editor();
      const refused = await upload(user.cookie, columnId, pdfOf(9), pdfName());
      expect(refused.statusCode).toBe(409);
      expect(errorOf(refused)).toBe(noRoom);
      expect(await countOf(user)).toBe(0);
    } finally {
      await test.connection.delete(files).where(inArray(files.id, taken));
    }
  });

  it("refuses an 11th upload or download at once, until one ends", async () => {
    const user = await editor();
    const { placed } = await onPerson();
    const { id: columnId } = await column(user.cookie);
    const bodies = Array.from({ length: 10 }, () => new PassThrough());
    const pending = bodies.map((body) => {
      body.write(pdfOf(4096).subarray(0, 2048));
      return upload(user.cookie, columnId, body, pdfName(), {
        "content-length": "4096",
      });
    });
    await vi.waitFor(async () => {
      expect(await countOf(user)).toBe(10);
    });
    const refused = [
      await upload(user.cookie, columnId, pdfOf(9), pdfName()),
      await opened(user, placed),
    ];
    for (const response of refused) {
      expect(response.statusCode).toBe(409);
      expect(errorOf(response)).toBe(tooManyAtOnce);
    }
    for (const body of bodies) body.end(pdfOf(4096).subarray(2048));
    for (const response of await Promise.all(pending)) {
      expect(response.statusCode).toBe(201);
    }
    expect((await opened(user, placed)).statusCode).toBe(200);
  });
});

describe("the request log", () => {
  it("never holds a file's name", async () => {
    const { user, placed } = await onPerson();
    const name = `${unique("Fictional Secret Plan")}.pdf`;
    const file = await added(user, placed.columnId, name);
    await ok(await changePerson(user, placed, [file.id]));
    expect((await opened(user, { ...placed, file })).statusCode).toBe(200);
    await upload(
      user.cookie,
      placed.columnId,
      pdfOf(9),
      "Fictional Secret Tool.exe",
    );
    const logged = logLines.join("\n");
    expect(logged).toContain("/api/files/");
    for (const secret of ["Secret Plan", "Secret%20Plan", "Secret Tool"]) {
      expect(logged).not.toContain(secret);
    }
  });
});
