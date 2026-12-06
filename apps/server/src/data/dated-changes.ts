// SPDX-License-Identifier: Apache-2.0

// The days a change to a person gives the details that change over time, Position and Has reports,
// checked as a change of manager's day is, and a person's draft as it stands on another day. Part of
// the data access layer.

import { changesValuesOn, type ClassAccess } from "@fathom/shared";
import { BadRequestError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import { todaysDetails } from "./dated-values.ts";

// Each detail that changes over time, with the field its day is kept in.
export const datedDayFields = [
  ["positionId", "positionFrom"],
  ["isManager", "isManagerFrom"],
] as const;

// Taking back a plan changes only its day, which is still a change of its detail.
export const detailOfField = (field: string): string =>
  datedDayFields.find(([, dayField]) => dayField === field)?.[0] ?? field;

// The days a change gives its dated details, to keep in the draft: a detail changed with no day, or
// with today, takes effect today and keeps none, so a day kept from an earlier change goes. A day comes
// only with its detail, and another day needs the role's right to change values then, within the
// person's employment, and someone already added, since one drafted to be added has no values before.
export function datedDays(
  actor: ClassAccess,
  change: Readonly<Record<string, unknown>>,
  {
    start,
    end,
    added,
    current = new Map(),
  }: {
    start: string | null;
    end: string | null;
    added: boolean;
    // The day each detail in force today took effect from.
    current?: ReadonlyMap<string, string | null>;
  },
  today: string,
): Recorded {
  const days: Recorded = {};
  for (const [field, dayField] of datedDayFields) {
    // The fields are the fixed ones named above.
    /* eslint-disable security/detect-object-injection */
    const day = change[dayField];
    if (change[field] === undefined) {
      if (day !== undefined) {
        throw new BadRequestError("A day comes only with the change it dates");
      }
      continue;
    }
    if (typeof day !== "string" || day === today) {
      days[dayField] = undefined;
      continue;
    }
    if (added) {
      throw new BadRequestError(
        "Someone not yet added takes their values from their start",
      );
    }
    if (!changesValuesOn(actor, day, today)) {
      throw new BadRequestError(
        day > today
          ? "This role can't plan this change on a later day"
          : "This role can't make this change on an earlier day",
      );
    }
    // A change takes the place of the value in force today, never one before it, as a line's does.
    const currentFrom = current.get(field);
    if (typeof currentFrom === "string" && day < currentFrom) {
      throw new BadRequestError(
        `This value has been in force since ${currentFrom}. Choose a day from then`,
      );
    }
    if (start !== null && day < start) {
      throw new BadRequestError(
        `This person starts on ${start}. Choose a day from then`,
      );
    }
    if (end !== null && day > end) {
      throw new BadRequestError(
        `This person's end date is ${end}. Choose a day by then`,
      );
    }
    days[dayField] = day;
    /* eslint-enable security/detect-object-injection */
  }
  return days;
}

// A changed person's draft fields as they stand on a day: a dated detail counts from its day, or
// from today with none, until a row the person already has from a later day, so a change from a
// later day is no draft on the days before, nor after a plan already approved past it.
export function datedFieldsOn(
  fields: Recorded,
  {
    day,
    today,
    planned,
  }: {
    day: string;
    today: string;
    planned?: ReadonlyMap<string, readonly { fromDate: string }[]> | undefined;
  },
): Recorded {
  const notInForce = new Set<string>(
    datedDayFields.flatMap(([field, dayField]) => {
      // The fields are the dated details' own.
      // eslint-disable-next-line security/detect-object-injection
      const given = fields[dayField];
      const from = typeof given === "string" ? given : today;
      const overridden = (planned?.get(field) ?? []).some(
        ({ fromDate }) => fromDate > from && fromDate <= day,
      );
      return (field in fields || dayField in fields) &&
        (day < from || overridden)
        ? [field, dayField]
        : [];
    }),
  );
  return Object.fromEntries(
    Object.entries(fields).filter(([field]) => !notInForce.has(field)),
  );
}

// The dated details a changed draft gives a day for but holds no value of, since it keeps only what
// differs from today, as a plan taken back by choosing today's value again does.
const detailsHeldAsToday = (draft: Draft): string[] =>
  draft.action === "changed"
    ? datedDayFields.flatMap(([field, dayField]) =>
        dayField in draft.fields && !(field in draft.fields) ? [field] : [],
      )
    : [];

// A draft on another day, holding today's value of each dated detail it gives only a day for, which
// differs from the value on that day.
export function withDetailsHeld(draft: Draft, today: Recorded): Draft {
  const held = detailsHeldAsToday(draft);
  if (held.length === 0) return draft;
  return {
    ...draft,
    fields: {
      // The fields are the dated details' own.
      // eslint-disable-next-line security/detect-object-injection
      ...Object.fromEntries(held.map((field) => [field, today[field]])),
      ...draft.fields,
    },
  };
}

// People's drafts on another day, each with today's value of a dated detail it gives only a day for.
export async function withTodaysDetails(
  reader: Pick<Transaction, "select">,
  drafts: ReadonlyMap<string, Draft>,
  today: string,
): Promise<Map<string, Draft>> {
  const todays = await todaysDetails(
    reader,
    [...drafts].flatMap(([id, draft]) =>
      detailsHeldAsToday(draft).length > 0 ? [id] : [],
    ),
    today,
  );
  return new Map(
    [...drafts].map(([id, draft]): [string, Draft] => [
      id,
      withDetailsHeld(draft, todays.get(id) ?? {}),
    ]),
  );
}
