// SPDX-License-Identifier: Apache-2.0

// Changes of manager planned for a later day, which only those who see future reorganizations are
// told of. Part of the data access layer.

import type { Draft, Recorded } from "./draft-records.ts";
import {
  draftedLine,
  draftedLines,
  lineFields,
  type LineRow,
  text,
} from "./reporting.ts";

// Whether a person, as recorded or drafted, has a line planned for a later day: a planned
// reorganization, unlike the first line of someone not yet started, which starts on their start date.
export const plansLine = (person: Recorded, today: string): boolean => {
  const from = text(person.managerFrom);
  return from !== null && from > today && from !== text(person.startDate);
};

// Whether a reader sees a reporting line from a day: one planned for a later day has Future
// reorganizations' class, any other Past managers', as a person's start tells a planned line from a
// first one.
export const lineSeen = (
  fromDate: string,
  { today, start }: { today: string; start: string | null },
  sees: { past: boolean; later: boolean },
): boolean =>
  plansLine({ managerFrom: fromDate, startDate: start }, today)
    ? sees.later
    : sees.past;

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

interface DayLine {
  fromDate: string;
  managerId: string | null;
}

const earliestFirst = <Line extends DayLine>(lines: readonly Line[]) =>
  [...lines].sort((a, b) => a.fromDate.localeCompare(b.fromDate));

const linesKey = (lines: readonly DayLine[]) =>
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
  const stored = earliestFirst(lines);
  const drafted = draftedLines(stored, after, today);
  const same = linesKey(drafted) === linesKey(stored);
  return same
    ? { ...after, managerId: live.managerId, managerFrom: live.managerFrom }
    : after;
}

// The first line planned for a later day among a person's lines, earliest first.
const comingOf = (
  lines: readonly DayLine[],
  start: string | null,
  today: string,
): DayLine | undefined =>
  lines.find(({ fromDate }) => fromDate > today && fromDate !== start);

// A person as today shows them to a reader who sees future reorganizations: with the first line
// planned for a later day, as the person's coming manager.
export function withComingLine(
  person: Recorded,
  lines: readonly LineRow[],
  today: string,
): Recorded {
  const coming = comingOf(earliestFirst(lines), text(person.startDate), today);
  return coming === undefined
    ? person
    : {
        ...person,
        comingManagerId: coming.managerId,
        comingFrom: coming.fromDate,
      };
}

// A person's draft as today shows it to a reader who sees future reorganizations. A change of manager
// planned for a later day leaves today's manager as it is, and changes the coming manager instead.
export function plannedAsComing(
  draft: Draft,
  person: Recorded,
  lines: readonly LineRow[],
  today: string,
): Draft {
  if (draft.action !== "changed") return draft;
  const stored = earliestFirst(lines);
  const line = draftedLine(stored, draft.fields, today);
  const start = text(
    "startDate" in draft.fields ? draft.fields.startDate : person.startDate,
  );
  if (
    line === undefined ||
    !plansLine({ managerFrom: line.fromDate, startDate: start }, today)
  ) {
    return draft;
  }
  const fields = Object.fromEntries(
    Object.entries(draft.fields).filter(([field]) => !lineFields.has(field)),
  );
  const live = comingOf(stored, text(person.startDate), today);
  const drafted = comingOf(
    earliestFirst(draftedLines(stored, draft.fields, today)),
    start,
    today,
  );
  // A plan after the one coming first shows as its own line, so its draft is never left out.
  const coming =
    drafted?.fromDate === live?.fromDate &&
    drafted?.managerId === live?.managerId
      ? line
      : drafted;
  return {
    ...draft,
    fields: {
      ...fields,
      comingManagerId: coming?.managerId ?? null,
      comingFrom: coming?.fromDate ?? null,
    },
  };
}
