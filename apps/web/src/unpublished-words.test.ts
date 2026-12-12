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
      "Nothing was submitted. 1 value was given up, since its column was removed.",
    );
  });

  it.each([
    [0, 0, 1, "Nothing was submitted. 1 change waits for another's draft."],
    [0, 0, 2, "Nothing was submitted. 2 changes wait for another's draft."],
    [2, 0, 1, "Submitted 2 changes. 1 waits for another's draft."],
    [
      1,
      1,
      2,
      "Submitted 1 change. 1 needs another role. 2 wait for another's draft.",
    ],
  ])(
    "says it submitted %i, left %i for another role and %i for another's draft",
    (total, left, waiting, words) => {
      expect(publishedWords({ total, left, waiting })).toBe(words);
    },
  );
});
