// SPDX-License-Identifier: Apache-2.0

// Changes of manager planned for a later day, which only those who see future reorganizations are
// told of. Part of the data access layer.

import type { Draft, Recorded } from "./draft-records.ts";
import { draftedLines, lineFields, type LineRow, text } from "./reporting.ts";

// Whether a person, as recorded or drafted, has a line planned for a later day: a planned
// reorganization, unlike the first line of someone not yet started, which starts on their start date.
export const plansLine = (person: Recorded, today: string): boolean => {
  const from = text(person.managerFrom);
  return from !== null && from > today && from !== text(person.startDate);
};

// People's drafts with no change of manager planned for a later day, for a reader who doesn't see
// future reorganizations: one is left out of a person drafted to be added too, and a change left with
// nothing goes. Each person's start, as recorded, tells a planned line from a first one.
export function withoutPlans(
  drafts: ReadonlyMap<string, Draft>,
  startOf: (id: string) => string | null | undefined,
  today: string,
): Map<string, Draft> {
  return new Map(
    [...drafts].flatMap(([id, draft]): [string, Draft][] => {
      const planned =
        draft.action !== "deleted" &&
        plansLine(
          {
            startDate:
              "startDate" in draft.fields || draft.action === "created"
                ? draft.fields.startDate
                : startOf(id),
            managerFrom: draft.fields.managerFrom,
          },
          today,
        );
      if (!planned) return [[id, draft]];
      const fields = Object.fromEntries(
        Object.entries(draft.fields).filter(
          ([field]) => !lineFields.has(field),
        ),
      );
      return draft.action === "changed" && Object.keys(fields).length === 0
        ? []
        : [[id, { ...draft, fields }]];
    }),
  );
}

const linesKey = (
  lines: readonly { fromDate: string; managerId: string | null }[],
) =>
  lines
    .map(({ fromDate, managerId }) => `${fromDate} ${managerId ?? ""}`)
    .join(",");

// A drafted change of manager put back as the line is live today when, placed among the person's
// lines, it leaves them as they are. On a day past an approved plan, choosing the line in force there
// again then withdraws the drafted change rather than drafting the plan once more.
export function withoutSameLines(
  after: Recorded,
  live: Recorded,
  lines: readonly LineRow[],
  today: string,
): Recorded {
  if (
    after.managerId === live.managerId &&
    after.managerFrom === live.managerFrom
  ) {
    return after;
  }
  const stored = [...lines].sort((a, b) =>
    a.fromDate.localeCompare(b.fromDate),
  );
  const drafted = draftedLines(stored, after, today);
  const same = linesKey(drafted) === linesKey(stored);
  return same
    ? { ...after, managerId: live.managerId, managerFrom: live.managerFrom }
    : after;
}
