// SPDX-License-Identifier: Apache-2.0

// A lookup column's cells, read only: for each record its Record column links to, the words of the
// column it shows, as the linked table's own page shows them.

import type { Field, LinkedTable } from "@fathom/shared";
import type { CellChange } from "./cell-kinds.tsx";
import { chosenIds } from "./grid-drafts.ts";
import type { CellRecord, Column } from "./record-table.ts";

// The words a linked table's column shows for one of its records, by the record's identifier, empty
// for a record not read.
export type LookupWords = (id: string) => string;

// The words of each column a lookup may show, by its table and the column's key or identifier, as the
// view shows them or as they are live, or none for a table not read.
export type LookupTexts = (
  table: LinkedTable,
  shows: string,
  asLive?: boolean,
) => LookupWords | undefined;

const joiner = ", ";

// The column's cells, worked out from the Record column it follows, whose drafts mark it too.
export function lookupColumn<Rec extends CellRecord, Change extends CellChange>(
  column: Column<Rec, Change>,
  field: Field,
  via: Column<Rec, Change> | undefined,
  texts: LookupTexts | undefined,
): Column<Rec, Change> {
  const wordsOf = (asLive: boolean) =>
    via?.linksTo === undefined || field.lookupShows == null
      ? undefined
      : texts?.(via.linksTo, field.lookupShows, asLive);
  const shownBy =
    (words: LookupWords | undefined) => (ids: readonly string[]) =>
      words === undefined
        ? ""
        : ids
            .map(words)
            .filter((each) => each !== "")
            .join(joiner);
  const shown = shownBy(wordsOf(false));
  // Only Live rows ask for live words, so they are worked out on first use.
  let liveShown: ((ids: readonly string[]) => string) | undefined;
  const shownLive = (ids: readonly string[]) =>
    (liveShown ??= shownBy(wordsOf(true)))(ids);
  return {
    ...column,
    readOnly: true,
    ...(via === undefined
      ? {}
      : {
          changesWith: [via.key],
          value: (record: Rec) => shown(chosenIds(via.value(record))),
          live: (draft, record) =>
            shownLive(chosenIds(via.live(draft, record))),
        }),
  };
}
