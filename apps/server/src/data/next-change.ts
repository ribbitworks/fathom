// SPDX-License-Identifier: Apache-2.0

// A person's Next change: the next day their timeline changes after the day shown, live and as their
// draft makes it, with what reading it reveals. Part of the data access layer.

import {
  nextChangeDay,
  type TimelineChange,
  type TimelineDay,
  type TimelineField,
} from "@fathom/shared";
import { valueField } from "@fathom/db";

// The field of a person's draft each change it can make comes from, to credit its editor.
const draftFieldOf = new Map<TimelineField, string>([
  ["start", "startDate"],
  ["end", "endDate"],
  ["manager", "managerId"],
  ["position", "positionId"],
  ["hasReports", "isManager"],
]);

// What reading a change's day reveals, for the access history.
export type Revealed = "hiringPlan" | "reorganizations" | "plannedValues";

export interface NextChange {
  // The next day live, and as the person's draft makes it.
  live: string | undefined;
  drafted: string | undefined;
  // The draft's change that makes the two differ, and its day, and the draft field it comes from,
  // to credit its editor.
  moved: (Pick<TimelineDay, "day"> & { change: TimelineChange }) | undefined;
  by: string | undefined;
  // What reading each reveals.
  revealedLive: ReadonlySet<Revealed>;
  revealedDrafted: ReadonlySet<Revealed>;
}

const isLive = ({ draft }: TimelineChange) =>
  draft === undefined || draft.removed === true;

const isDrafted = ({ draft }: TimelineChange) => draft?.removed !== true;

// A timeline's days with only the changes kept.
const daysWith = (
  days: readonly TimelineDay[],
  kept: (change: TimelineChange) => boolean,
): TimelineDay[] =>
  days.flatMap((day) => {
    const changes = day.changes.filter(kept);
    return changes.length === 0 ? [] : [{ ...day, changes }];
  });

const revealedBy = (
  found: TimelineDay | undefined,
  { today, plannedReports }: Reading,
): ReadonlySet<Revealed> => {
  if (found === undefined) return new Set();
  const { day, changes } = found;
  const fields = new Set(changes.map(({ field }) => field));
  // A start's day lists the position, manager and column values it starts with, which aren't changes
  // planned.
  const planned = day > today && !fields.has("start");
  return new Set([
    ...(fields.has("filled") ? ["hiringPlan" as const] : []),
    ...((planned && fields.has("manager")) ||
    (day > today && plannedReports && fields.has("reports"))
      ? ["reorganizations" as const]
      : []),
    ...(planned &&
    (fields.has("position") || fields.has("hasReports") || fields.has("column"))
      ? ["plannedValues" as const]
      : []),
  ]);
};

// What a day's changes are read against: today, and whether the person's reports include a planned
// move, since a report starting or leaving is no plan.
export interface Reading {
  today: string;
  plannedReports: boolean;
}

// The next change after the day shown on a person's timeline as the reader sees it, its days marked
// with the changes their draft makes or takes away.
export function nextChangeOf(
  days: readonly TimelineDay[],
  shownDay: string,
  reading: Reading,
): NextChange {
  const live = nextChangeDay(daysWith(days, isLive), shownDay);
  const drafted = nextChangeDay(daysWith(days, isDrafted), shownDay);
  const moved =
    live?.day === drafted?.day
      ? undefined
      : [drafted, live].flatMap((found) => {
          const change = found?.changes.find(
            ({ draft }) => draft !== undefined,
          );
          return found === undefined || change === undefined
            ? []
            : [{ day: found.day, change }];
        })[0];
  return {
    live: live?.day,
    drafted: drafted?.day,
    moved,
    by:
      moved === undefined
        ? undefined
        : moved.change.column === undefined
          ? draftFieldOf.get(moved.change.field)
          : valueField(moved.change.column.id),
    revealedLive: revealedBy(live, reading),
    revealedDrafted: revealedBy(drafted, reading),
  };
}
