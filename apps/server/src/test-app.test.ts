// SPDX-License-Identifier: Apache-2.0

// Tests of the test server's log, which keeps the errors the server logs for a failed test to show.

import { describe, expect, it } from "vitest";
import { keepingErrors } from "./test-app.ts";

const line = (level: number, msg: string) =>
  `${JSON.stringify({ level, msg })}\n`;

describe("the test server's log", () => {
  it("keeps the errors logged since a count, and passes every line on", () => {
    const written: string[] = [];
    const logged = keepingErrors({ write: (one) => written.push(one) });

    logged.logStream.write(line(50, "Earlier failure"));
    const before = logged.errorCount();
    logged.logStream.write(line(30, "Request completed"));
    logged.logStream.write(line(40, "Warned"));
    logged.logStream.write(line(50, "Request failed"));

    expect(logged.errorsSince(before)).toEqual([
      JSON.stringify({ level: 50, msg: "Request failed" }),
    ]);
    expect(written).toHaveLength(4);
  });
});
