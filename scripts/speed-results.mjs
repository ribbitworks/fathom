// SPDX-License-Identifier: Apache-2.0

// Judges the times 'scripts/speed.mjs' takes: whether an action is slower than on the base, past its
// reference or over its budget, and the report that says so.

export const budgets = { paint: 600, action: 100 };

// How far past another a time must be to count, whichever is larger: 50 ms is past the runner's
// chance and still less than a person notices. A budget is a fixed number, so it keeps its own 10 ms.
const noticeable = { share: 0.05, ms: 50 };
const budgetMargin = { share: 0.05, ms: 10 };

const isPast = (time, limit, { share, ms }) =>
  time - limit > Math.max(limit * share, ms);

export function median(times) {
  const sorted = times.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted.at(middle)
    : (sorted.at(middle - 1) + sorted.at(middle)) / 2;
}

// First paints and other actions, which a slower runner slows by different shares.
const kinds = { paint: "first paints", action: "actions" };
const kindOf = ({ budget }) =>
  budget === budgets.paint ? kinds.paint : kinds.action;

// How much slower this runner is than the one the reference was taken on, for each kind of action:
// the middle of the base's times over their references, so one action's change in the base barely
// moves it.
export function runnerSpeed(actions, reference) {
  const speeds = {};
  for (const kind of Object.values(kinds)) {
    const ratios = actions
      .filter((action) => kindOf(action) === kind)
      .filter(({ name }) => Object.hasOwn(reference, name))
      // eslint-disable-next-line security/detect-object-injection -- an own key, checked above
      .map(({ name, base }) => median(base) / reference[name]);
    // eslint-disable-next-line security/detect-object-injection -- one of the two kinds
    if (ratios.length > 0) speeds[kind] = median(ratios);
  }
  return speeds;
}

export const standings = {
  within: "within",
  baseAbove: "base above",
  above: "above",
};

// How a change stands against its reference at the runner's speed. Past it while the base is above
// it by no more than the allowance, the change is held to its base instead, since a slow runner reads
// both alike; a base past it by more fails every change still past it, until the reference moves.
export function againstReference(before, after, expected) {
  if (expected === undefined || !isPast(after, expected, noticeable))
    return standings.within;
  return before > expected && !isPast(before, expected, noticeable)
    ? standings.baseAbove
    : standings.above;
}

// An action the base already takes over its budget on is held only to being no slower, so a change
// isn't failed for what was slow before it.
export function judge({ name, budget, base, head }, expected) {
  const before = median(base);
  const after = median(head);
  const standing = againstReference(before, after, expected);
  return {
    name,
    budget,
    before,
    after,
    expected,
    slower: isPast(after, before, noticeable),
    aboveReference: standing === standings.above,
    baseAboveReference: standing === standings.baseAbove,
    overBudget: isPast(after, budget, budgetMargin) && before <= budget,
    baseOverBudget: before > budget,
  };
}

const failed = ({ slower, aboveReference, overBudget, unreferenced }) =>
  slower || aboveReference || overBudget || unreferenced === true;

// Judges each action by its first times and, where those fail, by a second set alone, so one noisy
// minute on a shared runner fails nothing. Without a reference given, none is judged. The second set
// is held to the first set's speeds, since its few pages are too few to take a speed from.
export function judgeTwice(
  first,
  second = [],
  { reference, speeds = {} } = {},
) {
  const expectedOf = (action) => {
    const speed = speeds[kindOf(action)];
    return reference !== undefined &&
      Object.hasOwn(reference, action.name) &&
      speed !== undefined
      ? reference[action.name] * speed
      : undefined;
  };
  const judgedWithReference = (action) => {
    const expected = expectedOf(action);
    return {
      ...judge(action, expected),
      unreferenced: reference !== undefined && expected === undefined,
    };
  };
  return first.map((action) => {
    const verdict = judgedWithReference(action);
    const again = second.find(({ name }) => name === action.name);
    return failed(verdict) && again !== undefined
      ? judgedWithReference(again)
      : verdict;
  });
}

export const failures = (verdicts) => verdicts.filter(failed);

function outcome({
  slower,
  aboveReference,
  overBudget,
  unreferenced,
  baseOverBudget,
  baseAboveReference,
}) {
  const words = [
    ...(slower ? ["slower"] : []),
    ...(aboveReference ? ["above its reference"] : []),
    ...(overBudget ? ["over budget"] : []),
    ...(unreferenced ? ["no reference"] : []),
  ];
  if (words.length > 0) return `**Fails:** ${words.join(", ")}`;
  const notes = [
    ...(baseAboveReference
      ? ["held to its base, which is above its reference"]
      : []),
    ...(baseOverBudget ? ["the base is over budget"] : []),
  ];
  return ["Passes", ...notes].join("; ");
}

export function report(verdicts, speeds) {
  const ms = (time) => `${String(Math.round(time))} ms`;
  const shown = Object.entries(speeds ?? {}).map(
    ([kind, speed]) => `${String(Math.round(speed * 100) / 100)} for ${kind}`,
  );
  return [
    ...(shown.length === 0
      ? []
      : [`Runner speed against the reference: ${shown.join(", ")}.`, ""]),
    "| Action | Base | This change | Reference | Budget | Result |",
    "| --- | --- | --- | --- | --- | --- |",
    ...verdicts.map(
      (verdict) =>
        `| ${verdict.name} | ${ms(verdict.before)} | ${ms(verdict.after)} | ${verdict.expected === undefined ? "none" : ms(verdict.expected)} | ${ms(verdict.budget)} | ${outcome(verdict)} |`,
    ),
  ].join("\n");
}
