// SPDX-License-Identifier: Apache-2.0

// Draft rows: reading, holding and writing the changes waiting for approval, and each user's
// private changes to them. Part of the data access layer.

import {
  drafts,
  inChunks,
  lockNamed,
  privateChanges,
  privateSetOf,
  type Reader,
  type Transactor,
} from "@fathom/db";
import { type DraftKind } from "@fathom/shared";
import { and, eq, inArray, isNull, ne, type SQL, sql } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import {
  type Draft,
  draftBetween,
  drafted,
  noDraft,
  type Recorded,
  same,
  startedFrom,
  tidy,
  toDraft,
  toUnpublished,
  type Viewer,
  withOwnFields,
} from "./draft-records.ts";
import { togetherIn, wholeChoices } from "./together.ts";

// Changes to drafts of every kind wait for one another, as do approvals, rejections, undoing,
// publishing and discarding unpublished changes, and deleting a choice, so two cannot update the
// same draft, take the same Employee ID or name, or remove a choice a draft is being given, at
// once. It is taken before any row is locked.
export async function lockDrafts(transaction: Transaction) {
  await lockNamed(transaction, "drafts");
}

// Rows of one table for the records given, or for every record, read in chunks small enough for one
// statement each.
async function readRows<Row>(
  ids: readonly string[] | undefined,
  read: (chunk: readonly string[] | undefined) => Promise<Row[]>,
): Promise<Row[]> {
  if (ids === undefined) return read(undefined);
  const rows: Row[] = [];
  for (const chunk of inChunks([...ids])) rows.push(...(await read(chunk)));
  return rows;
}

const bySequence = (
  first: { sequence: number },
  second: { sequence: number },
) => first.sequence - second.sequence;

type DraftRow = typeof drafts.$inferSelect;
type PrivateRow = typeof privateChanges.$inferSelect;

// The published drafts of the records of the kinds given, or of every record of those kinds, and the
// viewer's own unpublished changes to them.
async function readDraftRows(
  reader: Reader,
  recordTypes: readonly DraftKind[],
  ids: readonly string[] | undefined,
  viewer: Viewer,
): Promise<{ published: DraftRow[]; own: PrivateRow[] }> {
  const published = await readRows(ids, (chunk) =>
    reader
      .select()
      .from(drafts)
      .where(
        and(
          inArray(drafts.recordType, [...recordTypes]),
          chunk === undefined
            ? undefined
            : inArray(drafts.recordId, [...chunk]),
        ),
      ),
  );
  if (viewer === undefined) return { published, own: [] };
  const own = await readRows(ids, (chunk) =>
    reader
      .select()
      .from(privateChanges)
      .where(
        and(
          inArray(privateChanges.recordType, [...recordTypes]),
          eq(privateChanges.userId, viewer),
          chunk === undefined
            ? undefined
            : inArray(privateChanges.recordId, [...chunk]),
        ),
      ),
  );
  return { published, own };
}

// A getter of each kind's records from rows read for several kinds at once, refusing a kind not
// read, which would otherwise look like one with none.
export function byKindRead<Found>(
  recordTypes: readonly DraftKind[],
  ofKind: (recordType: DraftKind) => Found,
): (recordType: DraftKind) => Found {
  return (recordType) => {
    if (!recordTypes.includes(recordType)) {
      throw new Error(`The ${recordType} records were not read`);
    }
    return ofKind(recordType);
  };
}

// The drafts of one kind's records, by record, in the order they were made: the published drafts,
// with the viewer's own unpublished drafts over them, and the records only the viewer drafts adding
// after them. A record the viewer wants no draft of has none.
export function draftsOfKind(
  recordType: DraftKind,
  {
    published,
    own,
  }: { published: readonly DraftRow[]; own: readonly PrivateRow[] },
  beneathOwn: NonNullable<DraftsRead["beneathOwn"]> = (published) => published,
): Map<string, Draft> {
  const found = new Map(
    published
      .filter((row) => row.recordType === recordType)
      .sort(bySequence)
      .map((row) => [row.recordId, toDraft(row)]),
  );
  for (const row of own
    .filter((each) => each.recordType === recordType)
    .sort(bySequence)) {
    const under = found.get(row.recordId);
    const shared = under && beneathOwn(under, row.recordId);
    const draft = withOwnFields(shared, row);
    if (draft === undefined) found.delete(row.recordId);
    else found.set(row.recordId, shared ? { ...draft, shared } : draft);
  }
  return found;
}

// The viewer's private changes taking back a published draft, over that draft, which rules see as no
// draft, or taking back all of it that the viewer is told of.
export function takingBackOfKind(
  recordType: DraftKind,
  rows: { published: readonly DraftRow[]; own: readonly PrivateRow[] },
  beneathOwn: NonNullable<DraftsRead["beneathOwn"]> = (published) => published,
): Map<string, Draft> {
  const own = rows.own.filter((row) => row.recordType === recordType);
  if (own.length === 0) return new Map();
  const published = draftsOfKind(recordType, { ...rows, own: [] });
  return new Map(
    own.flatMap((row): [string, Draft][] => {
      const whole = published.get(row.recordId);
      if (whole === undefined) return [];
      // Judged over the draft as it is now, since what is added to it later isn't taken back.
      const takenBack = [whole, beneathOwn(whole, row.recordId)].find(
        (draft) =>
          draft !== undefined && withOwnFields(draft, row) === undefined,
      );
      return takenBack === undefined
        ? []
        : [
            [
              row.recordId,
              { ...toUnpublished({ ...row, ...noDraft }), shared: takenBack },
            ],
          ];
    }),
  );
}

// One kind's drafts as a read shows them to the viewer: as draftsOfKind gives them, with the
// viewer's taking back of published drafts.
function shownDraftsOfKind(
  recordType: DraftKind,
  rows: { published: readonly DraftRow[]; own: readonly PrivateRow[] },
  beneathOwn: DraftsRead["beneathOwn"],
): Map<string, Draft> {
  return new Map([
    ...draftsOfKind(recordType, rows, beneathOwn),
    ...takingBackOfKind(recordType, rows, beneathOwn),
  ]);
}

// How drafts are read: for rules to check, or, with shown, as a read shows them to the viewer.
export interface DraftsRead {
  shown?: boolean;
  // What the viewer is told of the published draft their own change stands over, before it is laid
  // over it, if anything.
  beneathOwn?: (published: Draft, id: string) => Draft | undefined;
}

const ofKindRead =
  ({ shown = false, beneathOwn }: DraftsRead) =>
  (...[recordType, rows]: Parameters<typeof draftsOfKind>) =>
    shown
      ? shownDraftsOfKind(recordType, rows, beneathOwn)
      : draftsOfKind(recordType, rows, beneathOwn);

// The drafts of the records of one kind given, or of every record of that kind, for rules to check:
// a record whose published draft the viewer's private change takes back has none.
export async function draftsForRules(
  reader: Reader,
  recordType: DraftKind,
  ids?: readonly string[],
  viewer?: Viewer,
  beneathOwn?: DraftsRead["beneathOwn"],
): Promise<Map<string, Draft>> {
  return draftsOfKind(
    recordType,
    await readDraftRows(reader, [recordType], ids, viewer),
    beneathOwn,
  );
}

// The drafts of the records of one kind given, or of every record of that kind, as a page shows
// them to the viewer: with their private change taking back a published draft, so they can see it
// and discard it.
export async function draftsAsShown(
  reader: Reader,
  recordType: DraftKind,
  ids?: readonly string[],
  viewer?: Viewer,
  beneathOwn?: DraftsRead["beneathOwn"],
): Promise<Map<string, Draft>> {
  return shownDraftsOfKind(
    recordType,
    await readDraftRows(reader, [recordType], ids, viewer),
    beneathOwn,
  );
}

// One kind's drafts, read for rules or as shown as a read asks.
export const draftsRead = (
  reader: Reader,
  recordType: DraftKind,
  ids?: readonly string[],
  viewer?: Viewer,
  { shown = false, beneathOwn }: DraftsRead = {},
): Promise<Map<string, Draft>> =>
  shown
    ? draftsAsShown(reader, recordType, ids, viewer, beneathOwn)
    : draftsForRules(reader, recordType, ids, viewer, beneathOwn);

// The drafts of every record of each kind given, read at once rather than kind by kind; then each
// kind's.
export async function readKindsDrafts(
  reader: Reader,
  recordTypes: readonly DraftKind[],
  viewer: Viewer,
  read: DraftsRead = {},
): Promise<(recordType: DraftKind) => Map<string, Draft>> {
  const rows = await readDraftRows(reader, recordTypes, undefined, viewer);
  const ofKind = ofKindRead(read);
  return byKindRead(recordTypes, (recordType) => ofKind(recordType, rows));
}

// A user's private changes as they stand over the published drafts now: each holds the fields its
// maker changed over the published draft's others, or wants no draft when that leaves none.
export async function overPublished<
  Row extends typeof privateChanges.$inferSelect,
>(reader: Reader, rows: readonly Row[]): Promise<Row[]> {
  const published = new Map<string, Draft>();
  for (const recordType of new Set(rows.map((row) => row.recordType))) {
    const ids = rows
      .filter((row) => row.recordType === recordType)
      .map(({ recordId }) => recordId);
    for (const [id, draft] of await draftsForRules(
      reader,
      recordType as DraftKind,
      ids,
    )) {
      published.set(`${recordType}\n${id}`, draft);
    }
  }
  return rows.map((row) => {
    const draft = withOwnFields(
      published.get(`${row.recordType}\n${row.recordId}`),
      row,
    );
    const { action, fields }: Pick<Draft, "action" | "fields"> =
      draft ?? noDraft;
    return { ...row, action, fields };
  });
}

// The records of one kind given that a draft removes, as the editor, when given, sees the drafts, in
// one chunk of ids. A removal that was rejected, published or given back to its maker, keeps its
// record, which others may still link to.
export async function removedByDrafts(
  reader: Reader,
  recordType: string,
  ids: readonly string[],
  editor: string | undefined,
): Promise<Set<string>> {
  const removing = new Set<string>();
  const removals = [
    { table: drafts, kept: ne(drafts.state, "rejected") },
    { table: privateChanges, kept: isNull(privateChanges.reason) },
  ];
  for (const { table, kept } of removals) {
    for (const { recordId } of await reader
      .select({ recordId: table.recordId })
      .from(table)
      .where(
        and(
          eq(table.recordType, recordType),
          eq(table.action, "deleted"),
          inArray(table.recordId, [...ids]),
          kept,
          asSeenBy(table, editor),
        ),
      )) {
      removing.add(recordId);
    }
  }
  return removing;
}

// Whose view of the drafts a check reads where every published draft counts, though the editor's own
// changes would replace it, since they may publish one change without the rest.
export const seenByEither = (
  editor: string | undefined,
): (string | undefined)[] =>
  editor === undefined ? [undefined] : [undefined, editor];

// Whether a private change holds its whole draft over a published one, or none, as withOwnFields
// has it.
const holdsWhole = sql`(${privateChanges.startedFrom} = '{}'::jsonb OR (${privateChanges.action} <> 'changed' AND ${privateChanges.action} IS DISTINCT FROM (SELECT ${drafts.action} FROM ${drafts} WHERE ${drafts.recordType} = ${privateChanges.recordType} AND ${drafts.recordId} = ${privateChanges.recordId})))`;

// Whether a private change stands in for the whole published draft of its record, beside it in the
// query: with no field of its own, or of another action.
const hidesPublished = sql`(${privateChanges.startedFrom} = '{}'::jsonb OR ${privateChanges.action} IS DISTINCT FROM ${drafts.action})`;

// Rows of either table as an editor sees them in the field given, or in the whole record without
// one, as reads put a private change over the published draft: a published draft unless the
// editor's own change holds that field or the whole draft, and the editor's own changes where they
// do. Nobody else's private changes count for anyone; with no editor, the published drafts alone.
export function asSeenBy(
  table: typeof drafts | typeof privateChanges,
  editor: string | undefined,
  field?: string,
): SQL | undefined {
  const holding = (whole: SQL) =>
    field === undefined
      ? sql`true`
      : sql`(${privateChanges.startedFrom} ? ${field} OR ${whole})`;
  if (table === privateChanges) {
    if (editor === undefined) return sql`false`;
    return and(eq(privateChanges.userId, editor), holding(holdsWhole));
  }
  if (editor === undefined) return undefined;
  return sql`NOT EXISTS (SELECT 1 FROM ${privateChanges} WHERE ${privateChanges.userId} = ${editor} AND ${privateChanges.recordType} = ${drafts.recordType} AND ${privateChanges.recordId} = ${drafts.recordId} AND ${holding(hidesPublished)})`;
}

// The fields a private change holds as its maker sees them: all of them where it holds the whole
// draft, otherwise its own alone, since the rest are copies of the published draft taken when it was made.
export const ownFieldsSeen: SQL = sql`CASE WHEN ${holdsWhole} THEN ${privateChanges.fields} ELSE (SELECT coalesce(jsonb_object_agg(own.key, own.value), '{}'::jsonb) FROM jsonb_each(${privateChanges.fields}) AS own WHERE ${privateChanges.startedFrom} ? own.key) END`;

// The fields of a published draft an editor still sees: none where their own private change holds
// the whole draft, otherwise those their change doesn't hold; every field with no editor.
export const publishedFieldsSeen = (editor: string | undefined): SQL =>
  editor === undefined
    ? sql`${drafts.fields}`
    : sql`CASE WHEN EXISTS (SELECT 1 FROM ${privateChanges} WHERE ${privateChanges.userId} = ${editor} AND ${privateChanges.recordType} = ${drafts.recordType} AND ${privateChanges.recordId} = ${drafts.recordId} AND ${hidesPublished}) THEN '{}'::jsonb ELSE ${drafts.fields} - coalesce((SELECT array_agg(own.field) FROM ${privateChanges}, jsonb_object_keys(${privateChanges.startedFrom}) AS own(field) WHERE ${privateChanges.userId} = ${editor} AND ${privateChanges.recordType} = ${drafts.recordType} AND ${privateChanges.recordId} = ${drafts.recordId}), '{}'::text[]) END`;

// The drafts of the people given, or of everyone, by person.
export const readPersonDrafts = (
  reader: Reader,
  ids?: readonly string[],
  viewer?: Viewer,
  read?: DraftsRead,
) => draftsRead(reader, "person", ids, viewer, read);

// Sends a rejected draft for approval again, its rejection cleared.
export const reopened = (
  transaction: Transaction,
  recordType: DraftKind,
  id: string,
) =>
  setRejection(transaction, recordType, [id], {
    state: "waiting",
    reason: null,
  });

// A change of drafts in a transaction of its own, the drafts locked, given the state of the records
// of its kind as the editor sees them.
export async function draftingWith<State, Result>(
  database: Transactor,
  editor: string,
  readState: (transaction: Transaction, editor: string) => Promise<State>,
  change: (transaction: Transaction, state: State) => Promise<Result>,
): Promise<Result> {
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    return change(transaction, await readState(transaction, editor));
  });
}

// Whether two drafts make the same change, field for field.
export function sameDraft(
  first: Pick<Draft, "action" | "fields"> | undefined,
  second: Pick<Draft, "action" | "fields"> | undefined,
): boolean {
  if (first === undefined || second === undefined) return first === second;
  const keys = Object.keys(first.fields);
  return (
    first.action === second.action &&
    keys.length === Object.keys(second.fields).length &&
    keys.every(
      (key) =>
        Object.hasOwn(second.fields, key) &&
        // The keys are the drafts' own, read just above.
        // eslint-disable-next-line security/detect-object-injection
        same(first.fields[key], second.fields[key]),
    )
  );
}

// Each transaction's editors' sets, so a change of many records, such as several hires, looks
// each up once.
const setsIn = new WeakMap<Transaction, Map<string, Promise<string>>>();

function editorSet(transaction: Transaction, editor: string): Promise<string> {
  const sets = setsIn.get(transaction) ?? new Map<string, Promise<string>>();
  setsIn.set(transaction, sets);
  const set = sets.get(editor) ?? privateSetOf(transaction, editor);
  sets.set(editor, set);
  return set;
}

// When a private change begins: once the drafts lock is held, not when the transaction began, so a
// discard by choice committed while this request waited for the lock comes before it. No test can
// make two requests wait on each other in turn.
const sinceNow = sql`clock_timestamp()`;

// The values of an editor's private change holding the draft given, over what they kept before. A
// change kept from before own fields were recorded holds its whole draft, so what its maker saw is
// taken as the published draft, and every field they changed from it becomes theirs.
function privateValues(
  recordType: DraftKind,
  row: Pick<Draft, "action" | "fields">,
  kept: PrivateRow | undefined,
  published: Draft | undefined,
  live: Recorded | undefined,
) {
  const seen =
    kept === undefined || Object.keys(kept.startedFrom).length === 0
      ? published
      : withOwnFields(published, kept);
  return {
    action: row.action,
    fields: row.fields,
    writtenAt: new Date(),
    startedFrom: startedFrom(
      kept?.startedFrom ?? {},
      row,
      seen,
      published,
      live,
      togetherIn(recordType),
    ),
  };
}

// Keeps the draft the editor intends for a record as their unpublished draft: none at all when it
// is the published draft, and one that wants no draft when the editor wants none but there is a
// published one. It keeps, for each field the editor changes, the value it started from.
export async function keepUnpublished(
  transaction: Transaction,
  editor: string,
  recordType: DraftKind,
  id: string,
  draft: Pick<Draft, "action" | "fields"> | undefined,
  live?: Recorded,
): Promise<void> {
  const published = (await draftsForRules(transaction, recordType, [id])).get(
    id,
  );
  const editors = and(
    eq(privateChanges.recordType, recordType),
    eq(privateChanges.recordId, id),
    eq(privateChanges.userId, editor),
  );
  if (sameDraft(draft, published)) {
    await transaction.delete(privateChanges).where(editors);
    return;
  }
  const [kept] = await transaction.select().from(privateChanges).where(editors);
  const values = privateValues(
    recordType,
    draft ?? noDraft,
    kept,
    published,
    live,
  );
  const setId = await editorSet(transaction, editor);
  await transaction
    .insert(privateChanges)
    .values({
      recordType,
      recordId: id,
      userId: editor,
      setId,
      since: sinceNow,
      ...values,
    })
    .onConflictDoUpdate({
      target: [
        privateChanges.recordType,
        privateChanges.recordId,
        privateChanges.userId,
      ],
      set: values,
    });
}

// Takes the fields given, with those each goes with, out of the editor's private change to a record,
// leaving its other fields and whatever others have submitted, a removal included, and returns
// whether they have other private changes to it.
export async function takeOutOwnFields(
  transaction: Transaction,
  editor: string,
  recordType: DraftKind,
  id: string,
  fields: readonly string[],
): Promise<boolean> {
  const own = and(
    eq(privateChanges.recordType, recordType),
    eq(privateChanges.recordId, id),
    eq(privateChanges.userId, editor),
  );
  const omitted = sql`${sql.param([...wholeChoices(togetherIn(recordType), fields)])}::text[]`;
  const left = sql`${privateChanges.startedFrom} - ${omitted}`;
  // One that named no field it started from holds a whole draft, so it stays.
  await transaction
    .delete(privateChanges)
    .where(
      and(
        own,
        ne(privateChanges.startedFrom, sql`'{}'::jsonb`),
        eq(left, sql`'{}'::jsonb`),
      ),
    );
  const others = await transaction
    .update(privateChanges)
    .set({
      fields: sql`${privateChanges.fields} - ${omitted}`,
      startedFrom: left,
      writtenAt: new Date(),
    })
    .where(own)
    .returning({ id: privateChanges.recordId });
  return others.length > 0;
}

// Takes the fields given out of the editor's private change to a record, as takeOutOwnFields does.
// Returns the record as it then is for the editor, over the live record where others have submitted
// its removal, and whether they have other private changes to it.
export async function withoutOwnFields(
  transaction: Transaction,
  editor: string,
  recordType: DraftKind,
  id: string,
  live: Recorded,
  fields: readonly string[],
): Promise<{ record: Recorded; hasOthers: boolean }> {
  const hasOthers = await takeOutOwnFields(
    transaction,
    editor,
    recordType,
    id,
    fields,
  );
  const seen = await draftsForRules(transaction, recordType, [id], editor);
  return { record: drafted(live, seen.get(id)) ?? live, hasOthers };
}

export type Rejection = Pick<Draft, "state" | "reason">;

// Gives the editor's private changes back the rejections they came back with, by record, as undoing
// a discard of them does.
export async function keepRejections(
  transaction: Transaction,
  editor: string,
  rejected: readonly { recordType: string; recordId: string; reason: string }[],
): Promise<void> {
  for (const { recordType, recordId, reason } of rejected) {
    await transaction
      .update(privateChanges)
      .set({ reason })
      .where(
        and(
          eq(privateChanges.recordType, recordType),
          eq(privateChanges.recordId, recordId),
          eq(privateChanges.userId, editor),
        ),
      );
  }
}

// Keeps the editor's draft of a record as wanted, as their unpublished draft.
export async function writeDraft(
  transaction: Transaction,
  editor: string,
  recordType: DraftKind,
  id: string,
  live: Recorded | undefined,
  wanted: Recorded | undefined,
): Promise<void> {
  await keepUnpublished(
    transaction,
    editor,
    recordType,
    id,
    draftBetween(live, wanted),
    live,
  );
}

export const writePersonDraft = (
  transaction: Transaction,
  editor: string,
  id: string,
  live: Recorded | undefined,
  wanted: Recorded | undefined,
) => writeDraft(transaction, editor, "person", id, live, wanted);

// Discards the editor's drafts of the records of one kind given, so that, once they publish, the
// records are as they are live.
export async function discardDrafts(
  transaction: Transaction,
  editor: string,
  recordType: DraftKind,
  ids: readonly string[],
): Promise<void> {
  for (const id of ids) {
    await keepUnpublished(transaction, editor, recordType, id, undefined);
  }
}

// Removes the published drafts of the records of one kind given, as approving them does.
export async function deleteDrafts(
  transaction: Transaction,
  recordType: DraftKind,
  ids: readonly string[],
): Promise<void> {
  for (const chunk of inChunks([...ids])) {
    await transaction
      .delete(drafts)
      .where(
        and(eq(drafts.recordType, recordType), inArray(drafts.recordId, chunk)),
      );
  }
}

// Marks the published drafts of the records of one kind given as waiting again, or as rejected for
// a reason.
export async function setRejection(
  transaction: Transaction,
  recordType: DraftKind,
  ids: readonly string[],
  rejection: Rejection,
): Promise<void> {
  for (const chunk of inChunks([...ids])) {
    await transaction
      .update(drafts)
      .set(rejection)
      .where(
        and(eq(drafts.recordType, recordType), inArray(drafts.recordId, chunk)),
      );
  }
}

// Adds the editor's unpublished drafts of records of one kind drafted to be added together, such
// as pasted rows, in as few statements as PostgreSQL allows, keeping the order given.
export async function addDrafts(
  transaction: Transaction,
  editor: string,
  recordType: DraftKind,
  added: readonly { id: string; fields: Recorded }[],
): Promise<void> {
  const setId = await editorSet(transaction, editor);
  for (const chunk of inChunks([...added])) {
    await transaction.insert(privateChanges).values(
      chunk.map(({ id, fields }) => ({
        recordType,
        recordId: id,
        userId: editor,
        setId,
        since: sinceNow,
        action: "created",
        fields,
      })),
    );
  }
}

export const addPersonDrafts = (
  transaction: Transaction,
  editor: string,
  added: readonly { id: string; fields: Recorded }[],
) =>
  addDrafts(
    transaction,
    editor,
    "person",
    added.map(({ id, fields }) => ({ id, fields: tidy(fields) })),
  );

// What a rejection gives one maker back of a record, over the private change they kept before.
export interface GivenBack {
  userId: string;
  id: string;
  // The fields given back, and the draft the maker keeps with them.
  fields: Recorded;
  draft: Pick<Draft, "action" | "fields">;
  kept: PrivateRow | undefined;
  live: Recorded | undefined;
  reason: string | null;
}

// Keeps what a rejection gives each maker back as their private change, rejected for its reason,
// written for many records at once once their published drafts are gone. What came back was the
// maker's own, so each field given back starts from its live value, not from the draft that is gone.
export async function keepGivenBack(
  transaction: Transaction,
  recordType: DraftKind,
  given: readonly GivenBack[],
): Promise<void> {
  const keptBy = new Map(
    given.flatMap(({ kept }) =>
      kept === undefined
        ? []
        : [[`${kept.recordId} ${kept.userId}`, kept] as const],
    ),
  );
  const rows = [];
  for (const { userId, id, fields, draft, live, reason } of given) {
    const values = privateValues(
      recordType,
      draft,
      keptBy.get(`${id} ${userId}`),
      undefined,
      live,
    );
    rows.push({
      recordType,
      recordId: id,
      userId,
      setId: await editorSet(transaction, userId),
      since: sinceNow,
      reason,
      ...values,
      startedFrom: fromLive(values.startedFrom, fields, live),
    });
  }
  for (const chunk of inChunks(rows)) {
    await transaction
      .insert(privateChanges)
      .values(chunk)
      .onConflictDoUpdate({
        target: [
          privateChanges.recordType,
          privateChanges.recordId,
          privateChanges.userId,
        ],
        set: {
          action: sql`excluded.action`,
          fields: sql`excluded.fields`,
          writtenAt: sql`excluded.written_at`,
          startedFrom: sql`excluded.started_from`,
          // A part given back with no reason, by a discard, keeps a rejection's reason it joins.
          reason: sql`COALESCE(excluded.reason, ${privateChanges.reason})`,
        },
      });
  }
}

// Where a change starts from once the fields given came back from a draft that is gone: each from
// its live value. A change kept whole starts from nothing, as it did.
function fromLive(
  started: Recorded,
  fields: Recorded,
  live: Recorded | undefined,
): Recorded {
  if (Object.keys(started).length === 0) return started;
  return {
    ...started,
    ...Object.fromEntries(
      // The fields are the draft's own, just given back.
      // eslint-disable-next-line security/detect-object-injection
      Object.keys(fields).map((field) => [field, live?.[field] ?? null]),
    ),
  };
}
