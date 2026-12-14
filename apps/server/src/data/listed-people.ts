// SPDX-License-Identifier: Apache-2.0

// When a person is current, and who is hidden from each reader by the table that names them. Part of
// the data access layer.

import {
  changes,
  changeSets,
  drafts,
  inChunks,
  people,
  type Reader,
} from "@fathom/db";
import { type ColumnTable, seesEmployment } from "@fathom/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { NotFoundError } from "../errors.ts";
import type { Recorded } from "./draft-records.ts";
import { seenSets } from "./gone-sets.ts";
import { madeInOrder } from "./history-order.ts";
import { noPerson } from "./person-fields.ts";
import { readToday } from "./today.ts";

// Whether a person has a start date still to come on a day.
export const notStarted = (person: Recorded, today: string): boolean =>
  typeof person.startDate === "string" && person.startDate > today;

// Whether a person is current on a day: from their start date until their end date passes, or with
// no start date at all.
export function currentOn(person: Recorded, today: string): boolean {
  const { startDate, endDate } = person;
  return (
    (typeof startDate !== "string" || startDate <= today) &&
    (typeof endDate !== "string" || endDate >= today)
  );
}

// The start and end dates of the people among those given: as they are live, by the draft adding them
// when only drafted, and otherwise the last dates recorded for them that the actor may see, such as
// for someone removed, never another user's private change.
export async function datesOf(
  reader: Reader,
  actor: Actor,
  ids: readonly string[],
): Promise<Map<string, Recorded>> {
  const dates = new Map<string, Recorded>();
  for (const chunk of inChunks([...new Set(ids)])) {
    for (const { id, startDate, endDate } of await reader
      .select({
        id: people.id,
        startDate: people.startDate,
        endDate: people.endDate,
      })
      .from(people)
      .where(inArray(people.id, chunk))) {
      dates.set(id, { startDate, endDate });
    }
  }
  const unknown = () => ids.filter((id) => !dates.has(id));
  for (const chunk of inChunks(unknown())) {
    for (const { recordId, fields } of await reader
      .select({ recordId: drafts.recordId, fields: drafts.fields })
      .from(drafts)
      .where(
        and(
          eq(drafts.recordType, "person"),
          eq(drafts.action, "created"),
          inArray(drafts.recordId, chunk),
        ),
      )) {
      dates.set(recordId, fields);
    }
  }
  for (const chunk of inChunks(unknown())) {
    for (const { recordId, action, field, oldValue, newValue } of await reader
      .select({
        recordId: changes.recordId,
        action: changes.action,
        field: changes.field,
        oldValue: changes.oldValue,
        newValue: changes.newValue,
      })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .where(
        and(
          eq(changes.recordType, "person"),
          inArray(changes.field, ["startDate", "endDate"]),
          inArray(changes.recordId, chunk),
          seenSets(actor),
        ),
      )
      .orderBy(...madeInOrder)) {
      // Removing someone records the dates they had; any other change records the dates it set.
      dates.set(recordId, {
        ...dates.get(recordId),
        [field]: action === "deleted" ? oldValue : newValue,
      });
    }
  }
  return dates;
}

// Whether a table hides a person from a reader who doesn't see start and end dates: those not yet
// started, and, on People and the planned hires it lists, those who have left, whom the plan names as
// retired. A reader who sees dates is shown everyone.
export const hiddenWithoutDates = (
  person: Recorded,
  table: ColumnTable,
  today: string,
): boolean =>
  table === "people" ? !currentOn(person, today) : notStarted(person, today);

// Whether People lists a person today to a reader, judged by the dates given.
export const listedToday = (
  seesDates: boolean,
  person: Recorded,
  today: string,
): boolean => seesDates || !hiddenWithoutDates(person, "people", today);

// Whether People counts a person it doesn't list today as hidden from a reader: someone yet to start,
// as they are live, to a reader who doesn't see dates. Someone only drafted is no row yet, and those
// who have left are listed to no reader unless Show departed brings them back, which needs dates.
export const countedHidden = (
  seesDates: boolean,
  live: Recorded | undefined,
  today: string,
): boolean => !seesDates && live !== undefined && notStarted(live, today);

// The people among those given whom a table hides from a reader, as hiddenWithoutDates sets out.
export async function hiddenPeople(
  reader: Reader,
  viewer: Actor,
  ids: readonly string[],
  table: ColumnTable,
  today: string,
): Promise<Set<string>> {
  if (ids.length === 0 || seesEmployment(viewer)) return new Set();
  return new Set(
    [...(await datesOf(reader, viewer, ids))].flatMap(([id, person]) =>
      hiddenWithoutDates(person, table, today) ? [id] : [],
    ),
  );
}

// Whether People lists a person to the actor today, judged by their dates as read: those of someone
// live, or of the draft adding someone not yet live.
export const listedTo = (actor: Actor, person: Recorded, today: string) =>
  listedToday(seesEmployment(actor), person, today);

// Refuses someone People hides from the actor as no one, so that no refusal tells them the person or
// their drafts exist before their role may see them.
export function refuseHidden(
  actor: Actor,
  person: Recorded,
  today: string,
): void {
  if (!listedTo(actor, person, today)) throw new NotFoundError(noPerson);
}

// Who a table hides from a reader, read once for a whole save however many records ask.
export interface HiddenReader {
  // Whether it can hide anyone.
  hides: boolean;
  among: (ids: readonly string[]) => Promise<ReadonlySet<string>>;
}

export function hiddenReader(
  reader: Reader,
  viewer: Actor,
  table: ColumnTable,
): HiddenReader {
  const hides = !seesEmployment(viewer);
  const read = new Set<string>();
  const hidden = new Set<string>();
  let today: string | undefined;
  return {
    hides,
    among: async (ids) => {
      const unread = hides ? ids.filter((id) => !read.has(id)) : [];
      if (unread.length > 0) {
        today ??= await readToday(reader);
        for (const id of unread) read.add(id);
        for (const id of await hiddenPeople(
          reader,
          viewer,
          unread,
          table,
          today,
        )) {
          hidden.add(id);
        }
      }
      return hidden;
    },
  };
}
