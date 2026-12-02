// SPDX-License-Identifier: Apache-2.0

// Which states a user's private changes are read with, by the kinds of record they change. Part of
// the data access layer.

import type { DraftKind, RecordType } from "@fathom/shared";
import { isRecordType } from "./records.ts";

interface Needs {
  lists: boolean;
  columns: boolean;
}

// The states each kind kept outside the plan's records is read with: its own, and any its changes
// are named by, as an unnamed planned hire is by its position. A column draws on a list.
const needsByKind: Record<Exclude<DraftKind, RecordType>, Needs> = {
  person: { lists: false, columns: false },
  "planned-hire": { lists: true, columns: false },
  "feature-team": { lists: false, columns: false },
  list: { lists: true, columns: false },
  "list-item": { lists: true, columns: false },
  "choice-order": { lists: true, columns: false },
  field: { lists: true, columns: true },
};

const needsOf = new Map<string, Needs>(Object.entries(needsByKind));

// Each state is read only for a change of its kinds, or one named by them. A change goes together
// only with the user's own other changes, such as a person's with a choice the user added, and
// those bring their own states with them.
export function statesNeeded(
  recordTypes: readonly string[],
): Needs & { records: boolean } {
  const needs = recordTypes.flatMap((type) => needsOf.get(type) ?? []);
  return {
    lists: needs.some(({ lists }) => lists),
    columns: needs.some(({ columns }) => columns),
    records: recordTypes.some(isRecordType),
  };
}
