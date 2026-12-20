// SPDX-License-Identifier: Apache-2.0

// Tests for how the speed check judges an action's times, and what it reports.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  failures,
  judge,
  judgeTwice,
  median,
  report,
  runnerSpeed,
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

const firstPaint = (head) => action([814], [head], 600);
const slowerAt = (timed, speed) =>
  judgeTwice([timed], [], {
    reference: { "Open a row's menu": 600 },
    speeds: { "first paints": speed },
  })[0].slower;

test("allows a slower runner more over the base, in step with its speed", () => {
  assert.equal(slowerAt(firstPaint(865), 1), true);
  assert.equal(slowerAt(firstPaint(865), 1.32), false);
  assert.equal(slowerAt(firstPaint(881), 1.32), true);
});

test("allows a faster runner no less over the base", () => {
  assert.equal(slowerAt(firstPaint(860), 0.8), false);
  assert.equal(slowerAt(firstPaint(865), 0.8), true);
  assert.equal(judge(action([50], [100]), undefined, 0.8).slower, false);
  assert.equal(judge(action([50], [101]), undefined, 0.8).slower, true);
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

test("passes a change no slower than its base, however far both are past its reference", () => {
  const judging = {
    reference: { "Open a row's menu": 397 },
    speeds: { actions: 1 },
  };
  const [level] = judgeTwice([action([458], [453])], [], judging);
  assert.equal(level.aboveReference, true);
  assert.equal(failures([level]).length, 0);
});

const atReference100 = {
  reference: { "Open a row's menu": 100 },
  speeds: { actions: 1 },
};

test("fails a change slower than its base and past its reference", () => {
  const [past] = judgeTwice([action([140], [191], 200)], [], atReference100);
  assert.equal(past.aboveReference, true);
  assert.equal(failures([past]).length, 1);
});

test("fails a change slower than its base though within its reference", () => {
  const [within] = judgeTwice([action([60], [111], 200)], [], atReference100);
  assert.equal(within.aboveReference, false);
  assert.equal(failures([within]).length, 1);
});

test("scales an action's reference by the runner's speed for its kind", () => {
  const reference = { "Open a row's menu": 100 };
  const creeping = action([155], [160], 200);
  const [past] = judgeTwice([creeping], [], {
    reference,
    speeds: { actions: 1 },
  });
  assert.equal(past.expected, 100);
  assert.equal(past.aboveReference, true);
  const [onSlowRunner] = judgeTwice([creeping], [], {
    reference,
    speeds: { actions: 1.2 },
  });
  assert.equal(onSlowRunner.expected, 120);
  assert.equal(onSlowRunner.aboveReference, false);
});

test("marks an action above its reference only past 50 ms or 5%, whichever is larger", () => {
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

test("shows a second set of times against its reference at the first set's speeds", () => {
  const judging = {
    reference: { "Open a row's menu": 100 },
    speeds: { actions: 1 },
  };
  const [again] = judgeTwice(
    [action([50], [160], 200)],
    [action([140], [145], 200)],
    judging,
  );
  assert.equal(again.after, 145);
  assert.equal(again.expected, 100);
  assert.equal(again.aboveReference, false);
  assert.equal(failures([again]).length, 0);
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
    "| Open a row's menu | 50 ms | 120 ms | 60 ms | 100 ms | **Fails:** slower, over budget; above its reference |",
  ]);
  assert.deepEqual(report(verdicts, speeds).split("\n").slice(5), [
    "| Open a row's menu | 150 ms | 151 ms | 60 ms | 100 ms | Passes; above its reference; the base is over budget |",
    "| Open a row's menu | 105 ms | 115 ms | 60 ms | 200 ms | Passes; above its reference |",
    "| Open a row's menu | 105 ms | 115 ms | 60 ms | 100 ms | Passes; above its reference; the base is over budget |",
    "| Open a row's menu | 50 ms | 50 ms | 60 ms | 100 ms | Passes |",
    "| Close a row's menu | 50 ms | 50 ms | none | 100 ms | **Fails:** no reference |",
  ]);
});
