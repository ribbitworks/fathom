// SPDX-License-Identifier: Apache-2.0

// Tests for how the speed check judges an action's times, and what it reports.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  againstReference,
  failures,
  judge,
  judgeTwice,
  median,
  report,
  runnerSpeed,
  standings,
} from "./speed-results.mjs";

const action = (base, head, budget = 100) => ({
  name: "Open a row's menu",
  budget,
  base,
  head,
});

test("takes the middle time, or the mean of the middle two", () => {
  assert.equal(median([30, 10, 20]), 20);
  assert.equal(median([40, 10, 20, 30]), 25);
});

test("allows 50 ms or 5% more than the base, whichever is larger", () => {
  assert.equal(judge(action([50], [100])).slower, false);
  assert.equal(judge(action([50], [101])).slower, true);
  assert.equal(judge(action([1200], [1260], 1500)).slower, false);
  assert.equal(judge(action([1200], [1261], 1500)).slower, true);
});

test("takes the runner's speed for first paints and for actions as the middle of the base's times over their references", () => {
  const timed = [
    { ...action([60], []), name: "A" },
    { ...action([150], []), name: "B" },
    { ...action([400], []), name: "C" },
    { ...action([10], []), name: "Unreferenced" },
    { ...action([900], [], 600), name: "Paint" },
  ];
  assert.deepEqual(runnerSpeed(timed, { A: 50, B: 100, C: 200, Paint: 500 }), {
    actions: 1.5,
    "first paints": 1.8,
  });
  assert.deepEqual(runnerSpeed(timed, {}), {});
});

test("holds an action to its base, not its reference, while the base is above its reference by no more than is allowed", () => {
  const { within, baseAbove, above } = standings;
  const cases = [
    ["both within", 100, 120, within],
    ["the change above, the base within", 90, 151, above],
    ["the change above, the base at its reference", 100, 151, above],
    ["both above, level", 140, 160, baseAbove],
    ["both above, the change slower past the allowance", 140, 191, baseAbove],
    ["the base above by the whole allowance", 150, 160, baseAbove],
    ["the base past its reference too", 151, 155, above],
  ];
  for (const [what, before, after, standing] of cases)
    assert.equal(againstReference(before, after, 100), standing, what);
  assert.equal(againstReference(140, 191, undefined), within);
  const levelOverBase = judge(action([140], [160], 200), 100);
  assert.equal(levelOverBase.aboveReference, false);
  assert.equal(levelOverBase.baseAboveReference, true);
  assert.equal(failures([levelOverBase]).length, 0);
  const slowerOverBase = judge(action([140], [191], 200), 100);
  assert.equal(slowerOverBase.slower, true);
  assert.equal(failures([slowerOverBase]).length, 1);
});

test("holds a second set of times to its own base while that base is above its reference", () => {
  const judging = {
    reference: { "Open a row's menu": 100 },
    speeds: { actions: 1 },
  };
  const first = action([90], [160], 200);
  const [again] = judgeTwice([first], [action([140], [160], 200)], judging);
  assert.equal(again.before, 140);
  assert.equal(again.baseAboveReference, true);
  assert.equal(failures([again]).length, 0);
});

test("fails an action past its reference at the runner's speed by more than 50 ms or 5%, however close to the base", () => {
  const reference = { "Open a row's menu": 100 };
  const creeping = action([155], [160], 200);
  const [past] = judgeTwice([creeping], [], {
    reference,
    speeds: { actions: 1 },
  });
  assert.equal(past.slower, false);
  assert.equal(past.expected, 100);
  assert.equal(past.aboveReference, true);
  const [onSlowRunner] = judgeTwice([creeping], [], {
    reference,
    speeds: { actions: 1.2 },
  });
  assert.equal(onSlowRunner.expected, 120);
  assert.equal(onSlowRunner.aboveReference, false);
});

test("allows an action 50 ms or 5% past its reference at the runner's speed, whichever is larger", () => {
  const judged = (head, budget = 100) =>
    judgeTwice([action([head], [head], budget)], [], {
      reference: { "Open a row's menu": 100 },
      speeds: { actions: 1, "first paints": 20 },
    })[0].aboveReference;
  assert.equal(judged(150), false);
  assert.equal(judged(151), true);
  assert.equal(judged(2100, 600), false);
  assert.equal(judged(2101, 600), true);
});

test("fails an action whose kind has no runner speed, as one with no reference", () => {
  const [unspeeded] = judgeTwice([action([50], [50])], [], {
    reference: { "Open a row's menu": 50 },
    speeds: { "first paints": 1 },
  });
  assert.equal(unspeeded.expected, undefined);
  assert.equal(unspeeded.unreferenced, true);
  assert.equal(failures([unspeeded]).length, 1);
});

test("holds a second set of times to its reference at the first set's speeds", () => {
  const judging = {
    reference: { "Open a row's menu": 100 },
    speeds: { actions: 1 },
  };
  const creeping = action([155], [160], 200);
  const steady = action([140], [145], 200);
  assert.equal(failures(judgeTwice([creeping], [creeping], judging)).length, 1);
  const [again] = judgeTwice([creeping], [steady], judging);
  assert.equal(again.after, 145);
  assert.equal(again.aboveReference, false);
});

test("takes a reference that gives every action a time in milliseconds", () => {
  const reference = JSON.parse(
    readFileSync(new URL("speed-reference.json", import.meta.url), "utf8"),
  );
  assert.ok(Object.keys(reference).length > 0);
  for (const [name, time] of Object.entries(reference))
    assert.ok(Number.isInteger(time) && time > 0, name);
});

test("fails an action that has no reference, so its line is added with it", () => {
  const [unreferenced] = judgeTwice([action([50], [50])], [], {
    reference: {},
    speeds: {},
  });
  assert.equal(unreferenced.unreferenced, true);
  assert.equal(failures([unreferenced]).length, 1);
});

test("fails an action that goes past its budget by more than is allowed over the base, unless the base was over it already", () => {
  assert.equal(judge(action([95], [110])).overBudget, false);
  assert.equal(judge(action([95], [111])).overBudget, true);
  assert.equal(judge(action([600], [630], 600)).overBudget, false);
  assert.equal(judge(action([600], [631], 600)).overBudget, true);
  const slowBefore = judge(action([110], [112]));
  assert.equal(slowBefore.overBudget, false);
  assert.equal(slowBefore.baseOverBudget, true);
});

test("fails an action only when a second set of times fails too, in either way", () => {
  const slow = action([50], [120]);
  const same = action([50], [52]);
  assert.equal(failures(judgeTwice([slow], [same])).length, 0);
  assert.equal(failures(judgeTwice([slow], [slow])).length, 1);
  assert.equal(failures(judgeTwice([slow])).length, 1);
  assert.equal(failures(judgeTwice([same])).length, 0);
  const overBudget = action([100], [111]);
  const slower = action([101], [160]);
  assert.equal(failures(judgeTwice([overBudget], [slower])).length, 1);
});

test("reports each action's times, reference, budget and result", () => {
  const timed = [
    action([50], [120]),
    action([150], [151]),
    action([105], [115], 200),
    action([105], [115]),
    action([50], [50.4]),
    { ...action([50], [50]), name: "Close a row's menu" },
  ];
  const verdicts = judgeTwice(timed, [], {
    reference: { "Open a row's menu": 50 },
    speeds: { actions: 1.2 },
  });
  const speeds = { "first paints": 1.5, actions: 1.2 };
  assert.deepEqual(report(verdicts, speeds).split("\n").slice(0, 5), [
    "Runner speed against the reference: 1.5 for first paints, 1.2 for actions.",
    "",
    "| Action | Base | This change | Reference | Budget | Result |",
    "| --- | --- | --- | --- | --- | --- |",
    "| Open a row's menu | 50 ms | 120 ms | 60 ms | 100 ms | **Fails:** slower, above its reference, over budget |",
  ]);
  assert.deepEqual(report(verdicts, speeds).split("\n").slice(5), [
    "| Open a row's menu | 150 ms | 151 ms | 60 ms | 100 ms | **Fails:** above its reference |",
    "| Open a row's menu | 105 ms | 115 ms | 60 ms | 200 ms | Passes; held to its base, which is above its reference |",
    "| Open a row's menu | 105 ms | 115 ms | 60 ms | 100 ms | Passes; held to its base, which is above its reference; the base is over budget |",
    "| Open a row's menu | 50 ms | 50 ms | 60 ms | 100 ms | Passes |",
    "| Close a row's menu | 50 ms | 50 ms | none | 100 ms | **Fails:** no reference |",
  ]);
});
