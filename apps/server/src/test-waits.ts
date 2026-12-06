// SPDX-License-Identifier: Apache-2.0

// Makes a request wait on what a test's own transaction holds, for tests of changes made at once.

import type { Database } from "@fathom/db";
import { sql } from "drizzle-orm";
import type { Transaction } from "./data/changes.ts";

// A promise resolved from outside it.
function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

// Until a request to the test's database waits on a lock, failing if the request finishes first.
async function untilWaiting(
  connection: Database,
  finished: () => boolean,
): Promise<void> {
  for (;;) {
    const waiting = await connection.$count(
      sql`pg_stat_activity`,
      sql`datname = current_database() AND wait_event_type = 'Lock'`,
    );
    if (waiting > 0) return;
    if (finished()) throw new Error("The request finished without waiting");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

// A request made while a transaction holds what it needs, answered once a change made meanwhile
// is committed.
export async function madeMeanwhile<T>(
  connection: Database,
  hold: (transaction: Transaction) => Promise<unknown>,
  request: () => Promise<T>,
  change: (transaction: Transaction) => Promise<unknown>,
): Promise<T> {
  const held = deferred();
  const waits = deferred();
  const committed = connection.transaction(async (transaction) => {
    await hold(transaction);
    held.resolve();
    await waits.promise;
    await change(transaction);
  });
  await Promise.race([held.promise, committed]);
  let finished = false;
  const answer = request().finally(() => {
    finished = true;
  });
  // Answered below, once the change is committed.
  answer.catch(() => undefined);
  try {
    await untilWaiting(connection, () => finished);
  } finally {
    waits.resolve();
    await committed;
  }
  return answer;
}
