// SPDX-License-Identifier: Apache-2.0

// People's drafts as they stand on a day other than today. Part of the data access layer.

import type { Transaction } from "./changes.ts";
import { datedFieldsOn, withTodaysDetails } from "./dated-changes.ts";
import { type DatedDayField } from "./dated-fields.ts";
import {
  type Draft,
  eachShown,
  type Recorded,
  withShared,
} from "./draft-records.ts";
import { readPlannedValues } from "./coming-values.ts";
import { draftedLineOn, readLines, text } from "./reporting.ts";

// Drafts as they stand on another day: a drafted line counts only from its date, as the Org chart
// draws it, so a manager changed from a later day is no draft on the days before.
export async function draftsOn(
  reader: Transaction,
  stored: ReadonlyMap<string, Draft>,
  live: ReadonlyMap<string, Recorded>,
  {
    today,
    day,
    dated,
  }: { today: string; day: string; dated: readonly DatedDayField[] },
): Promise<Map<string, Draft>> {
  const planned = await readPlannedValues(reader, today);
  const drafts = await withTodaysDetails(reader, stored, today);
  const changesLine = (draft: Draft) =>
    draft.action === "changed" &&
    ("managerId" in draft.fields || "managerFrom" in draft.fields);
  const lines = await readLines(
    reader,
    [...drafts].flatMap(([id, draft]) =>
      withShared(draft).some(changesLine) ? [id] : [],
    ),
  );
  return eachShown(drafts, (id, draft) => {
    const before = live.get(id);
    if (before === undefined) return draft;
    const inForce = datedFieldsOn(draft.fields, {
      day,
      today,
      planned: planned.get(id),
      dated,
    });
    if (!changesLine(draft)) {
      return draft.action !== "changed" || Object.keys(inForce).length > 0
        ? { ...draft, fields: inForce }
        : undefined;
    }
    const rest = Object.fromEntries(
      Object.entries(inForce).filter(
        ([field]) => field !== "managerId" && field !== "managerFrom",
      ),
    );
    const on = draftedLineOn(lines.get(id) ?? [], draft.fields, {
      today,
      day,
    });
    const managerId = on?.inForce?.managerId ?? null;
    const from = on?.inForce?.fromDate ?? on?.drafted.fromDate;
    // Having no manager on the day is unchanged whatever date the drafted line starts from.
    const unchanged =
      from === undefined ||
      (managerId === text(before.managerId) &&
        (managerId === null || from === text(before.managerFrom)));
    // Only what differs from the line live on the day, as a draft holds only the fields it changes.
    const fields = unchanged
      ? rest
      : {
          ...rest,
          ...(managerId === text(before.managerId) ? {} : { managerId }),
          ...(managerId === null || from === text(before.managerFrom)
            ? {}
            : { managerFrom: from }),
        };
    return Object.keys(fields).length === 0 ? undefined : { ...draft, fields };
  });
}
