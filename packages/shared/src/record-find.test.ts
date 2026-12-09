// SPDX-License-Identifier: Apache-2.0

// Tests for what typing after # finds among the records a writer may link: one kind's records by a
// key's start, or every kind's by a word of their name, in the order offered.

import { describe, expect, it } from "vitest";
import { type RecordToLink, recordsFound } from "./record-find.ts";

const record = (
  kind: RecordToLink["kind"],
  keyNumber: number,
  name: string,
): RecordToLink => ({ kind, keyNumber, name });

const records = [
  record("feature", 12, "Report Builder"),
  record("feature", 2, "Échelle"),
  record("feature", 1, "alpha"),
  record("release", 1, "Harbor 1"),
  record("hire", 3, "Report Writer"),
];

const found = (typed: string) =>
  recordsFound(records, typed).map(
    ({ kind, keyNumber }) => `${kind}-${String(keyNumber)}`,
  );

describe("what typing after # finds", () => {
  it.each(["", "#", "  "])("finds nothing for %j", (typed) => {
    expect(found(typed)).toEqual([]);
  });

  it.each([
    ["feature-1", ["feature-1", "feature-12"]],
    ["#FEATURE-", ["feature-1", "feature-2", "feature-12"]],
    ["feature-12", ["feature-12"]],
    ["Release-1", ["release-1"]],
    ["hire-4", []],
  ])(
    "finds %j by a key's start, of its kind alone, by number",
    (typed, keys) => {
      expect(found(typed)).toEqual(keys);
    },
  );

  it.each([
    ["rep", ["feature-12", "hire-3"]],
    ["report bu", ["feature-12"]],
    ["writer", ["hire-3"]],
    ["port", []],
    ["feature", []],
    ["team-2", []],
  ])("finds %j by a name's words", (typed, keys) => {
    expect(found(typed)).toEqual(keys);
  });

  it("offers a name's records in name order, ignoring letter case and accents", () => {
    const named = [
      record("feature", 1, "x alpha"),
      record("feature", 2, "x Échelle"),
      record("feature", 3, "x beta"),
    ];
    expect(recordsFound(named, "x").map(({ name }) => name)).toEqual([
      "x alpha",
      "x beta",
      "x Échelle",
    ]);
  });

  it("offers at most 10 records", () => {
    const many = Array.from({ length: 12 }, (_, at) =>
      record("feature", at + 1, `Fictional ${String(at)}`),
    );
    expect(recordsFound(many, "fictional")).toHaveLength(10);
  });
});
