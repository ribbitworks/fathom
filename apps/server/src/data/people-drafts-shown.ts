// SPDX-License-Identifier: Apache-2.0

// The People table's drafts as today shows them: coming lines, and who edited each field. Part of
// the data access layer.

import { fieldOfValue } from "@fathom/db";
import { comingDayField, comingValueField } from "@fathom/shared";
import type { Transaction } from "./changes.ts";
import type { Draft, Recorded } from "./draft-records.ts";
import type { Maker } from "./draft-makers.ts";
import { detailOfField, valueDayField } from "./dated-changes.ts";
import { plannedAsComing, withComingLine } from "./planned-lines.ts";
import { readLines } from "./reporting.ts";
import { valueField } from "./values.ts";
import { changedTogether } from "./person-fields.ts";

// Each field's editor, with the fields changed together, and Next change credited to whoever changed
// the day that moved it.
export function withLineEditors(
  maker: Maker | undefined,
  nextBy: string | undefined,
): Maker | undefined {
  if (maker === undefined) return undefined;
  const editors = new Map(maker.fieldEditors);
  // A column's value and day, and its coming value and day today, are one change too.
  const columnIds = new Set(
    [...editors.keys()].flatMap(
      (field) => fieldOfValue(detailOfField(field)) ?? [],
    ),
  );
  for (const keys of [
    ...changedTogether,
    ...[...columnIds].map((id) => [
      valueField(id),
      valueDayField(id),
      comingValueField(id),
      comingDayField(id),
    ]),
  ]) {
    const editor = keys.find((field) => editors.has(field));
    if (editor === undefined) continue;
    for (const field of keys) {
      // The editor is one of the fields held, just found.
      if (!editors.has(field)) {
        editors.set(field, editors.get(editor) as string | null);
      }
    }
  }
  if (nextBy !== undefined) {
    // The field is one the draft changes, so it has an editor.
    editors.set("nextChange", editors.get(nextBy) as string | null);
  }
  return { ...maker, fieldEditors: editors };
}

// People and their drafts as today shows them to a reader who sees future reorganizations: each
// person with their coming manager, and a change of manager planned for a later day as a change to it.
export async function withComingLines(
  reader: Transaction,
  live: ReadonlyMap<string, Recorded>,
  drafts: ReadonlyMap<string, Draft>,
  today: string,
): Promise<{ live: Map<string, Recorded>; drafts: Map<string, Draft> }> {
  const lines = await readLines(reader);
  const linesOf = (id: string) => lines.get(id) ?? [];
  return {
    live: new Map(
      [...live].map(([id, person]) => [
        id,
        withComingLine(person, linesOf(id), today),
      ]),
    ),
    drafts: new Map(
      [...drafts].map(([id, draft]): [string, Draft] => {
        const person = live.get(id);
        return [
          id,
          person === undefined
            ? draft
            : plannedAsComing(draft, person, linesOf(id), today),
        ];
      }),
    ),
  };
}
