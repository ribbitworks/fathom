// SPDX-License-Identifier: Apache-2.0

// Unit tests for which of a user's private changes they took back before submitting.

import { describe, expect, it } from "vitest";
import {
  type Effect,
  partsOf,
  type SubmittedChange,
  takenBackAmong,
} from "./taken-back-rules.ts";

const day = "2019-03-01";

const removed = { action: "deleted" } as const;
const readded = { action: "created" } as const;

// Each change is in a change set of its own, numbered as it is, unless it says otherwise.
const change = (
  id: number,
  oldValue: unknown,
  newValue: unknown,
  also: Partial<SubmittedChange> = {},
): SubmittedChange => ({
  id,
  changeSetId: String(id),
  undoes: null,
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
  noValue: false,
  ...also,
});

const effect = (oldValue: unknown, newValue: unknown): Effect => ({
  oldValue,
  newValue,
  tier: "personal",
  peopleDays: null,
});

const submitted = new Map([
  ["person kai", {}],
  ["person mo", {}],
]);

// What submitting does to each field, none for a field it leaves as everyone sees it.
type Effects = Record<string, Effect>;

const judged = (
  made: SubmittedChange[],
  effects: Effects,
  going: ReadonlyMap<string, object> = submitted,
) => {
  const byField = new Map(Object.entries(effects));
  const { taken, restated } = takenBackAmong(made, going, (_, field) =>
    byField.get(field),
  );
  return { taken: [...taken], restated: [...restated] };
};

describe("the private changes taken back before submitting", () => {
  it.each<[string, SubmittedChange[], Effects, number[]]>([
    [
      "leave out one still standing",
      [change(1, null, day)],
      { startDate: effect(null, day) },
      [],
    ],
    [
      "hold a value set back, and its setting back",
      [change(1, null, day), change(2, day, null)],
      {},
      [1, 2],
    ],
    [
      "hold only what came between, where the field comes back part way",
      [change(1, null, day), change(2, day, "b"), change(3, "b", day)],
      { startDate: effect(null, day) },
      [2, 3],
    ],
    [
      "leave out a value replaced by another",
      [change(1, null, day), change(2, day, "b")],
      { startDate: effect(null, "b") },
      [],
    ],
    [
      "hold a value set back before another was given",
      [change(1, null, day), change(2, day, null), change(3, null, "b")],
      { startDate: effect(null, "b") },
      [1, 2],
    ],
    [
      "judge each field alone",
      [
        change(1, null, day),
        change(2, null, day, { field: "endDate" }),
        change(3, day, null),
      ],
      { endDate: effect(null, day) },
      [1, 3],
    ],
    [
      "judge each record alone",
      [change(1, null, day), change(2, null, day, { recordId: "mo" })],
      { startDate: effect(null, day) },
      [],
    ],
    [
      "hold one made before the private change submitted began",
      [change(1, null, day, { held: false }), change(2, null, "b")],
      { startDate: effect(null, "b") },
      [1],
    ],
    [
      "hold one given up, though its field changes again",
      [change(1, null, day, { givenUp: true }), change(2, "theirs", "b")],
      { startDate: effect("theirs", "b") },
      [1],
    ],
    [
      "hold an undone one and its undo",
      [
        change(1, null, day),
        change(2, day, null, { undoes: "1" }),
        change(3, null, "b"),
      ],
      { startDate: effect(null, "b") },
      [1, 2],
    ],
    [
      "hold an undo and its own undo, leaving what they left",
      [
        change(1, null, day),
        change(2, day, null, { undoes: "1" }),
        change(3, null, day, { undoes: "2" }),
      ],
      { startDate: effect(null, day) },
      [2, 3],
    ],
    [
      "leave out the undo of one already submitted",
      [change(2, day, null, { undoes: "1" })],
      { startDate: effect(day, null) },
      [],
    ],
    [
      "hold one undone, redone and left as someone else's",
      [
        change(1, null, day),
        change(2, day, null, { undoes: "1" }),
        change(3, null, day, { undoes: "2" }),
      ],
      {},
      [1, 2, 3],
    ],
    [
      "hold every field's before a discard of the submitted draft, which stands",
      [
        change(1, "submitted", day),
        change(2, null, "b", { field: "endDate" }),
        change(3, day, null, { discards: true }),
        change(4, "submitted", null, { discards: true }),
        change(5, null, "c"),
      ],
      { startDate: effect("submitted", "c") },
      [1, 2],
    ],
    [
      "leave out the value submitted before given again after its discard",
      [
        change(1, "submitted", null, { discards: true }),
        change(2, null, "submitted"),
      ],
      {},
      [],
    ],
    [
      "hold a discard given up, with its undo",
      [
        change(1, "submitted", null, { discards: true, givenUp: true }),
        change(2, null, "submitted", { undoes: "1" }),
      ],
      {},
      [1, 2],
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
      {},
      [1, 2, 3],
    ],
    [
      "leave out a value a removal took, once the removal is undone",
      [
        change(1, "a", "b"),
        change(2, "b", null, removed),
        change(3, null, "b", { ...readded, undoes: "2" }),
      ],
      { startDate: effect("a", "b") },
      [2, 3],
    ],
    [
      "hold a removal undone before the record was removed again",
      [
        change(1, "a", null, removed),
        change(2, null, "a", { ...readded, undoes: "1" }),
        change(3, "a", null, removed),
      ],
      {},
      [1, 2],
    ],
    [
      "leave out what records no value of the draft",
      [change(1, null, "features", { noValue: true })],
      {},
      [],
    ],
    [
      "leave out a change saved live, whatever its record",
      [change(1, null, day, { draft: false, held: false })],
      {},
      [],
    ],
  ])("%s", (_, made, effects, taken) => {
    expect(judged(made, effects)).toEqual({ taken, restated: [] });
  });

  it("hold every change to a record not submitted", () => {
    const made = [
      change(1, null, day),
      change(2, null, day, { recordId: "mo" }),
    ];
    const onlyMo = new Map([["person mo", {}]]);
    expect(
      judged(made, { startDate: effect(null, day) }, onlyMo).taken,
    ).toEqual([1]);
  });

  it.each<[string, SubmittedChange[], Effect, number[], number]>([
    [
      "setting back a value over someone else's, without the value set back",
      [change(1, null, day), change(2, day, null)],
      effect("theirs", null),
      [1],
      2,
    ],
    [
      "undoing a value over someone else's, without the value undone",
      [change(1, null, day), change(2, day, null, { undoes: "1" })],
      effect("theirs", null),
      [1],
      2,
    ],
    [
      "the value submitted, where an earlier one given back is recorded after it",
      [change(1, "back", day), change(2, null, "back")],
      effect(null, day),
      [2],
      1,
    ],
    [
      "the last change, where no change gave the value submitted",
      [change(1, null, day), change(2, day, "b")],
      effect(null, "carried"),
      [1],
      2,
    ],
  ])(
    "record again, as others see it, %s",
    (_, made, submitting, taken, again) => {
      expect(judged(made, { startDate: submitting })).toEqual({
        taken,
        restated: [[again, submitting]],
      });
    },
  );
});

describe("a change set's parts, once some changes are taken back", () => {
  const stored = (id: number, takesBackOwn = false) => ({
    id,
    takesBackOwn,
    ...effect(null, day),
  });
  const plain = stored(1);
  const other = stored(2);
  const own = stored(3, true);
  const again = effect("theirs", day);

  it.each([
    ["all submitted", [plain, other], [], [], [plain, other], [], true],
    ["none submitted", [plain, own], [1, 3], [], [], [plain, own], true],
    ["some of each", [plain, other], [2], [], [plain], [other], false],
    [
      "a discard's own changes kept with it",
      [plain, own],
      [3],
      [],
      [plain, own],
      [],
      true,
    ],
    [
      "one recorded again in place of itself",
      [plain, other],
      [],
      [1],
      [{ ...plain, ...again }, other],
      [],
      false,
    ],
  ])("are %s", (_, saved, taken, restated, standing, back, asMade) => {
    expect(
      partsOf(saved, {
        taken: new Set(taken),
        restated: new Map(restated.map((id) => [id, again])),
      }),
    ).toEqual({ standing, back, asMade });
  });
});
