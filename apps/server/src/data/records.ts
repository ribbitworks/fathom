// SPDX-License-Identifier: Apache-2.0

// The plan's records: their kinds and the rules across them, reading them with their drafts, and
// showing each draft. Part of the data access layer.

import { fields, type Reader } from "@fathom/db";
import {
  capitalized,
  type ClassAccess,
  draftKeyKinds,
  noteProblem,
  type RecordDraft,
  type RecordType,
  recordTypeSchema,
  togetherWith,
  noSuch,
} from "@fathom/shared";
import { inArray } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Actor } from "../access.ts";
import { BadRequestError, ConflictError } from "../errors.ts";
import {
  type Draft,
  listedDraft,
  touchedIn,
  type Recorded,
  takesBack,
  type Viewer,
} from "./draft-records.ts";
import { type Maker } from "./draft-makers.ts";
import { draftStanding, sharedVersion, viewerMarks } from "./draft-standing.ts";
import { type DraftsRead, readKindsDrafts } from "./drafts.ts";
import { activityKind } from "./activity-kinds.ts";
import { allocationKind, allocationProblem } from "./allocation-kinds.ts";
import { planningSettingsKind } from "./planning-settings-kind.ts";
import { keyNumberOf, readKindsKeyNumbers } from "./record-keys.ts";
import { projectKinds } from "./project-kinds.ts";
import { releaseKinds } from "./release-kinds.ts";
import { releaseProblem, retiredTargetProblem } from "./release-problems.ts";
import {
  emptyRecords,
  everyVersion,
  keptVersion,
  type KindState,
  linkedIds,
  type RecordKind,
  type RecordsState,
  type Referred,
  refKey,
  shownIds,
  stateOf,
  subjectFor,
  type Touched,
  usesOf,
  versionOf,
} from "./record-state.ts";
import { readValues, recordedValues, valueFieldsIn } from "./values.ts";

// Every kind, in the order approving adds and changes them, so a record comes after the records it
// links to; removals go the other way.
export const recordKinds: readonly RecordKind[] = [
  ...releaseKinds,
  ...projectKinds,
  activityKind,
  allocationKind,
  planningSettingsKind,
];

// A record removed while another, as shown, still links to it, such as a customer a project names.
// A record whose own removal was rejected still links, as it stays until its draft is discarded.
function linkedProblem(
  state: RecordsState,
  touched: readonly Touched[],
  access: ClassAccess,
): string | undefined {
  for (const removed of touched) {
    if (versionOf(state, removed.type, removed.id) !== undefined) continue;
    for (const kind of recordKinds) {
      const linking = Object.entries(kind.links).filter(
        ([, type]) => type === removed.type,
      );
      if (linking.length === 0) continue;
      const user = shownIds(state, kind.type).find((id) =>
        linking.some(([name]) =>
          linkedIds(keptVersion(state, kind.type, id), name).includes(
            removed.id,
          ),
        ),
      );
      if (user !== undefined) {
        const subject = subjectFor(kind, state, user, access);
        return versionOf(state, kind.type, user) === undefined
          ? `This is used by ${subject}, whose removal was rejected; send that draft again or discard it first.`
          : `This is used by ${subject}; change that first.`;
      }
    }
  }
  return undefined;
}

// The rules across records of several kinds, checked for each change drafted, published, and
// approved: each gives the first way the records break it, if any, the more telling first, in words
// the role acting can see.
const recordRules: readonly ((
  state: RecordsState,
  touched: readonly Touched[],
  access: ClassAccess,
) => string | undefined)[] = [
  allocationProblem,
  linkedProblem,
  releaseProblem,
  retiredTargetProblem,
];

export const ruleProblem = (
  state: RecordsState,
  touched: readonly Touched[],
  access: ClassAccess,
) =>
  recordRules
    .map((rule) => rule(state, touched, access))
    .find((found) => found !== undefined);

export const kindOf = (type: RecordType): RecordKind =>
  recordKinds.find((kind) => kind.type === type) as RecordKind;

export const isRecordType = (type: string): type is RecordType =>
  recordTypeSchema.safeParse(type).success;

export const noRecord = "This was removed. Refresh to see the latest.";
export const noDraft = noSuch("draft");
export const gone =
  "A draft here was decided or discarded since. Refresh to see the latest.";

// The table's id column, which every kind's table has.
export const idOf = (table: PgTable) =>
  (table as unknown as { id: PgColumn }).id;

// The record's own fields, from a row or a version with others beside them.
export const ownFields = (kind: RecordKind, from: Recorded): Recorded =>
  Object.fromEntries(
    // The field is one of the kind's own.
    // eslint-disable-next-line security/detect-object-injection
    kind.fields.map((name) => [name, from[name]]),
  );

// The first record, live or in a draft, as the editor sees the drafts,
// that names any of the people, choices, or feature teams given, with the records it was found in.
async function namingRecord(
  reader: Reader,
  named: Referred,
  ids: readonly string[],
  editor?: Viewer,
): Promise<{ kind: RecordKind; state: RecordsState; id: string } | undefined> {
  const naming = recordKinds.flatMap((kind) => {
    const fields = Object.entries(kind.refers ?? {})
      .filter(([, refersTo]) => refersTo === named)
      .map(([name]) => name);
    return fields.length === 0 ? [] : [{ kind, fields }];
  });
  const state = await readRecordsState(
    reader,
    editor,
    naming.map(({ kind }) => kind),
  );
  const wanted = new Set(ids);
  for (const { kind, fields } of naming) {
    const found = everyVersion(state, kind.type).find(([, version]) =>
      fields.some((name) =>
        linkedIds(version, name).some((id) => wanted.has(id)),
      ),
    );
    // The record that names it is told by every kind it may draw on.
    if (found !== undefined) {
      return {
        kind,
        state: await readRecordsState(reader, editor),
        id: found[0],
      };
    }
  }
  return undefined;
}

export const isNamedByRecord = async (
  reader: Reader,
  named: Referred,
  ids: readonly string[],
  editor: Viewer,
): Promise<boolean> =>
  (await namingRecord(reader, named, ids, editor)) !== undefined;

const removedWords: Record<Exclude<Referred, "choice">, string> = {
  person: "person",
  "feature-team": "feature team",
};

// Refuses removing people or feature teams a record names, live or in a draft as the editor sees
// the drafts, naming that record only to a role that reads its kind.
export async function refuseRemovingNamed(
  reader: Reader,
  named: Exclude<Referred, "choice">,
  ids: readonly string[],
  actor: Actor,
): Promise<void> {
  const naming = await namingRecord(reader, named, ids, actor.user.id);
  if (naming !== undefined) {
    const { kind, state, id } = naming;
    const subject = subjectFor(kind, state, id, actor);
    // The kind of record removed is one of the two named above.
    // eslint-disable-next-line security/detect-object-injection
    const removed = removedWords[named];
    const [used, refused] =
      ids.length > 1
        ? [`a ${removed} here`, `that ${removed}`]
        : [`this ${removed}`, `this ${removed}`];
    throw new ConflictError(
      `${capitalized(subject)} uses ${used}, so ${refused} can't be removed while it does.`,
    );
  }
}

// The values each record holds in the columns added to its kind's table, for a kind that has them.
async function addedValues(
  reader: Reader,
  kind: RecordKind,
  rows: readonly Recorded[],
  columns: ReadonlyMap<string, readonly string[]>,
): Promise<Map<string, Recorded>> {
  if (kind.addedColumns === undefined) return new Map();
  const { owner, table } = kind.addedColumns;
  const values = await readValues(
    reader,
    rows.map(({ id }) => String(id)),
    columns.get(table) ?? [],
    owner,
  );
  return new Map(
    [...values].map(([id, held]) => [id, recordedValues(held) as Recorded]),
  );
}

// The added columns of the kinds given, by the table they are added to.
async function addedColumnsOf(
  reader: Reader,
  kinds: readonly RecordKind[],
): Promise<Map<string, string[]>> {
  const tables = kinds.flatMap(({ addedColumns }) => addedColumns?.table ?? []);
  const columns = new Map<string, string[]>();
  if (tables.length === 0) return columns;
  for (const { id, tableName } of await reader
    .select({ id: fields.id, tableName: fields.tableName })
    .from(fields)
    .where(inArray(fields.tableName, tables))) {
    columns.set(tableName, [...(columns.get(tableName) ?? []), id]);
  }
  return columns;
}

// Every record of the kinds given, or of every kind, live and in drafts, as the viewer sees them,
// or, with no viewer, the published drafts, as Approvers decide them. Kinds not given hold none.
export async function readRecordsState(
  reader: Reader,
  viewer?: Viewer,
  kinds: readonly RecordKind[] = recordKinds,
  read: DraftsRead = {},
): Promise<RecordsState> {
  const columns = await addedColumnsOf(reader, kinds);
  return withDraftsRead(reader, viewer, kinds, read, async (kind) => {
    const rows = (await reader
      .select()
      .from(kind.table)
      .orderBy(idOf(kind.table))) as unknown as Recorded[];
    const added = await addedValues(reader, kind, rows, columns);
    return {
      live: new Map(
        rows.map((row) => [
          String(row.id),
          { ...ownFields(kind, row), ...added.get(String(row.id)) },
        ]),
      ),
      rows: new Map(rows.map((row) => [String(row.id), row])),
    };
  });
}

// The records as `before` read them, with their drafts and key numbers read again: the state after a
// change to drafts alone, which leaves the live records and the added columns as they were, without
// reading every record again.
export const readDraftsAgain = (
  reader: Reader,
  viewer: Viewer | undefined,
  before: RecordsState,
  kinds: readonly RecordKind[],
  read: DraftsRead,
): Promise<RecordsState> =>
  withDraftsRead(reader, viewer, kinds, read, ({ type }) => {
    const { live, rows } = stateOf(before, type);
    return Promise.resolve({ live, rows });
  });

// Each kind's live records, as `liveOf` gives them, with the drafts and key numbers read for them.
async function withDraftsRead(
  reader: Reader,
  viewer: Viewer | undefined,
  kinds: readonly RecordKind[],
  read: DraftsRead,
  liveOf: (kind: RecordKind) => Promise<Pick<KindState, "live" | "rows">>,
): Promise<RecordsState> {
  const entries: [RecordType, KindState][] = [];
  const keys = await readKindsKeyNumbers(
    reader,
    kinds.flatMap((kind) => draftKeyKinds[kind.type] ?? []),
  );
  const draftsOf = await readKindsDrafts(
    reader,
    kinds.map(({ type }) => type),
    viewer,
    read,
  );
  for (const kind of kinds) {
    const keyKind = draftKeyKinds[kind.type];
    entries.push([
      kind.type,
      {
        ...(await liveOf(kind)),
        drafts: draftsOf(kind.type),
        keys: (keyKind === null ? undefined : keys.get(keyKind)) ?? new Map(),
      },
    ]);
  }
  return Object.assign(emptyRecords(), Object.fromEntries(entries));
}

// Who changed each record's draft, and when, by kind, as the viewer may see it, and the drafts the
// viewer may discard, by record.
export interface Makers {
  byKind: ReadonlyMap<RecordType, ReadonlyMap<string, Maker>>;
  discardable: ReadonlySet<string>;
}

export const noMakers: Makers = {
  byKind: new Map(),
  discardable: new Set(),
};

// A record's draft as the API sends it, or undefined when it has none.
// A record's draft as read, which always says who last changed each field.
export type RecordDraftOut = Omit<RecordDraft, "shared"> & {
  changedBy: NonNullable<RecordDraft["changedBy"]>;
  shared?: NonNullable<RecordDraft["shared"]> & {
    changedBy: Record<string, string | null>;
  };
};

// What a plan record's draft sends after its change, with the viewer's marks by the plan's own
// rule for who may discard it.
export function recordDraftStanding(
  kind: RecordKind,
  makers: Makers,
  id: string,
  draft: Draft,
) {
  const maker = makers.byKind.get(kind.type)?.get(id);
  return draftStanding(draft, maker, {
    marks: viewerMarks(
      maker,
      makers.discardable.has(refKey({ type: kind.type, id })),
    ),
  });
}

export function recordDraftOut(
  kind: RecordKind,
  state: RecordsState,
  makers: Makers,
  id: string,
): RecordDraftOut | undefined {
  const draft = stateOf(state, kind.type).drafts.get(id);
  if (draft === undefined) return undefined;
  const live = stateOf(state, kind.type).live.get(id);
  const together = togetherWith(kind.changedTogether ?? []);
  const changedIn = (judged: readonly Draft[]) => {
    const listed = judged.map(listedDraft);
    const touched = touchedIn(live, listed);
    return [
      ...kind.fields,
      ...valueFieldsIn(live, ...listed.map(({ fields }) => fields)),
    ].filter((name) => together(name).some((other) => touched.includes(other)));
  };
  const changed = changedIn([draft]);
  const maker = makers.byKind.get(kind.type)?.get(id);
  // The fields' values in a version of the record: live, or as a published draft makes it.
  const valuesOf = (fields: readonly string[]) => (version: Recorded) =>
    Object.fromEntries(
      fields.map((name) => [
        name,
        // The fields are the kind's own, named just above.
        // eslint-disable-next-line security/detect-object-injection
        (version[name] ?? null) as string | number | boolean | null,
      ]),
    );
  // Who last changed each field, by the field or another changed together with it.
  const editorsFor =
    (fields: readonly string[]) =>
    (editors: ReadonlyMap<string, string | null> | undefined) =>
      Object.fromEntries(
        fields.map((name) => [
          name,
          [name, ...together(name)]
            .map((field) => editors?.get(field))
            .find((editor) => editor !== undefined) ?? null,
        ]),
      );
  return {
    action: draft.action,
    changed: takesBack(draft) ? [] : changed,
    live: live === undefined ? {} : valuesOf(changed)(live),
    ...sharedVersion(draft, {
      before: live,
      fieldsIn: changedIn,
      valuesOf,
      editorsIn: editorsFor,
      maker,
    }),
    uses: usesOf(kind, state, id),
    ...recordDraftStanding(kind, makers, id, draft),
    changedBy: editorsFor(changed)(maker?.fieldEditors),
  };
}

// A record's draft, as the API sends it beside its fields.
export const recordExtras = (
  state: RecordsState,
  makers: Makers,
  type: RecordType,
  id: string,
) => {
  const draft = recordDraftOut(kindOf(type), state, makers, id);
  return draft === undefined ? {} : { draft };
};

// A record's key number, live or drafted to be added.
export const recordKeyNumber = (
  state: RecordsState,
  type: RecordType,
  id: string,
): number => keyNumberOf(stateOf(state, type).keys, id);

// A record's note as it is kept: null when empty, refusing one a note may not hold.
export function keptNote(note: string | null): string | null {
  const kept = note === null || note.trim() === "" ? null : note;
  if (kept !== null) {
    const problem = noteProblem(kept);
    if (problem !== undefined) throw new BadRequestError(problem);
  }
  return kept;
}

// The records one user's unpublished changes touch, as they see them, and as everyone else does.
export interface RecordVersions {
  mine: RecordsState;
  theirs: RecordsState;
}

export async function readRecordVersions(
  reader: Reader,
  userId: string,
  kinds: readonly RecordKind[] = recordKinds,
): Promise<RecordVersions> {
  return {
    mine: await readRecordsState(reader, userId, kinds),
    theirs: await readRecordsState(reader, undefined, kinds),
  };
}

// What a user's change to a record is to, as the Drafts page names it: as they see the record, or,
// where their draft removes it, as everyone else does. Their drafts may be of records the role
// they act as can't read, made under another role or by a change that moves them, which are named
// without the record's own name.
export function recordSubject(
  { mine, theirs }: RecordVersions,
  type: RecordType,
  id: string,
  access: ClassAccess,
): string {
  const seen = versionOf(mine, type, id) ?? stateOf(mine, type).live.get(id);
  return subjectFor(
    kindOf(type),
    seen === undefined ? theirs : mine,
    id,
    access,
  );
}
