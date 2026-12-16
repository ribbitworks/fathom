// SPDX-License-Identifier: Apache-2.0

// What of a private change only set values of a published draft back to live, so has nothing left to
// do once that draft no longer changes them. Part of the data access layer.

import { changedTogether, togetherWith } from "@fathom/shared";
import { detailOfField } from "./dated-changes.ts";
import { type Draft, wantsNoDraft } from "./draft-records.ts";
import { changedTogether as personTogether } from "./person-fields.ts";
import { valueOfDay } from "./private-approved.ts";
import type { Row } from "./private-versions.ts";

// The fields of each kind that mean one thing together, so are spent only together.
const togetherOf = new Map<string, readonly (readonly string[])[]>([
  ...Object.entries(changedTogether),
  ["person", personTogether],
  ["feature-team", [["leadId", "leadFrom", "hireLeadFrom"]]],
]);

// The fields a private change only sets back to live where the published draft, as it is now, leaves
// them live too. Those that mean one thing together, such as a value and its day, are spent together.
export function spentFields(row: Row, published: Draft | undefined): string[] {
  if (
    row.action !== "changed" ||
    (published !== undefined && published.action !== "changed")
  ) {
    return [];
  }
  const together = togetherWith(togetherOf.get(row.recordType) ?? []);
  const meaningOf = (field: string) => together(detailOfField(field))[0];
  const changes = (field: string) =>
    Object.hasOwn(row.fields, field) ||
    (published !== undefined && Object.hasOwn(published.fields, field));
  const named = Object.keys(row.startedFrom);
  const standing = new Set(named.filter(changes).map(meaningOf));
  return named.filter((field) => !standing.has(meaningOf(field)));
}

// Whether a private change, with the fields given spent, changes nothing more.
export const isSpent = (
  row: Row,
  published: Draft | undefined,
  spent: readonly string[],
): boolean =>
  spent.length > 0
    ? spent.length === Object.keys(row.startedFrom).length
    : wantsNoDraft(row) && published === undefined;

// Whether a private change holds no value of its own, only taking back what it started from. It is judged
// without the rest of the published draft, which its maker may not be told of. Taking a day from a
// value it still holds moves that value to today instead.
export function onlyTakesBack(row: Row): boolean {
  const own = Object.keys(row.startedFrom);
  return own.length === 0
    ? wantsNoDraft(row)
    : row.action === "changed" &&
        own.every(
          (field) =>
            !Object.hasOwn(row.fields, field) &&
            !Object.hasOwn(
              row.fields,
              valueOfDay.get(field) ?? detailOfField(field),
            ),
        );
}

// Whether submitting a change takes from the published draft any value it holds.
export const takesValues = (
  row: Pick<Row, "action" | "fields">,
  published: Draft | undefined,
): boolean =>
  row.action === "changed" &&
  published !== undefined &&
  (wantsNoDraft(row) ||
    Object.keys(published.fields).some(
      (field) => !Object.hasOwn(row.fields, field),
    ));
