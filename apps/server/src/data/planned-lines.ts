// SPDX-License-Identifier: Apache-2.0

// Changes of manager planned for a later day, which only those who see future reorganizations are
// told of. Part of the data access layer.

import type { Reader } from "@fathom/db";
import { type ClassAccess, seesField } from "@fathom/shared";
import type { Actor } from "../access.ts";
import { datedDayFieldsIn } from "./dated-changes.ts";
import { type Draft, eachShown, type Recorded } from "./draft-records.ts";
import { readPersonDrafts } from "./drafts.ts";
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

// What a reader sees of drafts dated to another day: a reporting line planned for a later day needs
// future reorganizations, one from an earlier day past managers; a Position or Has reports planned for
// a later day needs planned values, one from an earlier day past values.
export interface DaysSeen {
  futureReorganizations: boolean;
  managerHistory: boolean;
  plannedValues: boolean;
  pastValues: boolean;
}

// The days a reader sees, by the classes they see.
export const daysSeen = (access: ClassAccess): DaysSeen => ({
  futureReorganizations: seesField(access, "futureReorganizations"),
  managerHistory: seesField(access, "managerHistory"),
  plannedValues: seesField(access, "plannedValues"),
  pastValues: seesField(access, "pastValues"),
});

// Whether a reader is shown every dated change of a person's draft, so is left none out.
export const seesEveryDay = (access: ClassAccess): boolean =>
  Object.values(daysSeen(access)).every(Boolean);

// A person's draft without the changes dated to a day the reader doesn't see: one drafted to be added
// loses them too, and a change left with nothing is none. A draft losing any loses its rejection's
// reason too, which may name them. The person's start, as recorded, tells a planned line from a first
// one, which is neither.
export function withoutUnseenDay(
  draft: Draft,
  recordedStart: string | null | undefined,
  today: string,
  sees: DaysSeen,
): Draft | undefined {
  if (draft.action === "deleted") return draft;
  const start = text(
    "startDate" in draft.fields || draft.action === "created"
      ? draft.fields.startDate
      : recordedStart,
  );
  const seenOn = (day: string, later: boolean, earlier: boolean) =>
    day > today ? later : day < today ? earlier : true;
  const lineFrom = text(draft.fields.managerFrom);
  const unseen = new Set<string>([
    ...(lineFrom !== null &&
    lineFrom !== start &&
    !seenOn(lineFrom, sees.futureReorganizations, sees.managerHistory)
      ? lineFields
      : []),
    ...datedDayFieldsIn(draft.fields).flatMap(([field, dayField]) => {
      // The fields are the dated details' own.
      // eslint-disable-next-line security/detect-object-injection
      const day = text(draft.fields[dayField]);
      return day !== null && !seenOn(day, sees.plannedValues, sees.pastValues)
        ? [field, dayField]
        : [];
    }),
  ]);
  if (unseen.size === 0) return draft;
  const fields = Object.fromEntries(
    Object.entries(draft.fields).filter(([field]) => !unseen.has(field)),
  );
  return draft.action === "changed" && Object.keys(fields).length === 0
    ? undefined
    : { ...draft, fields, reason: null };
}

// The same for people's drafts, each with the published one beneath a private change.
export const withoutUnseenDays = (
  drafts: ReadonlyMap<string, Draft>,
  startOf: (id: string) => string | null | undefined,
  today: string,
  sees: DaysSeen,
): Map<string, Draft> =>
  eachShown(drafts, (id, draft) =>
    withoutUnseenDay(draft, startOf(id), today, sees),
  );

// People's drafts as a reader is told of them, those given or everyone's. What they aren't told of
// leaves the submitted draft before their own change is laid over it, so their own keeps its day.
export async function readPersonDraftsSeen(
  reader: Reader,
  ids: readonly string[] | undefined,
  actor: Actor,
  {
    startOf,
    today,
    shown = false,
  }: {
    startOf: (id: string) => string | null | undefined;
    today: string;
    shown?: boolean;
  },
): Promise<Map<string, Draft>> {
  const sees = daysSeen(actor);
  const read = await readPersonDrafts(reader, ids, actor.user.id, {
    shown,
    beneathOwn: (submitted, id) =>
      withoutUnseenDay(submitted, startOf(id), today, sees),
  });
  return withoutUnseenDays(read, startOf, today, sees);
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
