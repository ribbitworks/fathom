// SPDX-License-Identifier: Apache-2.0

// A person's draft on their timeline: the changes it makes or takes away, as the reader sees it. Part
// of the data access layer.

import { listItems, people } from "@fathom/db";
import {
  inForceOn,
  type TimelineChange,
  type TimelineDay,
  type TimelineRecord,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { columnsWithAdded } from "./added-columns.ts";
import type { Transaction } from "./changes.ts";
import { readPersonDrafts } from "./drafts.ts";
import { datedDayFields } from "./dated-changes.ts";
import {
  byFieldOrder,
  type DatedSource,
  type TimelineSources,
} from "./person-timeline.ts";
import { seesPersonField } from "./person-tiers.ts";
import { daysSeen, lineSeen, withoutUnseenDays } from "./planned-lines.ts";
import { draftedLines, lineFields } from "./reporting.ts";

// A draft's mark on a change, as the reader sees the draft.
export type DraftMark = Omit<NonNullable<TimelineChange["draft"]>, "removed">;

// A change, told apart from others by what it changes, whoever else it was made for, so the same
// change with or without a draft is one.
const changeKey = ({ field, value, was, part, team }: TimelineChange) =>
  JSON.stringify([field, value, was, part, team?.id]);

// The days a person's draft gives their timeline, from the days without it: a change only the draft
// makes is marked with it, and a change it takes away stays, marked as removed by it.
export function withDraftMarks(
  live: readonly TimelineDay[],
  drafted: readonly TimelineDay[],
  mark: DraftMark,
): TimelineDay[] {
  const changesOn = (days: readonly TimelineDay[]) =>
    new Map(days.map(({ day, changes }) => [day, changes]));
  const liveOn = changesOn(live);
  const draftedOn = changesOn(drafted);
  const keysOf = (changes: readonly TimelineChange[] | undefined) =>
    new Set((changes ?? []).map(changeKey));
  const days = [...new Set([...liveOn.keys(), ...draftedOn.keys()])].sort();
  return days.map((day) => {
    const liveKeys = keysOf(liveOn.get(day));
    const draftedKeys = keysOf(draftedOn.get(day));
    const made = (draftedOn.get(day) ?? []).map((change) =>
      liveKeys.has(changeKey(change)) ? change : { ...change, draft: mark },
    );
    const takenAway = (liveOn.get(day) ?? [])
      .filter((change) => !draftedKeys.has(changeKey(change)))
      .map((change) => ({
        ...change,
        draft: { ...mark, removed: true as const },
      }));
    return { day, changes: [...made, ...takenAway].toSorted(byFieldOrder) };
  });
}

// The days of the lines only a person's draft holds that the reader sees, as a live line's day is
// seen: a planned one with Future reorganizations, any other with Past managers.
export function draftedLineDays(
  live: readonly { fromDate: string }[],
  drafted: readonly { fromDate: string }[],
  person: { today: string; start: string | null },
  sees: { past: boolean; later: boolean },
): string[] {
  const liveDays = new Set(live.map(({ fromDate }) => fromDate));
  return drafted
    .map(({ fromDate }) => fromDate)
    .filter(
      (fromDate) => !liveDays.has(fromDate) && lineSeen(fromDate, person, sees),
    );
}

// A dated detail's values with a drafted value in place from its day, today's when it gives none.
function withDrafted<Value>(
  values: readonly { fromDate: string | null; value: Value }[],
  value: Value,
  day: string,
): { fromDate: string | null; value: Value }[] {
  // The values are in order, the first from no day.
  const before = (fromDate: string | null) =>
    fromDate === null || fromDate < day;
  return [
    ...values.filter(({ fromDate }) => before(fromDate)),
    { fromDate: day, value },
    ...values.filter(({ fromDate }) => !before(fromDate) && fromDate !== day),
  ];
}

const dayOf = (value: unknown): string | null =>
  typeof value === "string" ? value : null;

// What a person's timeline is made from as their draft's fields make it, the records the draft names
// given by name.
export function draftedSources(
  sources: TimelineSources,
  fields: Readonly<Record<string, unknown>>,
  {
    today,
    manager,
    position,
  }: {
    today: string;
    manager: TimelineRecord | undefined;
    position: TimelineRecord | undefined;
  },
): TimelineSources {
  // The manager the draft names, or one a line already names, as a draft giving a day alone moves
  // a live line's manager to it.
  const lineManager = (managerId: string): TimelineRecord | null =>
    [manager, ...sources.lines.map((line) => line.manager)].find(
      (named) => named?.id === managerId,
    ) ?? null;
  const lines =
    "managerId" in fields || "managerFrom" in fields
      ? draftedLines(
          sources.lines.map(({ fromDate, manager: held }) => ({
            fromDate,
            managerId: held?.id ?? null,
          })),
          fields,
          today,
        ).map(({ fromDate, managerId }) => {
          const kept = sources.lines.find(
            (line) =>
              line.fromDate === fromDate &&
              (line.manager?.id ?? null) === managerId,
          );
          return (
            kept ?? {
              fromDate,
              manager: managerId === null ? null : lineManager(managerId),
              others: 0,
            }
          );
        })
      : sources.lines;
  // A draft keeps only what differs from today, so one giving a day alone, as taking back a plan
  // does, holds today's value from it.
  const drafted = <Value>(
    source: DatedSource<Value>,
    given: Value | undefined,
    dayField: string,
  ): DatedSource<Value> => {
    // The field is one of the dated details' day fields.
    // eslint-disable-next-line security/detect-object-injection
    const day = dayOf(fields[dayField]);
    const value =
      given ??
      (day === null ? undefined : inForceOn(source.values, today)?.value);
    return value === undefined
      ? source
      : {
          ...source,
          values: withDrafted(source.values, value, day ?? today),
        };
  };
  return {
    ...sources,
    ...("startDate" in fields ? { start: dayOf(fields.startDate) } : {}),
    ...("endDate" in fields ? { end: dayOf(fields.endDate) } : {}),
    lines,
    positions: drafted(sources.positions, position, "positionFrom"),
    managerMarks: drafted(
      sources.managerMarks,
      typeof fields.isManager === "boolean" ? fields.isManager : undefined,
      "isManagerFrom",
    ),
  };
}

// The fields of a person's draft a timeline shows: the dates, the reporting line, and the details
// that change over time with their days.
const timelineFields = new Set<string>([
  "startDate",
  "endDate",
  ...lineFields,
  ...datedDayFields.flat(),
]);

// A person's draft of a change, as the reader sees it: the fields a timeline shows, of the classes
// and days the reader sees, with the draft's state, and the manager and position it names.
export async function draftOf(
  reader: Transaction,
  actor: Actor,
  personId: string,
  { today, start }: { today: string; start: string | null },
): Promise<
  | {
      fields: Record<string, unknown>;
      mark: DraftMark;
      manager: TimelineRecord | undefined;
      position: TimelineRecord | undefined;
    }
  | undefined
> {
  const stored = (
    await readPersonDrafts(reader, [personId], actor.user.id)
  ).get(personId);
  if (stored?.action !== "changed") return undefined;
  const draft = withoutUnseenDays(
    new Map([[personId, stored]]),
    () => start,
    today,
    daysSeen(actor),
  ).get(personId);
  if (draft === undefined) return undefined;
  const sees = seesPersonField(
    actor,
    await columnsWithAdded(reader, actor.user.id),
    [draft.fields],
  );
  const fields = Object.fromEntries(
    Object.entries(draft.fields).filter(
      ([field]) => timelineFields.has(field) && sees(field),
    ),
  );
  if (Object.keys(fields).length === 0) return undefined;
  const managerId =
    typeof fields.managerId === "string" ? fields.managerId : undefined;
  const [manager] =
    managerId === undefined
      ? []
      : await reader
          .select({ id: people.id, name: people.preferredName })
          .from(people)
          .where(eq(people.id, managerId));
  const positionId =
    typeof fields.positionId === "string" ? fields.positionId : undefined;
  const [position] =
    positionId === undefined
      ? []
      : await reader
          .select({ id: listItems.id, name: listItems.label })
          .from(listItems)
          .where(eq(listItems.id, positionId));
  return {
    fields,
    mark: { state: draft.state, unpublished: draft.unpublished === true },
    manager,
    position,
  };
}
