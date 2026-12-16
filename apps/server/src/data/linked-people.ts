// SPDX-License-Identifier: Apache-2.0

// People linked by Record columns whom a table hides from a role: left out of every value and draft it
// is sent, and kept when it saves one. Every kind of record uses these rules. Part of the
// data access layer.

import type { Reader } from "@fathom/db";
import {
  type ColumnTable,
  draftSight,
  type DraftSight,
  seesEmployment,
} from "@fathom/shared";
import type { Actor } from "../access.ts";
import { linkedPeopleChanged, linkedPeopleOf } from "./column-types.ts";
import {
  type Draft,
  drafted,
  draftFields,
  type Recorded,
} from "./draft-records.ts";
import { hiddenPeople } from "./listed-people.ts";
import { seesPersonField } from "./person-tiers.ts";
import type { TableColumns } from "./values.ts";

// The kinds of record whose Record columns can link to people, by the table that shows them.
const linkingTables: ReadonlyMap<string, ColumnTable> = new Map([
  ["person", "people"],
  ["planned-hire", "people"],
  // A private page names people as People does.
  ["private-row", "people"],
  ["feature", "features"],
  ["activity", "activities"],
]);

export const linkingTableOf = (kind: string): ColumnTable | undefined =>
  linkingTables.get(kind);

// The records of one kind, live and drafted.
interface Records {
  live: Map<string, Recorded>;
  drafts: Map<string, Draft>;
}

// The same as a role is shown them, with the drafts that also change what it isn't shown, and, apart
// from them, the published drafts beneath the user's own changes that do.
export interface ShownRecords extends Records {
  partlySeen: ReadonlySet<string>;
  sharedPartlySeen: ReadonlySet<string>;
}

// Whether a change to a value links, or no longer links, only people hidden.
export function changesOnlyHidden(
  before: unknown,
  after: unknown,
  hidden: ReadonlySet<string>,
): boolean {
  const changed = linkedPeopleChanged(before, after);
  return changed.length > 0 && changed.every((id) => hidden.has(id));
}

// Whether keeping one value in place of another takes away a link to someone hidden.
export const losesHidden = (
  kept: unknown,
  replaced: unknown,
  hidden: ReadonlySet<string>,
): boolean => {
  const keeping = linkedPeopleOf(kept);
  return linkedPeopleOf(replaced).some(
    (id) => hidden.has(id) && !keeping.includes(id),
  );
};

// A column's links as a role's save makes them, given those it asked for, those there before, and,
// for a column taking one, those beneath its own change, as published and then live. The role was
// shown no hidden person, so asking for none of them doesn't take them away, even where it had chosen
// someone else in their place.
export function linksSaved(
  asked: readonly string[],
  [before, ...beneath]: readonly [readonly string[], ...(readonly string[])[]],
  hidden: ReadonlySet<string>,
  multiple: boolean,
): string[] {
  const keptIn = (links: readonly string[]) =>
    links.filter((id) => hidden.has(id));
  if (multiple) return [...new Set([...asked, ...keptIn(before)])];
  if (asked.length > 0) return [...asked];
  // A version linking to nobody was emptied by someone who saw who was there.
  const standing = [before, ...beneath].find(
    (links) => links.length === 0 || keptIn(links).length > 0,
  );
  return keptIn(standing ?? []);
}

// A column's links with a role's own additions and removals made to the value others see now.
export function linksMerged({
  was,
  mine,
  theirs,
}: Readonly<Record<"was" | "mine" | "theirs", unknown>>): string[] {
  const [before, own] = [linkedPeopleOf(was), linkedPeopleOf(mine)];
  const kept = linkedPeopleOf(theirs).filter(
    (id) => own.includes(id) || !before.includes(id),
  );
  const added = own.filter((id) => !before.includes(id));
  // In the order links are read back in, so a value saved again unchanged compares equal.
  return [...new Set([...kept, ...added])].sort();
}

// A value without the people hidden, or undefined when it links to nobody else.
function shownValue(value: unknown, hidden: ReadonlySet<string>): unknown {
  const linked = linkedPeopleOf(value);
  const people = linked.filter((id) => !hidden.has(id));
  if (people.length === linked.length) return value;
  return people.length === 0 ? undefined : { people };
}

const shownRecord = (record: Recorded, hidden: ReadonlySet<string>): Recorded =>
  Object.fromEntries(
    Object.entries(record).flatMap(([field, value]) => {
      const shown = shownValue(value, hidden);
      return shown === undefined ? [] : [[field, shown]];
    }),
  );

// A draft without the people hidden, or undefined when it changes nothing else, and whether it
// changes any of them. Its rejection's reason, which may name them, then goes too.
function shownDraft(
  live: Recorded | undefined,
  draft: Draft,
  hidden: ReadonlySet<string>,
): { draft: Draft | undefined; part: boolean } {
  const before = new Map(Object.entries(live ?? {}));
  const after = new Map(Object.entries(draft.fields));
  const part = draftFields(live, draft).some((field) =>
    linkedPeopleChanged(before.get(field), after.get(field)).some((id) =>
      hidden.has(id),
    ),
  );
  const fields = Object.fromEntries(
    [...after].flatMap(([field, value]): [string, unknown][] => {
      if (changesOnlyHidden(before.get(field), value, hidden)) return [];
      const shown = shownValue(value, hidden);
      // A value left linking to nobody shown is drafted as emptied.
      return [[field, shown === undefined ? [] : shown]];
    }),
  );
  if (!part) return { draft: { ...draft, fields }, part };
  return {
    draft:
      draft.action === "changed" && Object.keys(fields).length === 0
        ? undefined
        : { ...draft, fields, reason: null },
    part,
  };
}

// Records as a role is shown them, given the people hidden from it: as they are where nobody is.
export function recordsShown(
  { live, drafts }: Records,
  hidden: ReadonlySet<string>,
): ShownRecords {
  const partlySeen = new Set<string>();
  const sharedPartlySeen = new Set<string>();
  if (hidden.size === 0) return { live, drafts, partlySeen, sharedPartlySeen };
  const shown = new Map<string, Draft>();
  for (const [id, each] of drafts) {
    const { draft, part } = shownDraft(live.get(id), each, hidden);
    if (part) partlySeen.add(id);
    if (each.shared && shownDraft(live.get(id), each.shared, hidden).part) {
      sharedPartlySeen.add(id);
    }
    if (draft !== undefined) shown.set(id, draft);
  }
  return {
    live: new Map(
      [...live].map(([id, record]) => [id, shownRecord(record, hidden)]),
    ),
    drafts: shown,
    partlySeen,
    sharedPartlySeen,
  };
}

// Records of one kind as a role is shown them in their table, live and drafted. A role that sees
// everyone costs no search of their values.
export async function readRecordsShown(
  reader: Reader,
  viewer: Actor,
  records: Records,
  table: ColumnTable,
  today: string,
): Promise<ShownRecords> {
  if (seesEmployment(viewer)) return recordsShown(records, new Set());
  const linked = [
    ...records.live.values(),
    ...[...records.drafts.values()].flatMap(({ fields, shared }) => [
      fields,
      shared?.fields ?? {},
    ]),
  ].flatMap((record) => Object.values(record).flatMap(linkedPeopleOf));
  return recordsShown(
    records,
    await hiddenPeople(reader, viewer, linked, table, today),
  );
}

// How much of a record's draft, or of another draft of it given, a role sees, by the fields it sees
// and the people hidden from it.
export function sightOfDraft(
  { live, drafts, partlySeen, sharedPartlySeen }: ShownRecords,
  id: string,
  seen: (field: string) => boolean,
  draft = drafts.get(id),
): DraftSight {
  if (draft === undefined) return "none";
  const sight = draftSight(draftFields(live.get(id), draft), seen);
  const inPart =
    draft === drafts.get(id)?.shared ? sharedPartlySeen : partlySeen;
  return sight === "all" && inPart.has(id) ? "part" : sight;
}

// How much a role sees of what approving a record's draft would decide: the published draft, beneath
// the user's own change where there is one, such as their removal of the record, which holds none of
// that draft's fields. One seen not at all beneath it is for another approver, as one seen in part is.
export function sightToDecide(
  shown: ShownRecords,
  id: string,
  seen: (field: string) => boolean,
): DraftSight {
  const shared = shown.drafts.get(id)?.shared;
  const sight = sightOfDraft(shown, id, seen, shared);
  return shared !== undefined && sight === "none" ? "part" : sight;
}

// How much of each person's draft given a role sees, by the details it sees and the people hidden
// from it, as approving one and filling a planned hire with someone judge it.
export async function personDraftSights(
  reader: Reader,
  viewer: Actor,
  columns: TableColumns,
  records: Records,
  today: string,
): Promise<(id: string) => DraftSight> {
  const shown = await readRecordsShown(
    reader,
    viewer,
    records,
    "people",
    today,
  );
  return (id) => {
    const live = records.live.get(id);
    return sightOfDraft(
      shown,
      id,
      seesPersonField(viewer, columns, [
        live,
        drafted(live, records.drafts.get(id)),
      ]),
    );
  };
}
