// SPDX-License-Identifier: Apache-2.0

// Locks on names rather than rows, held until the transaction ends, for work that has no one row
// to lock, such as checking a name is free before saving it.

import { sql } from "drizzle-orm";
import type { Database } from "./client.ts";

// Takes the lock on the name, alone or shared with others taking it shared, waiting until it's free.
export async function lockNamed(
  transaction: Pick<Database, "execute">,
  name: string,
  mode: "alone" | "shared" = "alone",
): Promise<void> {
  const key = sql`hashtextextended(${`fathom.${name}`}, 0)`;
  await transaction.execute(
    mode === "shared"
      ? sql`SELECT pg_advisory_xact_lock_shared(${key})`
      : sql`SELECT pg_advisory_xact_lock(${key})`,
  );
}
