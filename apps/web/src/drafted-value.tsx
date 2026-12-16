// SPDX-License-Identifier: Apache-2.0

// A value in a record's row as its draft marks it, and the same value in the record's Live row.

import type { Tier } from "@fathom/shared";
import type { ReactNode } from "react";
import {
  changedValue,
  type DraftLike,
  type Was,
  wasWords,
} from "./draft-marks.ts";
import {
  DraftedItem,
  EmptyLive,
  EmptySide,
  MarkedItem,
} from "./status-mark.tsx";

export type ValueDraft =
  (DraftLike & { changed: readonly string[]; live: object }) | undefined;

// What a value was before its draft changed it, in words for the draft's tip, from the draft's live
// value of its first field, where the draft changes that field.
function wasOf(
  draft: ValueDraft,
  field: string | undefined,
  name: string | undefined,
): Was | undefined {
  if (draft === undefined || field === undefined || name === undefined) {
    return undefined;
  }
  if (!draft.changed.includes(field)) return undefined;
  const before: unknown = new Map<string, unknown>(
    Object.entries(draft.live),
  ).get(field);
  return wasWords(typeof before === "string" ? before : "");
}

// A value in a record's row as its draft marks it, in the Draft view around it: the draft's dot
// before it where the draft changes it, naming what it was, or, live only, Live's while that draft
// waits. A value the draft empties is its dot alone.
export function DraftedValue({
  draft,
  fields,
  named,
  emptied,
  dataClass,
  children,
}: {
  // The record's draft, whatever the view.
  draft: ValueDraft;
  // The record's fields the value shows, the first holding the value.
  fields: readonly string[];
  // The value's name, such as Name, given where its tip says what it was.
  named?: string | undefined;
  // Whether the value is empty.
  emptied?: boolean | undefined;
  dataClass?: Tier | undefined;
  children?: ReactNode;
}) {
  const changed = changedValue(draft, ...fields);
  return (
    <DraftedItem
      draft={changed}
      was={wasOf(draft, fields[0], named)}
      emptied={emptied}
      dataClass={dataClass}
    >
      {emptied === true && changed !== undefined ? <EmptySide /> : children}
    </DraftedItem>
  );
}

// A record's name in a heading: marked by the draft that renames it as a changed value is, and by
// one that adds or removes the record as the record is.
export function DraftedName({
  draft,
  children,
}: {
  draft: ValueDraft;
  children: ReactNode;
}) {
  return (
    <DraftedItem draft={draft?.action === "changed" ? undefined : draft}>
      <DraftedValue draft={draft} fields={["name"]} named="Name">
        {children}
      </DraftedValue>
    </DraftedItem>
  );
}

// The same value in the record's Live row, under its draft row: a green dot before it where the draft
// changes it, alone where the value was empty.
export function LiveValue({
  draft,
  fields,
  emptied,
  children,
}: {
  draft: ValueDraft;
  fields: readonly string[];
  // Whether the value is empty.
  emptied?: boolean | undefined;
  children?: ReactNode;
}) {
  const changed = changedValue(draft, ...fields) !== undefined;
  return (
    <>
      <MarkedItem tone={changed ? "live" : undefined}>
        {emptied === true && changed ? <EmptySide /> : children}
      </MarkedItem>
      {emptied === true && changed && <EmptyLive />}
    </>
  );
}
