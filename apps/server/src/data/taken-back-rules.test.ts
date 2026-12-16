// SPDX-License-Identifier: Apache-2.0

// Unit tests for which of a user's private changes they took back before submitting.

import { describe, expect, it } from "vitest";
import {
  partsOf,
  type SubmittedChange,
  takenBackAmong,
} from "./taken-back-rules.ts";

const day = "2019-03-01";

const removed = { action: "deleted" } as const;

const change = (
  id: number,
  oldValue: unknown,
  newValue: unknown,
  also: Partial<SubmittedChange> = {},
): SubmittedChange => ({
  id,
  recordType: "person",
  recordId: "kai",
  action: "changed",
  field: "startDate",
  oldValue,
  newValue,
  draft: true,
  held: true,
  givenUp: false,
  discards: false,
  ...also,
});

const yes = () => true;
const no = () => false;
const submitted = new Map([
  ["person kai", {}],
  ["person mo", {}],
]);

describe("the private changes taken back before submitting", () => {
  it.each<[string, SubmittedChange[], number[], boolean]>([
    ["leave out one still standing", [change(1, null, day)], [], true],
    [
      "hold a value set back, and its setting back",
      [change(1, null, day), change(2, day, null)],
      [1, 2],
      false,
    ],
    [
      "hold only what came between, where the field comes back part way",
      [change(1, null, day), change(2, day, "b"), change(3, "b", day)],
      [2, 3],
      true,
    ],
    [
      "leave out a value replaced by another",
      [change(1, null, day), change(2, day, "b")],
      [],
      true,
    ],
    [
      "hold a value set back before another was given",
      [change(1, null, day), change(2, day, null), change(3, null, "b")],
      [1, 2],
      true,
    ],
    [
      "judge each field alone",
      [
        change(1, null, day),
        change(2, null, day, { field: "endDate" }),
        change(3, day, null),
      ],
      [1, 3],
      false,
    ],
    [
      "judge each record alone",
      [change(1, null, day), change(2, day, null, { recordId: "mo" })],
      [],
      true,
    ],
    [
      "hold one made before the private change submitted began",
      [change(1, null, day, { held: false }), change(2, null, "b")],
      [1],
      true,
    ],
    ["hold one given up", [change(1, null, day, { givenUp: true })], [1], true],
    [
      "hold every field's before a discard of the submitted draft, which stands",
      [
        change(1, "submitted", day),
        change(2, null, "b", { field: "endDate" }),
        change(3, day, null, { discards: true }),
        change(4, "submitted", null, { discards: true }),
        change(5, null, "c"),
      ],
      [1, 2],
      true,
    ],
    [
      "hold every field's before the record's removal, which stands whole",
      [
        change(1, "a", "b"),
        change(2, null, day, { field: "endDate" }),
        change(3, "c", null, { field: "name" }),
        change(4, "b", null, removed),
        change(5, day, null, { ...removed, field: "endDate" }),
      ],
      [1, 2, 3],
      true,
    ],
    [
      "leave out a value a removal took, once the removal is undone",
      [
        change(1, "a", "b"),
        change(2, "b", null, removed),
        change(3, null, "b", { action: "created" }),
      ],
      [2, 3],
      true,
    ],
    [
      "hold a removal undone before the record was removed again",
      [
        change(1, "a", null, removed),
        change(2, null, "a", { action: "created" }),
        change(3, "a", null, removed),
      ],
      [1, 2],
      true,
    ],
    [
      "leave out a change saved live, whatever its record",
      [change(1, null, day, { draft: false, held: false })],
      [],
      true,
    ],
  ])("%s", (_, made, taken, changesField) => {
    expect([...takenBackAmong(made, submitted, () => changesField)]).toEqual(
      taken,
    );
  });

  it("hold every change to a record not submitted", () => {
    const made = [
      change(1, null, day),
      change(2, null, day, { recordId: "mo" }),
    ];
    const onlyMo = new Map([["person mo", {}]]);
    expect([...takenBackAmong(made, onlyMo, yes)]).toEqual([1]);
  });

  it("hold a value changed to the one someone else gave meanwhile", () => {
    const made = [change(1, null, day), change(2, day, "theirs")];
    expect([...takenBackAmong(made, submitted, no)]).toEqual([1, 2]);
  });

  it("leave out the last, where setting back changes what someone else gave meanwhile", () => {
    const made = [change(1, null, day), change(2, day, null)];
    expect([...takenBackAmong(made, submitted, yes)]).toEqual([1]);
  });
});

describe("a change set's parts, once some changes are taken back", () => {
  const plain = { id: 1, takesBackOwn: false };
  const other = { id: 2, takesBackOwn: false };
  const own = { id: 3, takesBackOwn: true };

  it.each([
    ["all submitted", [plain, other], [], [plain, other], []],
    ["none submitted", [plain, own], [1, 3], [], [plain, own]],
    ["some of each", [plain, other], [2], [plain], [other]],
    [
      "a discard's own changes kept with it",
      [plain, own],
      [3],
      [plain, own],
      [],
    ],
  ])("are %s", (_, saved, taken, standing, back) => {
    expect(partsOf(saved, new Set(taken))).toEqual({ standing, back });
  });
});
