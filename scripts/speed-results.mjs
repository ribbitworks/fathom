// SPDX-License-Identifier: Apache-2.0

// Judges the times 'scripts/speed.mjs' takes: whether an action is slower than on the base, or over
// its budget, and the report that says so.

export const budgets = { paint: 600, action: 100 };

const slowerShare = 0.05;
const slowerMs = 10;

// Whether a time is past another by 5% or 10 ms, whichever is larger, since less may be chance.
const isPast = (time, limit) =>
  time - limit > Math.max(limit * slowerShare, slowerMs);

export function median(times) {
  const sorted = times.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted.at(middle)
    : (sorted.at(middle - 1) + sorted.at(middle)) / 2;
}

// An action the base already takes over its budget on is held only to being no slower, so a change
// isn't failed for what was slow before it.
export function judge({ name, budget, base, head }) {
  const before = median(base);
  const after = median(head);
  return {
    name,
    budget,
    before,
    after,
    slower: isPast(after, before),
    overBudget: isPast(after, budget) && before <= budget,
    baseOverBudget: before > budget,
  };
}

const failed = ({ slower, overBudget }) => slower || overBudget;

// Judges each action by its first times and, where those fail, by a second set alone, so one noisy
// minute on a shared runner fails nothing.
export function judgeTwice(first, second = []) {
  return first.map((action) => {
    const verdict = judge(action);
    const again = second.find(({ name }) => name === action.name);
    return failed(verdict) && again !== undefined ? judge(again) : verdict;
  });
}

export const failures = (verdicts) => verdicts.filter(failed);

function outcome({ slower, overBudget, baseOverBudget }) {
  const words = [
    ...(slower ? ["slower"] : []),
    ...(overBudget ? ["over budget"] : []),
  ];
  if (words.length > 0) return `**Fails:** ${words.join(", ")}`;
  return baseOverBudget ? "Passes; the base is over budget" : "Passes";
}

export function report(verdicts) {
  const ms = (time) => `${String(Math.round(time))} ms`;
  return [
    "| Action | Base | This change | Budget | Result |",
    "| --- | --- | --- | --- | --- |",
    ...verdicts.map(
      (verdict) =>
        `| ${verdict.name} | ${ms(verdict.before)} | ${ms(verdict.after)} | ${ms(verdict.budget)} | ${outcome(verdict)} |`,
    ),
  ].join("\n");
}
