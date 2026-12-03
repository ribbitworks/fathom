// SPDX-License-Identifier: Apache-2.0

// Tests for how the speed check judges an action's times, and what it reports.

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  failures,
  judge,
  judgeTwice,
  median,
  report,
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

test("allows 10 ms or 5% more than the base, whichever is larger", () => {
  assert.equal(judge(action([50], [60])).slower, false);
  assert.equal(judge(action([50], [61])).slower, true);
  assert.equal(judge(action([400], [420], 600)).slower, false);
  assert.equal(judge(action([400], [421], 600)).slower, true);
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
  const slow = action([50], [80]);
  const same = action([50], [52]);
  assert.equal(failures(judgeTwice([slow], [same])).length, 0);
  assert.equal(failures(judgeTwice([slow], [slow])).length, 1);
  assert.equal(failures(judgeTwice([slow])).length, 1);
  assert.equal(failures(judgeTwice([same])).length, 0);
  const overBudget = action([100], [111]);
  const slower = action([101], [112]);
  assert.equal(failures(judgeTwice([overBudget], [slower])).length, 1);
});

test("reports each action's times, budget and result", () => {
  const verdicts = judgeTwice([
    action([50], [120]),
    action([150], [151]),
    action([50], [50.4]),
  ]);
  assert.deepEqual(report(verdicts).split("\n").slice(2), [
    "| Open a row's menu | 50 ms | 120 ms | 100 ms | **Fails:** slower, over budget |",
    "| Open a row's menu | 150 ms | 151 ms | 100 ms | Passes; the base is over budget |",
    "| Open a row's menu | 50 ms | 50 ms | 100 ms | Passes |",
  ]);
});
