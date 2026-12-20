// SPDX-License-Identifier: Apache-2.0

// Tests for storing files, against a migrated PostgreSQL server: bytes kept in pieces and read back
// whole, the room every file shares, clean-up keeping every file something names and giving up the
// rest, and what the space report counts.

import {
  drafts,
  features,
  fields,
  fieldValues,
  fileParts,
  files,
  people,
  plannedHires,
  privateChanges,
  privatePages,
  privateSetOf,
} from "@fathom/db";
import { type FileType, fileLimits, fileTypes } from "@fathom/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { cleanUpFiles, startFileCleanUp } from "./data/file-clean-up.ts";
import { readFileSpace } from "./data/file-space.ts";
import {
  giveUpFile,
  piecesMissing,
  readFileBytes,
  startFile,
  storeFileBytes,
  usedFileBytes,
} from "./data/files.ts";
import { lockDrafts } from "./data/drafts.ts";
import {
  builtInChoice,
  startTestApp,
  type TestApp,
  testPosition,
  unique,
} from "./test-app.ts";
import { pdfOf } from "./test-files.ts";
import { numberAndNote, storedPage } from "./test-private-pages.ts";

let test: TestApp;
let uploader: string;
let columnId: string;

const room = 1_000_000_000;

beforeAll(async () => {
  test = await startTestApp();
  uploader = (await test.signedIn("product-manager")).id;
  columnId = randomUUID();
  await test.connection.insert(fields).values({
    id: columnId,
    tableName: "features",
    name: unique("Fictional Attachments"),
    type: "files",
    visibility: "general",
    multiple: true,
  });
});

afterAll(async () => {
  await test.close();
});

function* chunksOf(bytes: Buffer, chunk: number) {
  for (let at = 0; at < bytes.length; at += chunk) {
    yield bytes.subarray(at, at + chunk);
  }
}

// A body arriving in chunks of the size given, as a request's does.
const arriving = (bytes: Buffer, chunk = 65_536): AsyncIterable<Buffer> =>
  Readable.from(chunksOf(bytes, chunk));

const started = (size: number, type: FileType = "pdf", storage = room) =>
  startFile(
    test.connection,
    {
      fieldId: columnId,
      name: "site-survey.pdf",
      type,
      size,
      uploadedBy: uploader,
    },
    storage,
  );

async function stored(bytes: Buffer, type: FileType = "pdf") {
  const id = await started(bytes.length, type);
  expect(
    await storeFileBytes(
      test.connection,
      id,
      { type, size: bytes.length },
      arriving(bytes),
    ),
  ).toBeUndefined();
  return id;
}

async function readBack(id: string) {
  const pieces: Buffer[] = [];
  for await (const piece of readFileBytes(test.connection, id))
    pieces.push(piece);
  return Buffer.concat(pieces);
}

const rowOf = async (id: string) =>
  (await test.connection.select().from(files).where(eq(files.id, id)))[0];

const piecesOf = (id: string) =>
  test.connection.$count(fileParts, eq(fileParts.fileId, id));

describe("storing a file", () => {
  it.each([
    ["of several pieces", fileLimits.partBytes * 2 + 7],
    ["of exactly one piece", fileLimits.partBytes],
    ["of a single byte", 1],
    ["of the largest size", fileLimits.bytes],
  ])("reads a file %s back as it went in", async (_case, size) => {
    const bytes = size === 1 ? Buffer.from("x") : pdfOf(size);
    const id = await stored(bytes, size === 1 ? "txt" : "pdf");
    expect((await readBack(id)).equals(bytes)).toBe(true);
    expect((await rowOf(id))?.complete).toBe(true);
  });

  it.each([
    ["isn't what its type says", "png", pdfOf(100), "not-its-type"],
    ["is longer than declared", "pdf", pdfOf(101), "not-its-size"],
    [
      "holds a null byte in a later piece of text",
      "txt",
      Buffer.concat([
        Buffer.alloc(fileLimits.partBytes, "a"),
        Buffer.from([0]),
      ]),
      "not-its-type",
    ],
  ] as const)(
    "gives up a file that %s",
    async (_case, type, bytes, problem) => {
      const declared = problem === "not-its-size" ? 100 : bytes.length;
      const id = await started(declared, type);
      expect(
        await storeFileBytes(
          test.connection,
          id,
          { type, size: declared },
          arriving(bytes),
        ),
      ).toBe(problem);
      expect((await rowOf(id))?.deletedAt).not.toBeNull();
      expect(await piecesOf(id)).toBe(0);
    },
  );

  it("gives up a file shorter than declared", async () => {
    const id = await started(200);
    expect(
      await storeFileBytes(
        test.connection,
        id,
        { type: "pdf", size: 200 },
        arriving(pdfOf(100)),
      ),
    ).toBe("not-its-size");
    expect(await piecesOf(id)).toBe(0);
  });

  it("leaves no pieces when the body stops part way", async () => {
    const id = await started(fileLimits.partBytes * 3);
    async function* cutOff() {
      yield* arriving(pdfOf(fileLimits.partBytes * 2));
      throw new Error("The connection is gone");
    }
    await expect(
      storeFileBytes(
        test.connection,
        id,
        { type: "pdf", size: fileLimits.partBytes * 3 },
        cutOff(),
      ),
    ).rejects.toThrow("The connection is gone");
    expect(await piecesOf(id)).toBe(0);
  });

  it("gives up a file clean-up gave up while it was arriving", async () => {
    const id = await started(100);
    await test.connection
      .update(files)
      .set({ deletedAt: sql`now()` })
      .where(eq(files.id, id));
    expect(
      await storeFileBytes(
        test.connection,
        id,
        { type: "pdf", size: 100 },
        arriving(pdfOf(100)),
      ),
    ).toBe("given-up");
    expect((await rowOf(id))?.complete).toBe(false);
    expect(await piecesOf(id)).toBe(0);
  });

  it("fails to read a file once a piece is missing", async () => {
    const id = await stored(pdfOf(fileLimits.partBytes * 2));
    await test.connection
      .delete(fileParts)
      .where(and(eq(fileParts.fileId, id), eq(fileParts.part, 1)));
    await expect(readBack(id)).rejects.toThrow(piecesMissing);
  });
});

// The database keeps its own copy of the limits, since it can't read the shared rules.
describe("the database's limits", () => {
  it.each(Object.keys(fileTypes) as FileType[])(
    "takes a file of type %s",
    async (type) => {
      expect(await started(1, type)).toBeTruthy();
    },
  );

  it("refuses a file a byte larger than the largest", async () => {
    await expect(started(fileLimits.bytes + 1)).rejects.toThrow();
  });
});

describe("the room every file shares", () => {
  it("allows a file that fits, refuses one that doesn't, and counts no file refused", async () => {
    const used = await usedFileBytes(test.connection);
    expect(await started(100, "pdf", used + 100)).toBeTruthy();
    const before = await usedFileBytes(test.connection);
    await expect(started(100, "pdf", before + 99)).rejects.toThrow(
      "Fathom has no room for more files.",
    );
    expect(await usedFileBytes(test.connection)).toBe(before);
  });

  it("never lets two uploads at once both take the last of the room", async () => {
    const used = await usedFileBytes(test.connection);
    const results = await Promise.allSettled([
      started(100, "pdf", used + 150),
      started(100, "pdf", used + 150),
    ]);
    expect(
      results.filter(({ status }) => status === "fulfilled").length,
    ).toBeLessThan(2);
  });

  it("counts no file given up", async () => {
    const id = await started(100);
    const before = await usedFileBytes(test.connection);
    await giveUpFile(test.connection, id);
    expect(await usedFileBytes(test.connection)).toBe(before - 100);
  });
});

// A complete file, uploaded the time ago given, as a value or nothing names it.
async function fileFrom(ago = "2 days", complete = true) {
  const id = await stored(pdfOf(10));
  await test.connection
    .update(files)
    .set({ complete, uploadedAt: sql`now() - ${ago}::interval` })
    .where(eq(files.id, id));
  return id;
}

const named = (id: string) => ({ [columnId]: { files: [{ id }] } });

const isGivenUp = async (id: string) => {
  const row = await rowOf(id);
  return row === undefined || row.deletedAt !== null;
};

async function aFeature() {
  const [feature] = await test.connection
    .insert(features)
    .values({
      name: unique("Fictional Feature"),
      statusId: await builtInChoice(
        test.connection,
        "feature-statuses",
        "planned",
      ),
    })
    .returning({ id: features.id });
  return String(feature?.id);
}

describe("cleaning up files", () => {
  it("gives up a file nothing names, deleting its bytes and its row", async () => {
    const id = await fileFrom();
    await cleanUpFiles(test.connection);
    expect(await rowOf(id)).toBeUndefined();
    expect(await piecesOf(id)).toBe(0);
  });

  it("keeps an upload under a day old, waiting for its save", async () => {
    const id = await fileFrom("23 hours");
    await cleanUpFiles(test.connection);
    expect(await isGivenUp(id)).toBe(false);
  });

  it("gives up an upload unfinished for an hour, and not before", async () => {
    const old = await fileFrom("61 minutes", false);
    const recent = await fileFrom("59 minutes", false);
    await cleanUpFiles(test.connection);
    expect(await isGivenUp(old)).toBe(true);
    expect(await isGivenUp(recent)).toBe(false);
  });

  it("keeps the row of an upload given up under a day ago, for its uploader's day of uploads", async () => {
    const id = await fileFrom("61 minutes", false);
    await cleanUpFiles(test.connection);
    expect(await rowOf(id)).toMatchObject({
      deletedAt: expect.any(Date) as unknown,
    });
    expect(await piecesOf(id)).toBe(0);
  });

  it("keeps a file a live value names", async () => {
    const id = await fileFrom();
    await test.connection
      .insert(fieldValues)
      .values({ fieldId: columnId, featureId: await aFeature(), fileId: id });
    await cleanUpFiles(test.connection);
    expect(await isGivenUp(id)).toBe(false);
  });

  it("keeps a file a draft names", async () => {
    const id = await fileFrom();
    await test.connection.insert(drafts).values({
      recordType: "feature",
      recordId: randomUUID(),
      action: "updated",
      fields: named(id),
    });
    await cleanUpFiles(test.connection);
    expect(await isGivenUp(id)).toBe(false);
  });

  it.each(["fields", "startedFrom"] as const)(
    "keeps a file a private change names in its %s",
    async (where) => {
      const id = await fileFrom();
      await test.connection.insert(privateChanges).values({
        recordType: "feature",
        recordId: randomUUID(),
        userId: uploader,
        setId: await privateSetOf(test.connection, uploader),
        action: "updated",
        [where]: named(id),
      });
      await cleanUpFiles(test.connection);
      expect(await isGivenUp(id)).toBe(false);
    },
  );

  it("gives up the bytes of a file only a filled planned hire names, keeping its row for the value", async () => {
    // Given
    const id = await fileFrom();
    const personId = randomUUID();
    await test.connection.insert(people).values({
      id: personId,
      preferredName: unique("Fictional Filler"),
      employeeId: unique("E-FILES"),
      startDate: "2020-01-01",
    });
    const hireId = randomUUID();
    await test.connection.insert(plannedHires).values({
      id: hireId,
      requisition: unique("REQ-FILES"),
      positionId: testPosition,
      stateId: await builtInChoice(test.connection, "hiring-states", "hired"),
      filledBy: personId,
    });
    const peopleColumn = randomUUID();
    await test.connection.insert(fields).values({
      id: peopleColumn,
      tableName: "people",
      name: unique("Fictional Documents"),
      type: "files",
      visibility: "confidential",
      multiple: true,
    });
    await test.connection
      .insert(fieldValues)
      .values({ fieldId: peopleColumn, plannedHireId: hireId, fileId: id });
    // When
    await cleanUpFiles(test.connection);
    // Then
    expect((await rowOf(id))?.deletedAt).not.toBeNull();
    expect(await piecesOf(id)).toBe(0);
  });

  it("waits for a draft being saved, and keeps the file it names", async () => {
    // Given a save holding the drafts' lock
    const id = await fileFrom();
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let locked: () => void = () => undefined;
    const isLocked = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const saving = test.connection.transaction(async (transaction) => {
      await lockDrafts(transaction);
      locked();
      await held;
      await transaction.insert(drafts).values({
        recordType: "feature",
        recordId: randomUUID(),
        action: "updated",
        fields: named(id),
      });
    });
    await isLocked;
    // When clean-up starts before the save ends
    const cleaning = cleanUpFiles(test.connection);
    release();
    await saving;
    await cleaning;
    // Then
    expect(await isGivenUp(id)).toBe(false);
  });

  it("skips a file a save on a private page has locked, and looks again next time", async () => {
    // Given
    const id = await fileFrom();
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let locked: () => void = () => undefined;
    const isLocked = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const saving = test.connection.transaction(async (transaction) => {
      await transaction
        .select()
        .from(files)
        .where(eq(files.id, id))
        .for("update");
      locked();
      await held;
    });
    await isLocked;
    // When
    await cleanUpFiles(test.connection);
    // Then
    expect(await isGivenUp(id)).toBe(false);
    release();
    await saving;
    await cleanUpFiles(test.connection);
    expect(await isGivenUp(id)).toBe(true);
  });
});

describe("cleaning up while the server runs", () => {
  const quietLog = () => ({ warn: vi.fn(), error: vi.fn() });

  beforeEach(async () => {
    await cleanUpFiles(test.connection);
  });

  it("warns once a day, with only the room used and left, while files take most of their room", async () => {
    // Given
    await stored(pdfOf(10));
    const used = await usedFileBytes(test.connection);
    const log = quietLog();
    let now = 0;
    // When it runs on, then a day passes
    const running = startFileCleanUp(test.connection, used, log, {
      every: 5,
      now: () => now,
    });
    await vi.waitFor(() => {
      expect(log.warn).toHaveBeenCalledTimes(1);
    });
    now = 24 * 3_600_000;
    await vi.waitFor(() => {
      expect(log.warn).toHaveBeenCalledTimes(2);
    });
    await running.stop();
    // Then
    expect(log.warn).toHaveBeenCalledTimes(2);
    expect(log.warn).toHaveBeenLastCalledWith(
      { usedBytes: used, leftBytes: 0 },
      "Files are nearly out of room",
    );
  });

  it("says nothing while there is room, and logs a failure without stopping", async () => {
    const log = quietLog();
    const quiet = startFileCleanUp(test.connection, room, log);
    await quiet.stop();
    expect(log.warn).not.toHaveBeenCalled();
    const failing = startFileCleanUp(
      { transaction: () => Promise.reject(new Error("Down")) } as never,
      room,
      log,
    );
    await failing.stop();
    expect(log.error).toHaveBeenCalledWith(
      { err: new Error("Down") },
      "Cleaning up files failed",
    );
  });
});

describe("what uses the room for files", () => {
  it("counts private pages as one table, and leaves their files out of each person's total", async () => {
    // Given
    const before = await readFileSpace(test.connection);
    const privateColumn = randomUUID();
    const { pageId } = await storedPage(
      test.connection,
      uploader,
      numberAndNote,
    );
    await test.connection.insert(fields).values({
      id: privateColumn,
      tableName: "private",
      pageId,
      name: unique("Fictional Private Files"),
      type: "files",
      visibility: "general",
      multiple: true,
    });
    const id = await stored(pdfOf(2_000_000));
    await test.connection
      .update(files)
      .set({ fieldId: privateColumn })
      .where(eq(files.id, id));
    await test.connection.insert(drafts).values({
      recordType: "feature",
      recordId: randomUUID(),
      action: "updated",
      fields: named(id),
    });
    // When
    const after = await readFileSpace(test.connection);
    // Then
    const privateBytes = (space: typeof after) =>
      space.byTable.find(({ table }) => table === "private")?.bytes ?? 0;
    expect(privateBytes(after) - privateBytes(before)).toBe(2_000_000);
    expect(after.byPerson).toEqual(before.byPerson);
    expect(after.usedBytes - before.usedBytes).toBe(2_000_000);
    // And once the page is removed
    await test.connection
      .delete(privatePages)
      .where(eq(privatePages.id, pageId));
    expect((await readFileSpace(test.connection)).byPerson).toEqual(
      before.byPerson,
    );
  });

  it("counts a person's files that a shared table names now", async () => {
    const before = await readFileSpace(test.connection);
    const id = await stored(pdfOf(1_000_000));
    await test.connection
      .insert(fieldValues)
      .values({ fieldId: columnId, featureId: await aFeature(), fileId: id });
    const after = await readFileSpace(test.connection);
    const total = (space: typeof after) =>
      space.byPerson.reduce((sum, { bytes }) => sum + bytes, 0);
    expect(total(after) - total(before)).toBe(1_000_000);
    expect(
      after.byTable.find(({ table }) => table === "features")?.bytes,
    ).toBeGreaterThanOrEqual(1_000_000);
  });

  it("puts files of a column removed, or not yet approved, on a line of their own", async () => {
    const id = await stored(pdfOf(10));
    await test.connection
      .update(files)
      .set({ fieldId: randomUUID() })
      .where(eq(files.id, id));
    const space = await readFileSpace(test.connection);
    expect(space.byTable.some(({ table }) => table === null)).toBe(true);
    await test.connection.delete(files).where(inArray(files.id, [id]));
  });
});
