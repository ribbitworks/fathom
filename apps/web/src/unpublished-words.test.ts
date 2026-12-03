// SPDX-License-Identifier: Apache-2.0

// Unit tests for what publishing did, in words.

import { describe, expect, it } from "vitest";
import { publishedWords } from "./unpublished-words.ts";

describe("what publishing did", () => {
  it("says nothing was published where all of it was given up", () => {
    expect(
      publishedWords({
        total: 0,
        left: 0,
        givenUp: [
          {
            recordType: "person",
            recordId: "kai",
            subject: "Kai Lindqvist",
            field: "value:band",
            columnRemoved: true,
          },
        ],
      }),
    ).toBe(
      "Nothing was published. 1 value was given up, since its column was removed.",
    );
  });
});
