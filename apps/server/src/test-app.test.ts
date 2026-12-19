// SPDX-License-Identifier: Apache-2.0

// Tests of the test server's log, which keeps the errors the server logs for a failed test to show.

import { describe, expect, it } from "vitest";
import { keepingErrors } from "./test-app.ts";

const logLine = (level: number, msg: string) =>
  `${JSON.stringify({ level, msg })}\n`;

describe("the test server's log", () => {
  it("keeps the errors logged since a count, and passes every line on", () => {
    const written: string[] = [];
    const logged = keepingErrors({ write: (line) => written.push(line) });

    logged.logStream.write(logLine(50, "Earlier failure"));
    const before = logged.errorCount();
    logged.logStream.write(logLine(30, "Request completed"));
    logged.logStream.write(logLine(40, "Warned"));
    logged.logStream.write("Not a log line\n");
    logged.logStream.write(logLine(50, "Request failed"));
    logged.logStream.write(logLine(60, "Stopping"));

    expect(logged.errorsSince(before)).toEqual([
      JSON.stringify({ level: 50, msg: "Request failed" }),
      JSON.stringify({ level: 60, msg: "Stopping" }),
    ]);
    expect(written).toHaveLength(6);
  });
});
