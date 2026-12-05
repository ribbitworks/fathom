// SPDX-License-Identifier: Apache-2.0

// Clean-up of files nothing names, and the log's warning when files are nearly out of room. Part of
// the data access layer.

import { type Database, fieldValues, fileParts, files } from "@fathom/db";
import {
  and,
  eq,
  exists,
  inArray,
  isNotNull,
  lt,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { lockDrafts } from "./drafts.ts";
import { usedFileBytes } from "./files.ts";
import { namedFiles } from "./named-files.ts";

// An upload waits this long for the save that names it, and an unfinished one this long to end.
const kept = { unnamed: "1 day", unfinished: "1 hour" } as const;

// Gives up the files nothing names, then deletes their pieces and, where no value still refers to
// them, their rows, and returns how many it gave up.
export async function cleanUpFiles(database: Database): Promise<number> {
  const givenUp = await database.transaction(async (transaction) => {
    // No draft can start naming a file while clean-up decides.
    await lockDrafts(transaction);
    // A row a save on a private page has locked is skipped, so clean-up never waits on one while
    // holding the drafts' lock; it is looked at again next time.
    const candidates = await transaction.execute<{ id: string }>(sql`
      SELECT ${files.id} AS id FROM ${files}
      WHERE ${files.deletedAt} IS NULL
        AND ((${files.complete} AND ${files.uploadedAt} < now() - ${kept.unnamed}::interval)
          OR (NOT ${files.complete} AND ${files.uploadedAt} < now() - ${kept.unfinished}::interval))
        AND ${files.id} NOT IN (${namedFiles})
      FOR UPDATE SKIP LOCKED`);
    const ids = candidates.rows.map(({ id }) => id);
    if (ids.length === 0) return 0;
    // Looked at again once locked, since a save may have named one before it was.
    const marked = await transaction.execute(sql`
      UPDATE ${files} SET deleted_at = now()
      WHERE ${inArray(files.id, ids)} AND ${files.id} NOT IN (${namedFiles})
      RETURNING ${files.id}`);
    return marked.rows.length;
  });
  await deleteGivenUp(database);
  return givenUp;
}

// Deletes the pieces of every file given up, one file at a time so no draft waits for it, and its
// row once no value refers to it and it is a day old, as its uploader's day of uploads counts it
// till then. A row a filled planned hire still names, with no pieces left, is passed over.
async function deleteGivenUp(database: Database) {
  const valueNames = database
    .select({ id: fieldValues.id })
    .from(fieldValues)
    .where(eq(fieldValues.fileId, files.id));
  const dayOld = lt(files.uploadedAt, sql`now() - interval '1 day'`);
  const givenUp = await database
    .select({ id: files.id })
    .from(files)
    .where(
      and(
        isNotNull(files.deletedAt),
        or(
          exists(
            database
              .select({ part: fileParts.part })
              .from(fileParts)
              .where(eq(fileParts.fileId, files.id)),
          ),
          and(notExists(valueNames), dayOld),
        ),
      ),
    );
  for (const { id } of givenUp) {
    await database.delete(fileParts).where(eq(fileParts.fileId, id));
    await database
      .delete(files)
      .where(
        and(
          eq(files.id, id),
          dayOld,
          notExists(
            database
              .select({ id: fieldValues.id })
              .from(fieldValues)
              .where(eq(fieldValues.fileId, id)),
          ),
        ),
      );
  }
}

// The share of the room for files past which the log warns each day.
const nearlyFull = 0.8;

const hour = 3_600_000;
const day = 24 * hour;

export interface FileCleanUpLog {
  warn(
    details: { usedBytes: number; leftBytes: number },
    message: string,
  ): void;
  error(details: { err: unknown }, message: string): void;
}

export interface FileCleanUp {
  // Stops the timer, once any clean-up under way has ended.
  stop(): Promise<void>;
}

// Runs clean-up at once and then hourly, warning in the log, holding only the room used and left,
// at most once a day while the files take more than most of their room.
export function startFileCleanUp(
  database: Database,
  storageBytes: number,
  log: FileCleanUpLog,
  { every = hour, now = Date.now }: { every?: number; now?: () => number } = {},
): FileCleanUp {
  let lastWarned: number | undefined;
  let running: Promise<void> = Promise.resolve();
  const run = async () => {
    try {
      await cleanUpFiles(database);
      const usedBytes = await usedFileBytes(database);
      const warnedToday = lastWarned !== undefined && now() - lastWarned < day;
      if (usedBytes > storageBytes * nearlyFull && !warnedToday) {
        lastWarned = now();
        log.warn(
          { usedBytes, leftBytes: Math.max(storageBytes - usedBytes, 0) },
          "Files are nearly out of room",
        );
      }
    } catch (error) {
      log.error({ err: error }, "Cleaning up files failed");
    }
  };
  running = run();
  const timer = setInterval(() => {
    running = running.then(run);
  }, every);
  return {
    stop: async () => {
      clearInterval(timer);
      await running;
    },
  };
}
