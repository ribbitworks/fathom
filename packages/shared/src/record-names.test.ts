// SPDX-License-Identifier: Apache-2.0

// Tests for asking the names of the records keys name: which keys may be asked, and how many.

import { describe, expect, it } from "vitest";
import { mostNamedKeys, namedRecordsRequestSchema } from "./record-names.ts";

const messages = (keys: unknown) => {
  const parsed = namedRecordsRequestSchema.safeParse({ keys });
  return parsed.success
    ? []
    : parsed.error.issues.map(({ message }) => message);
};

describe("asking records' names", () => {
  it("reads each key in any letter case, with or without its #", () => {
    expect(
      namedRecordsRequestSchema.parse({ keys: ["#FEATURE-9", "row-4x9t"] }),
    ).toEqual({
      keys: [
        { kind: "feature", keyNumber: 9 },
        { kind: "row", code: "4X9T" },
      ],
    });
  });

  it(`takes ${String(mostNamedKeys)} keys, and refuses more`, () => {
    const keys = Array.from({ length: mostNamedKeys }, () => "FEATURE-1");
    expect(messages(keys)).toEqual([]);
    expect(messages([...keys, "FEATURE-1"])).toEqual([
      `Ask for at most ${String(mostNamedKeys)} keys at once.`,
    ]);
  });

  it.each(["not a key", "FEATURE-0", "#".repeat(41)])(
    "refuses %j, which isn't a key",
    (key) => {
      expect(messages([key])).not.toEqual([]);
    },
  );
});
