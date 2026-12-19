// SPDX-License-Identifier: Apache-2.0

// Unit tests for which of a user's private changes they took back before submitting.

import { describe, expect, it } from "vitest";
import {
  type Effect,
  partsOf,
  type Submission,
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
  takesBackOwn: false,
  tier: "personal",
  noValue: false,
  ...also,
});

const effect = (oldValue: unknown, newValue: unknown): Effect => ({
  oldValue,
  newValue,
  tier: "personal",
  peopleDays: null,
});

type TakenBackLists = ReturnType<typeof judged>;

// What submitting does to each field, none for a field it leaves as everyone sees it.
type Effects = Record<string, Effect>;

const submitting = (effects: Effects, removes = false): Submission => ({
  removes,
  effects: new Map(Object.entries(effects)),
});

const judged = (made: SubmittedChange[], effects: Effects, removes = false) => {
  const submission = submitting(effects, removes);
  const { taken, restated } = takenBackAmong(
    made,
    new Map([
      ["person kai", submission],
      ["person mo", submission],
    ]),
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
      "leave out one made before someone else changed its field",
      [change(1, null, day)],
      { startDate: effect("theirs", day) },
      [],
    ],
    [
      "leave out one whose value was merged with what its maker doesn't see",
      [change(1, null, "a")],
      { startDate: effect("unseen", "a and unseen") },
      [],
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
    const onlyMo = new Map([
      ["person mo", submitting({ startDate: effect(null, day) })],
    ]);
    expect([...takenBackAmong(made, onlyMo).taken]).toEqual([1]);
  });

  it.each<[string, SubmittedChange[], number[]]>([
    [
      "every field's before it",
      [
        change(1, "a", "b"),
        change(2, null, day, { field: "endDate" }),
        change(3, "c", null, { field: "name" }),
        change(4, "b", null, removed),
        change(5, day, null, {
          ...removed,
          changeSetId: "4",
          field: "endDate",
        }),
      ],
      [1, 2, 3],
    ],
    [
      "one undone before the record was removed again",
      [
        change(1, "a", null, removed),
        change(2, null, "a", { ...readded, undoes: "1" }),
        change(3, "a", null, removed),
      ],
      [1, 2],
    ],
    [
      "one given back after it",
      [
        change(1, "a", "b"),
        change(2, "b", null, removed),
        change(3, null, day, { field: "endDate" }),
      ],
      [1, 3],
    ],
    [
      "one given up",
      [change(1, "a", null, { ...removed, givenUp: true })],
      [1],
    ],
  ])("leave a record's removal whole, but hold %s", (_, made, taken) => {
    expect(judged(made, { startDate: effect("a", null) }, true)).toEqual({
      taken,
      restated: [],
    });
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
      "a value set back to one given back meanwhile",
      [change(1, "back", day), change(2, null, "back"), change(3, day, "back")],
      effect(null, "back"),
      [1, 2],
      3,
    ],
    [
      "the value submitted, where a step between is missing",
      [change(1, null, "a"), change(2, "b", day)],
      effect(null, day),
      [1],
      2,
    ],
    [
      "the last change, where none standing gave the value submitted",
      [change(1, null, day), change(2, day, null)],
      effect("theirs", "merged"),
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

describe("the private changes after a discard of the submitted draft", () => {
  const discard = (also: Partial<SubmittedChange> = {}) =>
    change(1, "submitted", null, { discards: true, ...also });

  it.each<[string, SubmittedChange[], Effects, TakenBackLists]>([
    [
      "stand where they change what it left",
      [discard(), change(2, null, day)],
      { startDate: effect("submitted", day) },
      { taken: [], restated: [] },
    ],
    [
      "are held where they leave it as it was",
      [discard(), change(2, null, day), change(3, day, null)],
      { startDate: effect("submitted", null) },
      { taken: [2, 3], restated: [] },
    ],
    [
      "start from what it left, where set back over someone else's",
      [discard(), change(2, "theirs", day), change(3, day, "theirs")],
      { startDate: effect("submitted", "theirs") },
      { taken: [2], restated: [[3, effect(null, "theirs")]] },
    ],
    [
      "are judged by the submitted draft's values, not the user's own it took back",
      [
        discard(),
        change(2, day, null, {
          changeSetId: "1",
          discards: true,
          takesBackOwn: true,
        }),
        change(3, null, "submitted"),
      ],
      {},
      { taken: [], restated: [] },
    ],
    [
      "leave a partial discard standing over a value its maker had set back",
      [
        change(1, "submitted", day),
        change(2, day, day, { takesBackOwn: true }),
        change(3, "submitted", day, { changeSetId: "2" }),
      ],
      { startDate: effect("submitted", day) },
      { taken: [1, 2], restated: [] },
    ],
  ])("%s", (_, made, effects, expected) => {
    expect(judged(made, effects)).toEqual(expected);
  });
});

describe("a lead brought to today, of a change that also renames the team", () => {
  const inOne = (id: number, field: string, from: unknown, to: unknown) =>
    change(id, from, to, { changeSetId: "1", field });
  const brought = [
    inOne(1, "name", "Old", "New"),
    inOne(2, "leadFrom", { dee: day }, null),
    inOne(3, "leadId", "dee", "dee"),
  ];

  it("is submitted with its day", () => {
    const effects = {
      name: effect("Old", "New"),
      leadFrom: effect({ dee: day }, null),
    };
    expect(judged(brought, effects)).toEqual({ taken: [], restated: [] });
  });

  it("stays private once its day is taken back, though the name is submitted", () => {
    const back = change(4, null, { dee: day }, { field: "leadFrom" });
    const again = change(5, "dee", "dee", { field: "leadId" });
    expect(
      judged([...brought, back, again], { name: effect("Old", "New") }),
    ).toEqual({ taken: [2, 3, 4, 5], restated: [] });
  });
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

describe("a value replaced by another before submitting", () => {
  const asOne = (
    oldValue: unknown,
    newValue: unknown,
    peopleDays: Effect["peopleDays"] = null,
  ): Effect => ({ oldValue, newValue, tier: "personal", peopleDays });

  it.each<[string, SubmittedChange[], Effects, number[], number, Effect]>([
    [
      "is taken back, the last change recorded again from the first value",
      [change(1, null, day), change(2, day, "b")],
      { startDate: effect(null, "b") },
      [1],
      2,
      asOne(null, "b"),
    ],
    [
      "is taken back at each step between",
      [change(1, "a", "b"), change(2, "b", "c"), change(3, "c", "d")],
      { startDate: effect("a", "d") },
      [1, 2],
      3,
      asOne("a", "d"),
    ],
    [
      "starts from the maker's own first value, where the value submitted was merged with what they don't see",
      [change(1, null, "a"), change(2, "a", "b")],
      { startDate: effect("unseen", "b and unseen") },
      [1],
      2,
      asOne(null, "b"),
    ],
    [
      "starts from the maker's own first value, where someone else changed the field meanwhile",
      [change(1, null, "a"), change(2, "a", "b")],
      { startDate: effect("theirs", "b") },
      [1],
      2,
      asOne(null, "b"),
    ],
    [
      "is taken back from an addition, which ends with the value submitted",
      [change(1, null, "a", { action: "created" }), change(2, "a", "b")],
      { startDate: effect(null, "b") },
      [2],
      1,
      asOne(null, "b"),
    ],
    [
      "tells only the days the run started from and ends with, and who led until then",
      [
        change(1, "lead", "passed", {
          field: "leadId",
          peopleDays: {
            old: { lead: "2019-01-01" },
            new: { passed: "2019-06-01" },
            leadUntil: "2019-06-01",
          },
        }),
        change(2, "passed", "next", {
          field: "leadId",
          peopleDays: { old: { passed: "2019-06-01" }, new: { next: day } },
        }),
      ],
      { leadId: effect("lead", "next") },
      [1],
      2,
      asOne("lead", "next", {
        old: { lead: "2019-01-01" },
        new: { next: day },
        leadUntil: "2019-06-01",
      }),
    ],
    [
      "tells days where only its first gave any",
      [
        change(1, "lead", "passed", {
          field: "leadId",
          peopleDays: { old: { lead: "2019-01-01" }, new: {} },
        }),
        change(2, "passed", "next", { field: "leadId" }),
      ],
      { leadId: effect("lead", "next") },
      [1],
      2,
      asOne("lead", "next", { old: { lead: "2019-01-01" }, new: {} }),
    ],
  ])("%s", (_, made, effects, taken, again, restated) => {
    expect(judged(made, effects)).toEqual({
      taken,
      restated: [[again, restated]],
    });
  });

  it("leaves another field of its change set as made", () => {
    const made = [
      change(1, null, day),
      change(2, null, day, { changeSetId: "1", field: "endDate" }),
      change(3, day, "b"),
    ];
    expect(
      judged(made, {
        startDate: effect(null, "b"),
        endDate: effect(null, day),
      }),
    ).toEqual({ taken: [1], restated: [[3, asOne(null, "b")]] });
  });

  it("keeps a lead brought to today with its day in the run's last change set, and takes it back in an earlier one", () => {
    const made = [
      change(1, null, "2019-06-01", { field: "leadFrom" }),
      change(2, "lead", "lead", { changeSetId: "1", field: "leadId" }),
      change(3, "2019-06-01", day, { field: "leadFrom" }),
      change(4, "lead", "lead", { changeSetId: "3", field: "leadId" }),
    ];
    expect(judged(made, { leadFrom: effect(null, day) })).toEqual({
      taken: [1, 2],
      restated: [[3, asOne(null, day)]],
    });
  });
});
