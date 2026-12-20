// SPDX-License-Identifier: Apache-2.0

// Storing a file's bytes in pieces as they arrive, checked against its type and declared size, and
// reading them back one piece at a time. Part of the data access layer.

import { type Database, fileParts, files } from "@fathom/db";
import { fileLimits, type FileType, pieceFitsType } from "@fathom/shared";
import { and, asc, count, desc, eq, gt, isNull, sql, sum } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { ConflictError } from "../errors.ts";

export interface NewFile {
  fieldId: string;
  name: string;
  type: FileType;
  // As declared when the upload begins.
  size: number;
  uploadedBy: string;
}

export const noRoom = "Fathom has no room for more files.";

export const tooManyToday = "Too many files added today";

// What a user uploaded in the last day, by when each upload began, failed ones included.
async function uploadedToday(database: Database, userId: string) {
  const totals = await database
    .select({
      bytes: sql<number>`coalesce(sum(${files.size}), 0)`.mapWith(Number),
      files: count(),
    })
    .from(files)
    .where(
      and(
        eq(files.uploadedBy, userId),
        gt(files.uploadedAt, sql`now() - interval '1 day'`),
      ),
    );
  // An aggregate always gives one row.
  return totals.reduce(
    (all, row) => ({
      bytes: all.bytes + row.bytes,
      files: all.files + row.files,
    }),
    { bytes: 0, files: 0 },
  );
}

// Newest upload first, then by identifier, the order a cell's files are read and saved in, so a
// value saved again unchanged compares equal.
export const fileOrder = [desc(files.uploadedAt), asc(files.id)] as const;

// The room the files not given up take, in bytes.
export async function usedFileBytes(database: Database): Promise<number> {
  const [row] = await database
    .select({ used: sum(files.size).mapWith(Number) })
    .from(files)
    .where(isNull(files.deletedAt));
  return row?.used ?? 0;
}

// Starts a file's upload, refused where its declared size would take more room than every file
// shares, or more than its uploader may add in a day. Its row is saved before either is counted, so
// uploads at once can't all slip under a limit; two at the very limit may both be refused. A refused
// upload's row goes at once, so it counts toward nothing.
export async function startFile(
  database: Database,
  file: NewFile,
  storageBytes: number,
): Promise<string> {
  const id = randomUUID();
  await database.insert(files).values({ ...file, id });
  const today = await uploadedToday(database, file.uploadedBy);
  const refusal =
    today.bytes > fileLimits.bytesPerDay || today.files > fileLimits.filesPerDay
      ? tooManyToday
      : (await usedFileBytes(database)) > storageBytes
        ? noRoom
        : undefined;
  if (refusal !== undefined) {
    await database.delete(files).where(eq(files.id, id));
    throw new ConflictError(refusal);
  }
  return id;
}

// Why the bytes that came were not kept: they don't match the file's type or declared size, or
// clean-up gave the file up while it was still arriving.
export type StoreProblem = "not-its-type" | "not-its-size" | "given-up";

// Gives up a file whose upload failed: its pieces go at once, and its row stays until clean-up.
export async function giveUpFile(database: Database, id: string) {
  await database
    .update(files)
    .set({ deletedAt: sql`now()` })
    .where(eq(files.id, id));
  await database.delete(fileParts).where(eq(fileParts.fileId, id));
}

// The bytes as they arrive, in pieces of the stored size, the last one shorter.
async function* inPieces(
  body: AsyncIterable<Uint8Array>,
): AsyncGenerator<Buffer> {
  let held: Uint8Array[] = [];
  let heldBytes = 0;
  for await (const chunk of body) {
    held.push(chunk);
    heldBytes += chunk.length;
    if (heldBytes < fileLimits.partBytes) continue;
    let joined = Buffer.concat(held, heldBytes);
    while (joined.length >= fileLimits.partBytes) {
      yield joined.subarray(0, fileLimits.partBytes);
      joined = joined.subarray(fileLimits.partBytes);
    }
    held = [joined];
    heldBytes = joined.length;
  }
  if (heldBytes > 0) yield Buffer.concat(held, heldBytes);
}

// Stores a started file's bytes as they arrive, checking its first bytes against its type, each
// piece of text for a null byte, and that it is exactly its declared size, and marks it complete.
// A file refused, or whose body stops early, is given up.
export async function storeFileBytes(
  database: Database,
  id: string,
  { type, size }: Pick<NewFile, "type" | "size">,
  body: AsyncIterable<Uint8Array>,
): Promise<StoreProblem | undefined> {
  let stored = 0;
  let part = 0;
  const refused = async (problem: StoreProblem) => {
    await giveUpFile(database, id);
    return problem;
  };
  try {
    for await (const piece of inPieces(body)) {
      stored += piece.length;
      if (stored > size) return await refused("not-its-size");
      if (!pieceFitsType(type, piece, part === 0)) {
        return await refused("not-its-type");
      }
      await database
        .insert(fileParts)
        .values({ fileId: id, part, bytes: Buffer.from(piece) });
      part += 1;
    }
  } catch (error) {
    // The body's own failure is the one reported; a file not given up here is after an hour.
    await Promise.allSettled([giveUpFile(database, id)]);
    throw error;
  }
  if (stored !== size) return refused("not-its-size");
  const completed = await database
    .update(files)
    .set({ complete: true })
    .where(and(eq(files.id, id), isNull(files.deletedAt)))
    .returning({ id: files.id });
  return completed.length === 0 ? refused("given-up") : undefined;
}

export const piecesMissing = "A file's pieces are missing";

// A complete file's bytes, a piece at a time, so a large file is never held whole. A file whose
// pieces don't add up to its size fails once they run out, so it is never taken as whole.
export async function* readFileBytes(
  database: Database,
  id: string,
): AsyncGenerator<Buffer> {
  const [file] = await database
    .select({ size: files.size })
    .from(files)
    .where(eq(files.id, id));
  let read = 0;
  for (let part = 0; ; part += 1) {
    const [piece] = await database
      .select({ bytes: fileParts.bytes })
      .from(fileParts)
      .where(and(eq(fileParts.fileId, id), eq(fileParts.part, part)));
    if (piece === undefined) break;
    read += piece.bytes.length;
    yield piece.bytes;
  }
  if (read !== file?.size) throw new Error(piecesMissing);
}
