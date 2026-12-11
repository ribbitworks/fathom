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
import { inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { stableJson, type Transaction } from "./changes.ts";
import type { Draft } from "./draft-records.ts";
import { readPersonDrafts } from "./drafts.ts";
import {
  datedDayFields,
  datedDayFieldsOf,
  valueDayField,
} from "./dated-changes.ts";
import { heldValueOf } from "./person-fields.ts";
import {
  byFieldOrder,
  type DatedSource,
  type TimelineSources,
} from "./person-timeline.ts";
import { seesPersonField } from "./person-tiers.ts";
import { type TableColumns, valueField } from "./values.ts";
import { daysSeen, lineSeen, withoutUnseenDays } from "./planned-lines.ts";
import { draftedLines, lineFields } from "./reporting.ts";

// A draft's mark on a change, as the reader sees the draft.
export type DraftMark = Omit<NonNullable<TimelineChange["draft"]>, "removed">;

// A change, told apart from others by what it changes, whoever else it was made for, so the same
// change with or without a draft is one.
const changeKey = ({
  field,
  value,
  was,
  part,
  team,
  column,
  columnValue,
  columnWas,
}: TimelineChange) =>
  stableJson([
    field,
    value,
    was,
    part,
    team?.id,
    column?.id,
    columnValue,
    columnWas,
  ]);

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
      given !== undefined
        ? given
        : day === null
          ? undefined
          : inForceOn(source.values, today)?.value;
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
    ...(sources.columns === undefined
      ? {}
      : {
          columns: sources.columns.map(({ column, source }) => {
            const field = valueField(column.id);
            return {
              column,
              source: drafted(
                source,
                field in fields
                  ? // The field is the column's own.
                    // eslint-disable-next-line security/detect-object-injection
                    heldValueOf(column.id, fields[field])
                  : undefined,
                valueDayField(column.id),
              ),
            };
          }),
        }),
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

// What a person's timeline shows of their draft: the fields it holds, with its state, and the
// manager and position it names.
export interface TimelineDraft {
  fields: Record<string, unknown>;
  mark: DraftMark;
  manager: TimelineRecord | undefined;
  position: TimelineRecord | undefined;
}

// What a caller already read for the reader, so reading drafts for timelines doesn't read it again:
// every person's drafts the reader may see, and the people's columns with the reader's added ones.
export interface DraftReads {
  drafts?: ReadonlyMap<string, Draft>;
  columns: TableColumns;
}

// People's drafts of a change, as the reader sees them: the fields a timeline shows, of the classes
// and days the reader sees, with each draft's state, and the managers and positions they name.
export async function draftsOf(
  reader: Transaction,
  actor: Actor,
  startOf: ReadonlyMap<string, string | null>,
  today: string,
  read: DraftReads,
): Promise<Map<string, TimelineDraft>> {
  const all =
    read.drafts ??
    (await readPersonDrafts(reader, [...startOf.keys()], actor.user.id));
  const stored = new Map(
    [...all].filter(
      ([id, draft]) => startOf.has(id) && draft.action === "changed",
    ),
  );
  // Most people have no draft, and their timeline needs none of the reads that shown drafts take.
  return stored.size === 0
    ? new Map()
    : shownDrafts(reader, actor, stored, { startOf, today, read });
}

// The drafts stored that change a timeline field the reader sees, with the manager and position
// each names.
async function shownDrafts(
  reader: Transaction,
  actor: Actor,
  stored: ReadonlyMap<string, Draft>,
  {
    startOf,
    today,
    read,
  }: {
    startOf: ReadonlyMap<string, string | null>;
    today: string;
    read: DraftReads;
  },
): Promise<Map<string, TimelineDraft>> {
  const drafts = withoutUnseenDays(
    stored,
    (id) => startOf.get(id),
    today,
    daysSeen(actor),
  );
  const { columns } = read;
  const columnFields = new Set(datedDayFieldsOf(columns).flat());
  const shown = new Map(
    [...drafts].flatMap(([id, draft]) => {
      const sees = seesPersonField(actor, columns, [draft.fields]);
      const fields = Object.fromEntries(
        Object.entries(draft.fields).filter(
          ([field]) =>
            (timelineFields.has(field) || columnFields.has(field)) &&
            sees(field),
        ),
      );
      return Object.keys(fields).length === 0
        ? []
        : [[id, { draft, fields }] as const];
    }),
  );
  const named = (field: string) => [
    ...new Set(
      [...shown.values()].flatMap(({ fields }) =>
        // The field is one of the two fixed fields below.
        // eslint-disable-next-line security/detect-object-injection
        typeof fields[field] === "string" ? [fields[field]] : [],
      ),
    ),
  ];
  const managerIds = named("managerId");
  const positionIds = named("positionId");
  const managers = new Map(
    (managerIds.length === 0
      ? []
      : await reader
          .select({ id: people.id, name: people.preferredName })
          .from(people)
          .where(inArray(people.id, managerIds))
    ).map((manager) => [manager.id, manager]),
  );
  const positions = new Map(
    (positionIds.length === 0
      ? []
      : await reader
          .select({ id: listItems.id, name: listItems.label })
          .from(listItems)
          .where(inArray(listItems.id, positionIds))
    ).map((position) => [position.id, position]),
  );
  return new Map(
    [...shown].map(([id, { draft, fields }]) => [
      id,
      {
        fields,
        mark: { state: draft.state, unpublished: draft.unpublished === true },
        manager:
          typeof fields.managerId === "string"
            ? managers.get(fields.managerId)
            : undefined,
        position:
          typeof fields.positionId === "string"
            ? positions.get(fields.positionId)
            : undefined,
      },
    ]),
  );
}
