// SPDX-License-Identifier: Apache-2.0

// A lookup column's cells, read only: for each record its Record column links to, the words of the
// column it shows, as the linked table's own page shows them.

import type { Field, LinkedTable } from "@fathom/shared";
import type { CellChange } from "./cell-kinds.tsx";
import { chosenIds, oneMarkOf, type Renaming } from "./grid-drafts.ts";
import type { CellRecord, Column } from "./record-table.ts";
import type { ColumnSpot } from "./timeline-spots.ts";

// The draft of a linked record that changes the column a lookup shows, and who made it.
export type LinkedDraft = Pick<Renaming, "draft" | "by">;

// The words a linked table's column shows for one of its records, by the record's identifier, empty
// for a record not read.
export interface LookupWords {
  (id: string): string;
  // The draft of the record given that changes the column, where the view shows drafts.
  draftOf?: ((id: string) => LinkedDraft | undefined) | undefined;
  // The value the column holds for the record given, as its own cell holds it, such as a day, for
  // a calculation working from the lookup.
  cellValue?: ((id: string) => unknown) | undefined;
  // Where the record's value falls on a timeline, for a column that marks one.
  spots?: ((id: string) => readonly ColumnSpot[]) | undefined;
}

// The words of each column a lookup may show, by its table and the column's key or identifier, as the
// view shows them or as they are live, or none for a table not read.
export type LookupTexts = (
  table: LinkedTable,
  shows: string,
  asLive?: boolean,
) => LookupWords | undefined;

const joiner = ", ";

// The column's cells, worked out from the Record column it follows, whose drafts mark it too, as do
// the drafts of the records it links to, as a value another record's draft changes.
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
  const asShown = wordsOf(false);
  const shown = shownBy(asShown);
  // Only Live rows ask for live words, so they are worked out on first use.
  let liveShown: ((ids: readonly string[]) => string) | undefined;
  const shownLive = (ids: readonly string[]) =>
    (liveShown ??= shownBy(wordsOf(true)))(ids);
  const draftOf = asShown?.draftOf;
  const spotsIn = (words: LookupWords | undefined, ids: readonly string[]) =>
    ids.flatMap((id) => words?.spots?.(id) ?? []);
  return {
    ...column,
    readOnly: true,
    ...(via === undefined
      ? {}
      : {
          changesWith: [via.key],
          ...(asShown === undefined ? { wordsUnread: true } : {}),
          value: (record: Rec) => shown(chosenIds(via.value(record))),
          live: (draft, record) =>
            shownLive(chosenIds(via.live(draft, record))),
          liveContent: (record: Rec) => shownLive(chosenIds(via.value(record))),
          ...(asShown?.spots === undefined
            ? {}
            : {
                spots: (record: Rec) =>
                  spotsIn(asShown, chosenIds(via.value(record))),
                linkedLiveSpots: (record: Rec) =>
                  spotsIn(wordsOf(true), chosenIds(via.value(record))),
              }),
          ...(draftOf === undefined
            ? {}
            : {
                changedElsewhere: (record: Rec) => {
                  const ids = chosenIds(via.value(record));
                  const mark = oneMarkOf(
                    ids.flatMap((id) => {
                      const linked = draftOf(id);
                      return linked === undefined
                        ? []
                        : [{ ...linked, live: undefined }];
                    }),
                  );
                  return mark === undefined
                    ? undefined
                    : { ...mark, was: shownLive(ids) };
                },
              }),
        }),
  };
}
