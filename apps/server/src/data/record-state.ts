// SPDX-License-Identifier: Apache-2.0

// The plan's records as one set of rules sees them: what each kind holds, links to and keeps
// unique, and every record read together with its drafts. Part of the data access layer.

import {
  type ClassAccess,
  type ClassifiedView,
  type ColumnTable,
  holdsAny,
  type Permission,
  type RecordRef,
  type RecordType,
  recordTypeSchema,
  removedWhenApplied,
  seesView,
} from "@fathom/shared";
import type { PgTable } from "drizzle-orm/pg-core";
import {
  draftBetween,
  type Draft,
  drafted,
  shownDrafted,
  type Recorded,
} from "./draft-records.ts";
import type { KeyNumbers } from "./record-keys.ts";
import type { ValueOwner } from "./values.ts";

// A line of a change split into several: what it names, such as a month, and its value on each
// side.
export interface ChangeLine {
  column: string;
  oldValue: string;
  newValue: string;
}

export interface RecordKind {
  type: RecordType;
  // The table the live records are kept in, with a column for each field and an id.
  table: PgTable;
  // The record's fields, as the change history records them, in the order they are shown.
  fields: readonly string[];
  // The fields that link to other records, by the kind of record each links to. A field links to
  // one record, by its identifier, or to several, by a list of them, or to none when empty.
  links: Readonly<Record<string, RecordType>>;
  // The link naming the record this one belongs to, such as a release's stream, which the change
  // history names it by.
  belongsTo?: string;
  // Fields whose value no other record has, ignoring letter case, among the records with the same
  // value in another field, if one is named. A record with no value in either field takes none.
  unique?: readonly UniqueValue[];
  // Fields naming something other than the plan's records: a person, a choice in a list, or a
  // feature team.
  refers?: Readonly<Record<string, Referred>>;
  // The permissions any of which lets someone read records of the kind, and their history.
  readWith: readonly Permission[];
  // The view whose classes of data reading the kind also needs, for a kind that needs one.
  view?: ClassifiedView;
  // The kind of owner holding values in the columns added to the kind's table, for a kind that can
  // have them, and the table.
  addedColumns?: { owner: ValueOwner; table: ColumnTable };
  // The record as the Drafts page names it to a role, such as "the schedule Major", naming any record
  // it belongs to only as the role may read it.
  subject: (state: RecordsState, id: string, access: ClassAccess) => string;
  // The record as named to a role that can't read the kind, such as "a release".
  unseenSubject: string;
  // The drafts the record's draft uses beyond the records it links to, such as the cycle patterns
  // drafted that make a release's cycles, asked of a draft that removes the record too.
  alsoUses?: (state: RecordsState, id: string) => RecordRef[];
  // The drafts approved with the record's draft, and so published with it, whose published drafts are
  // never discarded with it, such as one taking another release off the cycles a release is drafted onto.
  approvedAfter?: (state: RecordsState, id: string) => RecordRef[];
  // Groups of fields that each mean one thing together, so a draft changing any field of a group
  // shows the whole group.
  changedTogether?: readonly (readonly string[])[];
  // Values a record added is given beside its fields, such as its place at the end of an order,
  // from the kind's rows, including those added before it in the same approval, or kept beside its
  // fields by the draft adding it, such as its colour.
  added?: (rows: ReadonlyMap<string, Recorded>, version: Recorded) => Recorded;
  // How the change history names a record with no name of its own: from the records its addition
  // named in these fields, each as the history names it, such as an allocation by who it puts on
  // which feature.
  historyName?: {
    fields: readonly string[];
    name: (
      named: Readonly<Record<string, string | undefined>>,
    ) => string | undefined;
  };
  // A field's value as the history says it, for a field it cannot show as it is kept, such as an
  // allocation's months, with the records its value names by the names idsInValue asks for, given
  // the value on the change's other side.
  valueInWords?: (
    field: string,
    value: unknown,
    name: (id: string) => string | undefined,
    other: unknown,
  ) => string[] | undefined;
  // The lines a change to a field reads as in the history, for a field whose values one line would
  // repeat, such as an allocation's months, each changed month on a line of its own.
  changeInLines?: (
    field: string,
    oldValue: unknown,
    newValue: unknown,
  ) => readonly ChangeLine[] | undefined;
  // The records a field's value names that valueInWords names, beyond the kind's links, by field:
  // their kind, and how the value holds them.
  idsInValue?: Readonly<
    Record<string, { kind: RecordType; ids: (value: unknown) => string[] }>
  >;
}

export type Referred = "person" | "choice" | "feature-team";

export interface UniqueValue {
  field: string;
  within?: string;
  message: string;
  // Said instead where only live records hold the value and their drafts give it up, so it is taken
  // only until those drafts are approved.
  heldMessage?: string;
}

export interface KindState {
  live: Map<string, Recorded>;
  // The live records' rows, with the columns beside their fields, such as a place in an order.
  rows: Map<string, Recorded>;
  // The drafts as the viewer sees them: the published ones, with their own unpublished ones in
  // place.
  drafts: Map<string, Draft>;
  // The key numbers of the records, live and drafted to be added, of a kind with keys.
  keys: KeyNumbers;
}

export type RecordsState = Record<RecordType, KindState>;

// The records as everyone else sees them, without the viewer's unpublished changes, as deciding a
// draft reads them.
export const asPublished = (state: RecordsState): RecordsState =>
  Object.fromEntries(
    Object.entries(state).map(([type, kind]) => [
      type,
      {
        ...kind,
        drafts: new Map(
          [...kind.drafts].flatMap(([id, draft]) => {
            const published = draft.unpublished === true ? draft.shared : draft;
            return published === undefined ? [] : [[id, published] as const];
          }),
        ),
      },
    ]),
  ) as RecordsState;

// No records of any kind, where none are read.
export const emptyRecords = (): RecordsState =>
  Object.fromEntries(
    recordTypeSchema.options.map((type): [RecordType, KindState] => [
      type,
      {
        live: new Map(),
        rows: new Map(),
        drafts: new Map(),
        keys: new Map(),
      },
    ]),
  ) as RecordsState;

// The records of one kind.
export const stateOf = (state: RecordsState, type: RecordType): KindState =>
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  state[type];

// A record as its draft makes it: undefined once removed, or before it is added.
export const versionOf = (
  state: RecordsState,
  type: RecordType,
  id: string,
): Recorded | undefined =>
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  drafted(state[type].live.get(id), state[type].drafts.get(id));

// A record as it is shown, as shownDrafted has it.
export const shownVersion = (
  state: RecordsState,
  type: RecordType,
  id: string,
): Recorded | undefined =>
  // eslint-disable-next-line security/detect-object-injection
  shownDrafted(state[type].live.get(id), state[type].drafts.get(id));

// A record as it stays once drafts are applied: as its draft makes it, or as it is live while its
// removal is rejected, since a rejected draft goes back to its makers.
export const keptVersion = (
  state: RecordsState,
  type: RecordType,
  id: string,
): Recorded | undefined =>
  removedWhenApplied({ draft: stateOf(state, type).drafts.get(id) })
    ? undefined
    : (versionOf(state, type, id) ?? stateOf(state, type).live.get(id));

// Whether a role holds a permission records of the kind are read with, which an editor's refusal
// tells apart from missing the classes of data the kind's view needs.
export const holdsKindPermission = (
  kind: RecordKind,
  permissions: readonly Permission[],
): boolean => holdsAny(permissions, kind.readWith);

// Whether a role reads records of the kind: with a permission the kind is read with, and, for a kind
// that needs one, every class of data its view needs.
export const readsKind = (kind: RecordKind, access: ClassAccess): boolean =>
  holdsKindPermission(kind, access.permissions) &&
  (kind.view === undefined || seesView(kind.view, access));

// A record as refusals and the Drafts page name it to a role: by its own name only to a role that
// reads its kind, and only when the record is shown to them, not held in someone else's
// unpublished changes alone.
export const subjectFor = (
  kind: RecordKind,
  state: RecordsState,
  id: string,
  access: ClassAccess,
): string =>
  readsKind(kind, access) && shownVersion(state, kind.type, id) !== undefined
    ? kind.subject(state, id, access)
    : kind.unseenSubject;

// Whether a record is live, or drafted to be added.
export const recordExists = (
  state: RecordsState,
  type: RecordType,
  id: string,
): boolean =>
  // eslint-disable-next-line security/detect-object-injection
  state[type].live.has(id) || state[type].drafts.get(id)?.action === "created";

// Whether a record is only drafted to be added.
export const addedOnly = (
  state: RecordsState,
  type: RecordType,
  id: string,
): boolean =>
  // eslint-disable-next-line security/detect-object-injection
  !state[type].live.has(id) && state[type].drafts.get(id)?.action === "created";

// Every record of a kind shown: the live ones, then those drafted to be added, in the order
// drafted.
export const shownIds = (state: RecordsState, type: RecordType): string[] => {
  // eslint-disable-next-line security/detect-object-injection
  const { live, drafts } = state[type];
  return [...live.keys(), ...[...drafts.keys()].filter((id) => !live.has(id))];
};

const field = (record: Recorded | undefined, name: string): unknown =>
  // The field is one of the record's own, named by its kind.
  // eslint-disable-next-line security/detect-object-injection
  record?.[name];

// The records a link field names: one, several, or none.
export function linkedIds(
  record: Recorded | undefined,
  name: string,
): string[] {
  const value = field(record, name);
  if (typeof value === "string") return [value];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

// The records of a kind that name each record by a link field, as their drafts make them: none of
// one drafted to be removed.
export function linkingTo(
  state: RecordsState,
  type: RecordType,
  name: string,
): Map<string, string[]> {
  const linking = new Map<string, string[]>();
  for (const id of shownIds(state, type)) {
    for (const linked of linkedIds(versionOf(state, type, id), name)) {
      linking.set(linked, [...(linking.get(linked) ?? []), id]);
    }
  }
  return linking;
}

// The drafts a record's draft uses, beside any it is only approved after: those of the records only
// drafted to be added that it links to, unless it removes the record, and any others its kind names.
// A record with no draft uses none.
export function bindingUsesOf(
  kind: RecordKind,
  state: RecordsState,
  id: string,
): RecordRef[] {
  if (!state[kind.type].drafts.has(id)) return [];
  const version = versionOf(state, kind.type, id);
  const linked = Object.entries(kind.links).flatMap(([name, type]) =>
    linkedIds(version, name)
      .filter((target) => addedOnly(state, type, target))
      .map((target) => ({ type, id: target })),
  );
  return [...linked, ...(kind.alsoUses?.(state, id) ?? [])];
}

// Every draft a record's draft uses, approved with it.
export const usesOf = (
  kind: RecordKind,
  state: RecordsState,
  id: string,
): RecordRef[] => [
  ...bindingUsesOf(kind, state, id),
  ...(state[kind.type].drafts.has(id)
    ? (kind.approvedAfter?.(state, id) ?? [])
    : []),
];

// Every version of the records of a kind: live, and as drafts make them, each with its record's
// identifier.
export function everyVersion(
  state: RecordsState,
  type: RecordType,
): [string, Recorded | undefined][] {
  const { live, drafts } = stateOf(state, type);
  return [
    ...live,
    ...[...drafts.keys()].map((id): [string, Recorded | undefined] => [
      id,
      versionOf(state, type, id),
    ]),
  ];
}

// The value a record has in a unique field, ignoring letter case, or undefined when it has none,
// and the value it must be unique among.
const uniqueKey = (unique: UniqueValue, record: Recorded) => {
  const held = field(record, unique.field);
  const value = typeof held === "string" ? held.trim().toLowerCase() : "";
  return {
    value: value === "" ? undefined : value,
    within:
      unique.within === undefined ? undefined : field(record, unique.within),
  };
};

// Why the record cannot have its unique values: the first another record has, live or in a draft
// as the editor sees the drafts, with its message, or undefined when none is taken. A live record's
// value stays taken until a draft that changes it is approved; someone else's private change takes
// none, and publishing checks again.
export function takenValue(
  kind: RecordKind,
  state: RecordsState,
  record: Recorded,
  except: string,
): UniqueValue | undefined {
  const versions = everyVersion(state, kind.type);
  const { live, drafts } = stateOf(state, kind.type);
  for (const unique of kind.unique ?? []) {
    const wanted = uniqueKey(unique, record);
    if (wanted.value === undefined) continue;
    if (unique.within !== undefined && (wanted.within ?? null) === null) {
      continue;
    }
    // A record holding it both live and in its draft is named twice.
    const holders = versions.flatMap(([id, version]) => {
      if (id === except || version === undefined) return [];
      const key = uniqueKey(unique, version);
      return key.value === wanted.value && key.within === wanted.within
        ? [id]
        : [];
    });
    if (holders.length === 0) continue;
    const givenUp = (id: string) =>
      live.has(id) &&
      drafts.has(id) &&
      holders.filter((other) => other === id).length === 1;
    return unique.heldMessage !== undefined && holders.every(givenUp)
      ? { ...unique, message: unique.heldMessage }
      : unique;
  }
  return undefined;
}

export const valueTaken = (
  kind: RecordKind,
  state: RecordsState,
  record: Recorded,
  except: string,
): boolean => takenValue(kind, state, record, except) !== undefined;

// The state with one record as wanted, as the editor's draft would make it, for checking a change
// before it is saved.
export function withVersion(
  state: RecordsState,
  type: RecordType,
  id: string,
  wanted: Recorded | undefined,
): RecordsState {
  // eslint-disable-next-line security/detect-object-injection
  const kind = state[type];
  const drafts = new Map(kind.drafts);
  const draft = draftBetween(kind.live.get(id), wanted);
  if (draft === undefined) drafts.delete(id);
  else {
    drafts.set(id, {
      ...draft,
      state: "waiting",
      reason: null,
      sequence: drafts.get(id)?.sequence ?? Number.MAX_SAFE_INTEGER,
    });
  }
  return { ...state, [type]: { ...kind, drafts } };
}

// The state with only the drafts chosen.
export const withDraftsWhere = (
  state: RecordsState,
  chosen: (draft: Draft) => boolean,
): RecordsState =>
  Object.fromEntries(
    Object.entries(state).map(([type, kind]) => [
      type,
      {
        ...kind,
        drafts: new Map([...kind.drafts].filter(([, draft]) => chosen(draft))),
      },
    ]),
  ) as RecordsState;

// The state with only the live records, as approving leaves them.
export const liveOnly = (state: RecordsState): RecordsState =>
  withDraftsWhere(state, () => false);

// The state as live, and with rejected drafts taken back, as the Draft menu's Live and Drafts
// applied show it.
export type DraftSides = { live: RecordsState; applied: RecordsState };

// A record as one side shows it. Work only drafted to be added is listed once an allocation names
// it, and with no version on a side, it is as its draft makes it.
export const versionOnSide = (
  state: RecordsState,
  seen: RecordsState,
  type: RecordType,
  id: string,
): Recorded =>
  shownVersion(seen, type, id) ?? (shownVersion(state, type, id) as Recorded);

export const draftSides = (state: RecordsState): DraftSides => ({
  live: liveOnly(state),
  applied: withDraftsWhere(state, (draft) => draft.state !== "rejected"),
});

// A record a change touches, with its fields as the change leaves them, or, for one it removes, as
// they were.
export type Touched = RecordRef & { record: Recorded };

export const refKey = ({ type, id }: RecordRef): string => `${type} ${id}`;
