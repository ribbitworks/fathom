// SPDX-License-Identifier: Apache-2.0

// Tests for counting sign-in attempts when the database fails after a session has started.

import type { Database } from "@fathom/db";
import { describe, expect, it, vi } from "vitest";
import { productionLimits } from "../config.ts";
import { createSignInLimiter } from "./sign-in-limits.ts";

describe("createSignInLimiter", () => {
  it("logs a failure to give back an attempt, rather than failing the sign-in", async () => {
    const failure = new Error("fictional database failure");
    const database = {
      transaction: () => Promise.reject(failure),
    } as unknown as Database;
    const log = { error: vi.fn() };
    const limiter = createSignInLimiter(
      database,
      productionLimits.wrongSignInsPerMinute,
      log,
    );
    await limiter.giveBack({ keys: [], counted: new Map() });
    expect(log.error).toHaveBeenCalledWith(
      { err: failure },
      "Could not give back a sign-in attempt",
    );
  });
});
