// SPDX-License-Identifier: Apache-2.0

// Wrong passwords at sign-in, counted in the database's table of sign-in limits, so the counts hold
// across restarts.

import { randomUUID } from "node:crypto";
import { type Database, rateLimits } from "@fathom/db";
import { eq } from "drizzle-orm";
import {
  type AttemptCounts,
  type CountedKey,
  countAttempts,
  giveBackAttempts,
  signInCountedKeys,
} from "./sign-in-limit-rules.ts";
import type { Transaction } from "./changes.ts";
import type { WrongSignInLimits } from "../config.ts";

// An attempt counted before its password is checked.
export interface CountedSignIn {
  keys: readonly CountedKey[];
  counted: AttemptCounts;
}

export interface SignInLimiter {
  // Undefined when the address, or the account from the address, has had too many wrong passwords.
  count(address: string, email: string): Promise<CountedSignIn | undefined>;
  giveBack(signIn: CountedSignIn): Promise<void>;
}

// Locks each key's row, making it first if need be. Keys always come in the same order, so two
// attempts at once wait for each other rather than deadlock.
async function lockCounts(
  transaction: Transaction,
  keys: readonly CountedKey[],
): Promise<AttemptCounts> {
  const rows = await transaction
    .insert(rateLimits)
    .values(
      keys.map(({ key }) => ({
        id: randomUUID(),
        key,
        count: 0,
        lastRequest: 0,
      })),
    )
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: { key: rateLimits.key },
    })
    .returning({
      key: rateLimits.key,
      count: rateLimits.count,
      windowStart: rateLimits.lastRequest,
    });
  return new Map(rows.map(({ key, ...count }) => [key, count]));
}

async function saveCounts(
  transaction: Transaction,
  counts: AttemptCounts,
): Promise<void> {
  for (const [key, { count, windowStart }] of counts) {
    await transaction
      .update(rateLimits)
      .set({ count, lastRequest: windowStart })
      .where(eq(rateLimits.key, key));
  }
}

export interface ErrorLog {
  error: (details: object, message: string) => void;
}

export function createSignInLimiter(
  database: Database,
  limits: WrongSignInLimits,
  log: ErrorLog,
  now: () => number = Date.now,
): SignInLimiter {
  return {
    count: (address, email) =>
      database.transaction(async (transaction) => {
        const keys = signInCountedKeys(address, email, limits);
        const counted = countAttempts(
          keys,
          await lockCounts(transaction, keys),
          now(),
        );
        if (counted === undefined) return undefined;
        await saveCounts(transaction, counted);
        return { keys, counted };
      }),
    // Comes after the session has started, so a failure is only logged, and the attempt stays
    // counted.
    giveBack: async ({ keys, counted }) => {
      try {
        await database.transaction(async (transaction) => {
          await saveCounts(
            transaction,
            giveBackAttempts(counted, await lockCounts(transaction, keys)),
          );
        });
      } catch (error) {
        log.error({ err: error }, "Could not give back a sign-in attempt");
      }
    },
  };
}
