// SPDX-License-Identifier: Apache-2.0

// Who filled each planned hire a People read leaves out for its person, and whether the read showed
// any of the hiring plan. Part of the data access layer.

// Who filled each hire left out for its person, by hire, only for people the reader is shown. Its
// caller sends it only on today's read, to a reader of the whole hiring plan.
export const hiresFilledShown = (
  filled: ReadonlyMap<string, string>,
  shown: ReadonlySet<string>,
): Record<string, string> =>
  Object.fromEntries([...filled].filter(([, personId]) => shown.has(personId)));

// Whether a People read showed any of the hiring plan, by its hires or by who filled one, so the
// access history records it.
export const hiringPlanShown = ({
  wholePlan,
  hires,
  filled,
}: {
  wholePlan: boolean;
  hires: number;
  filled: Readonly<Record<string, string>>;
}): boolean => wholePlan && (hires > 0 || Object.keys(filled).length > 0);
