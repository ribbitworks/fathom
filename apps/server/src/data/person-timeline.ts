// SPDX-License-Identifier: Apache-2.0

// A person's timeline: each day something about them changed, or will, worked out from what the
// reader's role may see. Part of the data access layer.

import { sameValue as sameHeld } from "./changes.ts";
import { lineSeen } from "./planned-lines.ts";
import type { TeamChange } from "./manager-timeline.ts";
import {
  byName,
  type HeldColumnValues,
  inForceOn,
  type TimelineChange,
  type TimelineDay,
  type TimelineField,
  type TimelineRecord,
  type TimelineValue,
  timelineFieldSchema,
} from "@fathom/shared";

// What a person's timeline is made from, each part but the fills earliest first.
export interface TimelineSources {
  start: string | null;
  end: string | null;
  fills: readonly { day: string; hire: TimelineRecord }[];
  // Each reporting line, with how many others were given the same manager from the same day.
  lines: readonly {
    fromDate: string;
    manager: TimelineRecord | null;
    others: number;
  }[];
  memberships: readonly {
    fromDate: string;
    team: TimelineRecord;
    member: boolean;
  }[];
  leads: readonly { fromDate: string; team: TimelineRecord; leads: boolean }[];
  // A person's positions and manager marks, with which of them the reader sees.
  positions: DatedSource<TimelineRecord>;
  managerMarks: DatedSource<boolean>;
  // The columns that change over time the reader sees, in their order.
  columns?: readonly ColumnSource[];
  // For a manager, the reports who joined and left their team, and the members of feature teams they
  // led then.
  reports?: readonly TeamChange[];
  members?: readonly TeamChange[];
}

// Changes of the same part on the same day, to the same team, as one: the first by name, with how
// many others; on a day, those added before those removed, then by team.
export function grouped(
  field: "reports" | "members",
  changes: readonly TeamChange[],
): { day: string; change: TimelineChange }[] {
  const groups = new Map<string, TeamChange[]>();
  for (const change of changes) {
    const key = [change.day, change.part, change.team?.id ?? ""].join(" ");
    groups.set(key, [...(groups.get(key) ?? []), change]);
  }
  // On a day, those added before those removed, then by team.
  const order = (change: TeamChange) =>
    [
      change.day,
      change.part === "added" ? "0" : "1",
      change.team?.name ?? "",
    ].join(" ");
  return [...groups.values()]
    .toSorted((a, b) =>
      order(a[0] as TeamChange).localeCompare(order(b[0] as TeamChange)),
    )
    .map((group) => {
      const [first] = group.toSorted((a, b) => byName(a.person, b.person)) as [
        TeamChange,
      ];
      return {
        day: first.day,
        change: {
          field,
          value: first.person,
          part: first.part,
          ...(group.length > 1 ? { others: group.length - 1 } : {}),
          ...(first.team === undefined ? {} : { team: first.team }),
        },
      };
    });
}

// A dated detail's values, the first, which has no day, earliest, with the day the timeline is read
// on and the kinds of value the reader sees: the one in force that day, those before it, and those
// to come.
export interface DatedSource<Value> {
  values: readonly { fromDate: string | null; value: Value }[];
  today: string;
  sees: { current: boolean; past: boolean; planned: boolean };
}

export const noDatedValues = {
  values: [],
  today: "",
  sees: { current: false, past: false, planned: false },
} as const satisfies DatedSource<never>;

const sameValue = (one: TimelineValue, other: TimelineValue) =>
  typeof one === "object" && one !== null && typeof other === "object"
    ? one.id === other?.id
    : one === other;

// The changes of a dated detail or value the reader sees, each from the day it takes effect, with
// what it changed from; a value kept as it was is no change. The Start day shows the value in force
// then, where asked for, and only later values are changes. A change from a value before today's
// needs sight of past values, so today's value says what it changed from only to those who see them.
function datedSteps<Value>(
  { values, today, sees }: DatedSource<Value>,
  start: string | null,
  {
    showsFirst,
    same,
  }: { showsFirst: boolean; same: (one: Value, other: Value) => boolean },
): { day: string; value: Value; was?: { value: Value } }[] {
  const current = inForceOn(values, today);
  const first =
    start === null ? values[0] : (inForceOn(values, start) ?? values[0]);
  const seen = (place: number, saysWas: boolean) => {
    const at = values.indexOf(current as (typeof values)[number]);
    if (place < at) return sees.past;
    if (place > at) return sees.planned;
    return sees.current && (!saysWas || sees.past);
  };
  const from = first === undefined ? values.length : values.indexOf(first);
  return values.flatMap(({ fromDate, value }, place) => {
    if (place < from) return [];
    if (place === from) {
      return showsFirst && start !== null && seen(place, false)
        ? [{ day: start, value }]
        : [];
    }
    const before = values[place - 1] as (typeof values)[number];
    return fromDate === null || same(value, before.value) || !seen(place, true)
      ? []
      : [{ day: fromDate, value, was: { value: before.value } }];
  });
}

export const datedChanges = <Value extends TimelineValue>(
  field: TimelineField,
  source: DatedSource<Value>,
  start: string | null,
  { showsFirst }: { showsFirst: boolean },
): { day: string; change: TimelineChange }[] =>
  datedSteps(source, start, { showsFirst, same: sameValue }).map(
    ({ day, value, was }) => ({
      day,
      change: {
        field,
        value,
        ...(was === undefined ? {} : { was: was.value }),
      },
    }),
  );

// An added column's value, in a record's shape, or null for none.
type ColumnHeld = HeldColumnValues | null;

// A column that changes over time, and its values, as a dated detail's.
export interface ColumnSource {
  column: TimelineRecord;
  source: DatedSource<ColumnHeld>;
}

const columnChanges = (
  { column, source }: ColumnSource,
  start: string | null,
): { day: string; change: TimelineChange }[] =>
  datedSteps(source, start, {
    showsFirst: true,
    same: sameHeld,
  }).map(({ day, value, was }) => ({
    day,
    change: {
      field: "column",
      column,
      columnValue: value,
      ...(was === undefined ? {} : { columnWas: was.value }),
    },
  }));

const fieldOrder = new Map<TimelineField, number>(
  timelineFieldSchema.options.map((field, place) => [field, place]),
);

// Two changes of a day in the order a day lists them.
export const byFieldOrder = (
  first: TimelineChange,
  second: TimelineChange,
): number =>
  Number(fieldOrder.get(first.field)) - Number(fieldOrder.get(second.field));

// The days of a person's timeline, earliest first, each with its changes in the order a day lists
// them. On the day someone leaves, the feature teams and leads that end with them aren't listed
// again: End says it.
export function timelineDays({
  start,
  end,
  fills,
  lines,
  memberships,
  leads,
  positions,
  managerMarks,
  columns = [],
  reports = [],
  members = [],
}: TimelineSources): TimelineDay[] {
  const byDay = new Map<string, TimelineChange[]>();
  const add = (day: string, change: TimelineChange) => {
    byDay.set(day, [...(byDay.get(day) ?? []), change]);
  };
  const leaving = (day: string, part: "added" | "removed") =>
    part === "removed" && end !== null && day >= end;
  for (const { day, hire } of fills) add(day, { field: "filled", value: hire });
  if (start !== null) add(start, { field: "start" });
  for (const { day, change } of [
    ...datedChanges("position", positions, start, { showsFirst: true }),
    ...datedChanges("hasReports", managerMarks, start, { showsFirst: false }),
    ...columns.flatMap((column) => columnChanges(column, start)),
    ...grouped("reports", reports),
    ...grouped("members", members),
  ]) {
    add(day, change);
  }
  lines.forEach(({ fromDate, manager, others }, place) => {
    const before = lines[place - 1];
    add(fromDate, {
      field: "manager",
      value: manager,
      ...(before === undefined ? {} : { was: before.manager }),
      ...(before === undefined || others === 0 ? {} : { others }),
    });
  });
  for (const { fromDate, team, member } of memberships) {
    const part = member ? "added" : "removed";
    if (!leaving(fromDate, part)) {
      add(fromDate, { field: "featureTeams", value: team, part });
    }
  }
  for (const { fromDate, team, leads: leading } of leads) {
    const part = leading ? "added" : "removed";
    if (!leaving(fromDate, part)) {
      add(fromDate, { field: "leads", value: team, part });
    }
  }
  if (end !== null) add(end, { field: "end" });
  return [...byDay.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([day, held]) => ({
      day,
      changes: held.toSorted(byFieldOrder),
    }));
}

// The days someone began and stopped leading a team: they lead from a lead record naming them while
// they are a member, as a team's lead is read on any day, until the team's next record or the end
// of their membership.
export function leadingDays(
  personId: string,
  records: readonly { leadId: string | null; fromDate: string }[],
  memberships: readonly { member: boolean; fromDate: string }[],
): { fromDate: string; leads: boolean }[] {
  const earliestFirst = <Row extends { fromDate: string }>(
    rows: readonly Row[],
  ) =>
    rows.toSorted((first, second) =>
      first.fromDate.localeCompare(second.fromDate),
    );
  const teamLeads = earliestFirst(records);
  const teamMemberships = earliestFirst(memberships);
  const days = [
    ...new Set(
      [...teamLeads, ...teamMemberships].map(({ fromDate }) => fromDate),
    ),
  ].sort();
  const leadsOn = (day: string) =>
    inForceOn(teamLeads, day)?.leadId === personId &&
    inForceOn(teamMemberships, day)?.member === true;
  return days.flatMap((day, place) => {
    const before = days[place - 1];
    const leads = leadsOn(day);
    const led = before !== undefined && leadsOn(before);
    return leads === led ? [] : [{ fromDate: day, leads }];
  });
}

// The reporting lines a reader sees: those in force until today with Past managers' class, those
// from a later day with Future reorganizations'.
export function seenLines<Line extends { fromDate: string }>(
  lines: readonly Line[],
  { today, start }: { today: string; start: string | null },
  sees: { past: boolean; later: boolean },
): Line[] {
  return lines.filter(({ fromDate }) =>
    lineSeen(fromDate, { today, start }, sees),
  );
}
