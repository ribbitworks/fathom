// SPDX-License-Identifier: Apache-2.0

// Reading the change history: the change sets saved, newest first, each holding only the changes
// the reader may see. Part of the data access layer.

import { columnOfField } from "./dated-changes.ts";
import {
  changes,
  changeSets,
  type Database,
  fieldOfValue,
  inChunks,
  roles,
  users,
} from "@fathom/db";
import {
  type ChangedField,
  type ChangedRecord,
  type ChangeEntry,
  type ClassAccess,
  type ColumnTable,
  matchesWords,
  opensWith,
  pageNeeds,
  recordSearchText,
  recordsReads,
  searchWords,
  seesEmployment,
  seesField,
  type Tier,
} from "@fathom/shared";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  inArray,
  sql,
  type SQL,
} from "drizzle-orm";
import type { Actor } from "../access.ts";
import { rejectedField } from "./draft-records.ts";
import { shownInHistory } from "./discard-parts.ts";
import { rulesOf } from "./change-set-kinds.ts";
import { seenSets } from "./gone-sets.ts";
import { changesOnlyHidden } from "./linked-people.ts";
import { hiddenPeople } from "./listed-people.ts";
import { changeAsToday, teamRowShowsNoOne } from "./feature-team-told.ts";
import { readToday } from "./settings.ts";
import { personTier } from "./person-tiers.ts";
import { readOnce } from "./planning-records.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { linkedIdsOf } from "./column-types.ts";
import {
  belonging,
  changeInLines,
  type HistoryReader,
  nameByParts,
  nameLookupsShown,
  namerFor,
  nameHires,
  partsOf,
  filesMark,
  readFacts,
  referencedIds,
  unseenValueName,
  shown,
} from "./history-names.ts";
import {
  changesShownTo,
  showsChange,
  notCurrentAmong,
  readRejected,
  draftNamesUnseen,
  ownersInDraft,
  namedInDraft,
  ownersNamedBy,
  peopleNamedBy,
  type TierNow,
  type Unseen,
  unseenIn,
  visibleRows,
} from "./history-visibility.ts";
import { sameValue, type StoredChange } from "./changes.ts";
import { discussionReader, type Subject } from "./discussion-access.ts";
import {
  type MessageRule,
  noMessages,
  readMessageRule,
} from "./message-history.ts";
import { latestFirst } from "./history-order.ts";
import { readFillsBy } from "./hire-reads.ts";
import { type CycleNamer, nameCycles, unnamed } from "./history-cycles.ts";

// The most recent change sets shown at once; older ones are read by naming the last one read. When
// change sets read are hidden or, in a search, do not match, reading goes on, up to ten times as
// many for one page.
const shownChangeSets = 200;
const searchedChangeSets = 2000;

// Fields that only tie a record to where it belongs, which the history does not show.
const unshownFields = new Set(["tableName", "createdBy", "madeWith"]);

export interface ReadChangeHistory {
  entries: ChangeEntry[];
  next: string | null;
  // Whether any change shown is to Personal or Confidential data, which the access history
  // records.
  includedSensitive: boolean;
}

// How a change's values name the records they hold. People the reader does not see are named
// nowhere, such as a hire's manager. Who fills a hire is named only to readers who see Personal
// details, since it tells of their reporting line to come.
function valueNamer(
  name: (id: string) => string | undefined,
  hidden: Unseen,
  seesPersonal: boolean,
  access: ClassAccess,
) {
  return (row: StoredChange) => {
    const unseen = unseenValueName(row, access);
    const unseenHere = unseenIn(row, hidden);
    return (id: string) =>
      unseenHere.has(id) ||
      (!seesPersonal &&
        row.recordType === "planned-hire" &&
        row.field === "filledBy")
        ? undefined
        : (unseen ?? name(id));
  };
}

// What a change changed, as the history shows it: a line for each part its kind splits it into,
// such as a month an allocation's change gives another percentage; none for an added or deleted
// record, which is named alone, or a field the history doesn't show.
function changedFields(
  row: StoredChange,
  name: (id: string) => string | undefined,
  valueName: (id: string) => string | undefined,
  cycleName: CycleNamer,
): ChangedField[] {
  // A message's words are shown whether it was posted, edited or deleted.
  if (
    (row.action !== "changed" && row.recordType !== "message") ||
    unshownFields.has(row.field) ||
    (row.field === rejectedField && row.newValue === null) ||
    belonging.get(row.recordType) === row.field
  ) {
    return [];
  }
  const lines = changeInLines(row);
  if (lines !== undefined) {
    return lines.map(({ month, before, after }) => ({
      field: "month",
      column: month,
      oldValue: before,
      newValue: after,
    }));
  }
  const columnId = columnOfField(row.field);
  const column = columnId === null ? undefined : name(columnId);
  const field: ChangedField = {
    field:
      columnId === null
        ? row.field
        : fieldOfValue(row.field) === null
          ? "valueFrom"
          : "value",
    ...(column === undefined ? {} : { column }),
    oldValue:
      cycleName(row, "oldValue") ??
      shown(row, row.oldValue, valueName, row.newValue),
    newValue:
      cycleName(row, "newValue") ??
      shown(row, row.newValue, valueName, row.oldValue),
    ...filesMark(row),
  };
  return [field];
}

// A change as one field, for a place that sets one change beside another: its lines, where its kind
// splits it, as the field's values on each side, such as 75% from Jan 2027.
export function oneField(
  row: Pick<StoredChange, "field">,
  fields: readonly ChangedField[],
): ChangedField | undefined {
  if (!fields.some(({ field }) => field === "month")) return fields[0];
  const side = (value: (line: ChangedField) => ChangedField["oldValue"]) =>
    fields.map((line) => `${String(value(line))} from ${String(line.column)}`);
  return {
    field: row.field,
    oldValue: side(({ oldValue }) => oldValue),
    newValue: side(({ newValue }) => newValue),
  };
}

// The records a change set changed, in the order first changed, each with the fields it changed.
function recordsOf(
  rows: readonly StoredChange[],
  named: Named,
  access: ClassAccess,
  cycles: CycleNamer,
): ChangedRecord[] {
  const { lists: listOf, pages, subjects } = named;
  const namers = rowNamers(named, access);
  const records = new Map<string, ChangedRecord>();
  for (const row of rows) {
    const { name, valueName } = namers(row);
    const key = `${row.recordType} ${row.recordId} ${String(row.draft)}`;
    // A message is named by the record its discussion is on, and that record's own record, if any,
    // as a milestone's project.
    const named = subjects.get(row.recordId)?.id ?? row.recordId;
    const listId = pages.get(named) ?? listOf.get(named);
    const record = records.get(key) ?? {
      kind: row.recordType,
      action: row.action,
      draft: row.draft,
      name: name(named) ?? null,
      list:
        (belonging.has(row.recordType) || subjects.has(row.recordId)) &&
        listId !== undefined
          ? (name(listId) ?? null)
          : null,
      fields: [],
    };
    records.set(key, record);
    record.fields.push(...changedFields(row, name, valueName, cycles));
  }
  return [...records.values()];
}

// How a change names the records it changed and those its values hold, as namerFor sets out.
function rowNamers(named: Named, access: ClassAccess) {
  const namers = (draft: boolean) => {
    const name = namerFor(named, draft);
    return {
      name,
      valueName: valueNamer(name, named.hidden, named.seesPersonal, access),
    };
  };
  const [draft, approved] = [namers(true), namers(false)];
  return (row: StoredChange) => {
    const { name, valueName } = row.draft ? draft : approved;
    return { name, valueName: valueName(row) };
  };
}

// The changes the actor may see of those given, each with its tier, and the names their records
// and values are shown by.
interface Named {
  visible: { row: StoredChange; tier: Tier }[];
  names: Map<string, string>;
  approvedNames: Map<string, string>;
  lists: Map<string, string>;
  pages: Map<string, string>;
  hidden: Unseen;
  seesPersonal: boolean;
  // The record each message changed is on.
  subjects: ReadonlyMap<string, Subject>;
  // How the changes name their cycles, read only by those that put changes in words.
  cycles: () => Promise<CycleNamer>;
}

// Each change given as the actor is told of it, left out where they are told of nothing: to those who
// don't see feature team dates, nobody joins, leaves or leads a team before their day, and to those
// who do, bringing a later lead to today changes only the day.
async function asToldTo(
  database: HistoryReader,
  actor: Actor,
  rows: readonly StoredChange[],
): Promise<Map<StoredChange, StoredChange>> {
  if (
    seesField(actor, "featureTeamDates") ||
    rows.every(({ peopleDays }) => peopleDays == null)
  ) {
    return new Map(
      rows
        .filter(
          ({ peopleDays, oldValue, newValue }) =>
            peopleDays == null || !sameValue(oldValue, newValue),
        )
        .map((row) => [row, row]),
    );
  }
  const today = await readToday(database);
  return new Map(
    rows.flatMap((row) => {
      const told = changeAsToday(row, today);
      return told === undefined ? [] : [[row, told] as const];
    }),
  );
}

// Each column's tier now, read only when a change in a column is judged, and then once.
export const columnTiersNow = (database: HistoryReader): TierNow =>
  readOnce(async () =>
    personTier(await columnsWithAdded(database, undefined), []),
  );

async function namedRows(
  database: HistoryReader,
  actor: Actor,
  made: readonly StoredChange[],
  tierNow: TierNow,
  messages: MessageRule = noMessages,
): Promise<Named> {
  const { subjects } = messages;
  const rows = [
    ...(await asToldTo(database, actor, made.filter(messages.shown))).values(),
  ];
  const rejected = await readRejected(database, rows);
  const judged = [...rows, ...[...rejected.values()].flat()];
  const facts = await readFacts(database, actor, [
    ...rows.map((row) => row.recordId),
    ...judged.flatMap((row) => referencedIds(row)),
    ...[...subjects.values()].map(({ id }) => id),
  ]);
  // A hire's manager, and a team's members and lead, may be planned hires too, named as any hire is,
  // as are the hires a value links to.
  const hireRows = rows.filter((row) => row.recordType === "planned-hire");
  await nameHires(
    database,
    actor,
    [
      ...hireRows.map((row) => row.recordId),
      ...hireRows
        .filter((row) => row.field === "managerId")
        .flatMap((row) => [row.oldValue, row.newValue])
        .filter((value): value is string => typeof value === "string"),
      ...rows
        .filter((row) => row.recordType === "feature-team")
        .flatMap(peopleNamedBy),
      ...judged
        .flatMap((row) => [row.oldValue, row.newValue])
        .flatMap(linkedIdsOf("planned_hires")),
      ...[...subjects.values()]
        .filter(({ kind }) => kind === "hire")
        .map(({ id }) => id),
    ],
    facts,
  );
  const parts = await partsOf(database, rows);
  await nameByParts(database, actor, rows, parts, facts);
  nameLookupsShown(rows, facts);
  // Lists and pages named only through their choices, columns, and rows.
  await readFacts(
    database,
    actor,
    [...facts.lists.values(), ...facts.pages.values()].filter(
      (id) => !facts.names.has(id),
    ),
    facts,
  );
  // Readers who do not see start and end dates see nobody who has not started or has left, as People
  // hides them: neither a person's own changes, nor records about them, nor a hire's manager or
  // filler, a team's lead, or a project's or proposal's owner naming them, an owner only while not
  // yet started.
  const seesPersonal = seesEmployment(actor);
  const hidden = await unseenBy(
    database,
    actor,
    [
      ...rows.flatMap(peopleNamedBy),
      ...[...rejected.values()].flat().flatMap(namedInDraft),
    ],
    judged.flatMap(ownersNamedBy),
  );
  const seenRows = (
    await visibleRows(database, actor, rows, facts, tierNow, rejected, subjects)
  ).filter(
    ({ row }) =>
      !(row.recordType === "person" && hidden.people.has(row.recordId)),
  );
  const hireFilledBy = new Map(
    [...(await readFillsBy(database, [...hidden.people]))].map(
      ([hireId, personId]) => [personId, hireId],
    ),
  );
  const visible = seenRows.filter(
    ({ row }) =>
      !teamRowShowsNoOne(row, hidden.people, hireFilledBy) &&
      // Only a rejection has a draft it rejected.
      !draftNamesUnseen(rejected.get(row.id) ?? [], hidden),
  );
  return {
    visible,
    names: facts.names,
    approvedNames: facts.approvedNames,
    lists: facts.lists,
    pages: facts.pages,
    hidden,
    seesPersonal,
    subjects,
    cycles: () => nameCycles(database, actor, rows),
  };
}

// Of the people and owners named, those the actor doesn't see: none to an actor who sees start
// and end dates.
async function unseenBy(
  database: HistoryReader,
  actor: Actor,
  people: readonly string[],
  owners: readonly string[],
): Promise<Unseen> {
  if (seesEmployment(actor)) return { people: new Set(), owners: new Set() };
  const today = await readToday(database);
  return {
    people: await notCurrentAmong(database, actor, [...new Set(people)], today),
    owners: await hiddenPeople(database, actor, owners, "projects", today),
  };
}

// The drafts, by record, of which the actor doesn't see every change, and so not the reason a
// rejection gives for it, by the history's own rules: each change shown, and nobody named whom the
// actor doesn't see, given each column's tier now, read once for every actor judged.
export async function draftsNotSeenWhole(
  database: HistoryReader,
  actor: Actor,
  drafts: ReadonlyMap<string, readonly StoredChange[]>,
  tables: ReadonlyMap<string, ColumnTable>,
  tierNow: TierNow,
): Promise<Set<string>> {
  const all = [...drafts.values()].flat();
  const shown = await shownChanges(
    database,
    actor,
    all,
    tables,
    tierNow,
    false,
  );
  const hidden = await unseenBy(
    database,
    actor,
    all.flatMap(namedInDraft),
    all.flatMap(ownersInDraft),
  );
  return new Set(
    [...drafts].flatMap(([id, draft]) =>
      draft.some((change) => !shown.has(change)) ||
      draftNamesUnseen(draft, hidden)
        ? [id]
        : [],
    ),
  );
}

// Each of the changes given that the actor may see, by the history's own rules, given the tables of
// the columns they may be to, such as a value not yet saved, as the history would show it, or
// undefined for a field the history doesn't show.
export async function shownChanges(
  database: HistoryReader,
  actor: Actor,
  rows: readonly StoredChange[],
  tables: ReadonlyMap<string, ColumnTable>,
  tierNow: TierNow = columnTiersNow(database),
  // Whether the values are wanted in words, rather than only which changes are shown.
  inWords = true,
): Promise<Map<StoredChange, ChangedField | undefined>> {
  const told = await asToldTo(
    database,
    actor,
    rows.filter(showsChange(actor, tables)),
  );
  const named = await namedRows(database, actor, [...told.values()], tierNow);
  const namers = rowNamers(named, actor);
  const visible = new Set(named.visible.map(({ row }) => row));
  const cycles = inWords ? await named.cycles() : unnamed;
  return new Map(
    [...told]
      .filter(([, row]) => visible.has(row))
      .map(([change, row]) => {
        const { name, valueName } = namers(row);
        return [
          change,
          oneField(row, changedFields(row, name, valueName, cycles)),
        ];
      }),
  );
}

// The changes shown, with those given up on publishing as the user's change to the draft: each
// field once, from the user's value to the one kept, and a whole record given up left out, since
// taking back its addition or removal didn't add or remove it.
export function shownGivenUp(
  visible: readonly { row: StoredChange; tier: Tier }[],
  givenUp: ReadonlySet<string>,
): { row: StoredChange; tier: Tier }[] {
  const keyOf = (row: StoredChange) =>
    `${row.changeSetId} ${row.recordType} ${row.recordId} ${row.field}`;
  const kept = visible.filter(
    ({ row }) => givenUp.has(row.changeSetId) && row.action === "changed",
  );
  const last = new Map(kept.map(({ row }) => [keyOf(row), row.newValue]));
  const shown = new Set<string>();
  return visible.flatMap((each) => {
    const { row } = each;
    if (!givenUp.has(row.changeSetId)) return [each];
    const key = keyOf(row);
    if (row.action !== "changed" || shown.has(key)) return [];
    shown.add(key);
    return [{ ...each, row: { ...row, newValue: last.get(key) } }];
  });
}

interface Batch {
  entries: { entry: ChangeEntry; sensitive: boolean }[];
  // The last change set read, to read on from, or null when there are no more.
  next: string | null;
}

// Up to a number of change sets saved before the one named, or the latest, holding a change the
// actor may see.
async function readBatch(
  database: Database,
  actor: Actor,
  mayShow: SQL,
  before: string | undefined,
  limit: number,
  tierNow: TierNow,
  reads: (subjects: readonly Subject[]) => Promise<ReadonlySet<Subject>>,
): Promise<Batch> {
  const sets = await database
    .select({
      id: changeSets.id,
      kind: changeSets.kind,
      madeAt: changeSets.madeAt,
      madeBy: users.name,
      madeAs: roles.name,
      makerId: changeSets.madeBy,
    })
    .from(changeSets)
    .leftJoin(users, eq(users.id, changeSets.madeBy))
    .leftJoin(roles, eq(roles.id, changeSets.madeAsRoleId))
    .where(
      and(
        seenSets(actor),
        exists(
          database
            .select({ one: sql`1` })
            .from(changes)
            .where(and(eq(changes.changeSetId, changeSets.id), mayShow)),
        ),
        before === undefined
          ? undefined
          : // The inner query's columns name its own change set, the one asked for.
            sql`(${changeSets.madeAt}, ${changeSets.id}) < (${database
              .select({ madeAt: changeSets.madeAt, id: changeSets.id })
              .from(changeSets)
              .where(eq(changeSets.id, before))})`,
      ),
    )
    .orderBy(desc(changeSets.madeAt), desc(changeSets.id))
    .limit(limit + 1);
  const page = sets.slice(0, limit);
  const read: StoredChange[] = [];
  for (const chunk of inChunks(page.map(({ id }) => id))) {
    read.push(
      ...(await database
        .select()
        .from(changes)
        .where(and(inArray(changes.changeSetId, chunk), mayShow))
        .orderBy(asc(changes.id))),
    );
  }
  const made = new Set(
    page.filter(({ makerId }) => makerId === actor.user.id).map(({ id }) => id),
  );
  const rows = shownInHistory(read, (changeSetId) => made.has(changeSetId));
  const rule = await readMessageRule(
    database,
    actor,
    rows,
    reads,
    async (own) =>
      (await namedRows(database, actor, own, tierNow)).visible.map(
        ({ row }) => row,
      ),
  );
  const named = await namedRows(database, actor, rows, tierNow, rule);
  const givenUp = new Set(
    page.filter(({ kind }) => kind === "given-up").map(({ id }) => id),
  );
  const bySet = new Map<string, { rows: StoredChange[]; sensitive: boolean }>();
  // A change linking only people hidden would tell that someone was linked.
  const visible = named.visible.filter(
    ({ row }) =>
      row.action !== "changed" ||
      !changesOnlyHidden(
        row.oldValue,
        row.newValue,
        unseenIn(row, named.hidden),
      ),
  );
  const cycles = await named.cycles();
  for (const { row, tier } of shownGivenUp(visible, givenUp)) {
    const held = bySet.get(row.changeSetId) ?? { rows: [], sensitive: false };
    held.rows.push(row);
    held.sensitive ||= recordsReads(tier);
    bySet.set(row.changeSetId, held);
  }
  return {
    entries: page.flatMap((set) => {
      const held = bySet.get(set.id);
      return held === undefined
        ? []
        : [
            {
              entry: {
                id: set.id,
                kind: rulesOf(set.kind).shownAs,
                madeAt: set.madeAt.toISOString(),
                madeBy: set.madeBy,
                madeAs: set.madeAs,
                records: recordsOf(held.rows, named, actor, cycles),
              },
              sensitive: held.sensitive,
            },
          ];
    }),
    // Older entries start after the last change set read, which a full batch always has. A change
    // set read but hidden since, because what it changed has become more sensitive, is skipped.
    next: sets.length > limit ? (page.at(-1) as { id: string }).id : null,
  };
}

// The text a search looks in: who saved the change set, and the names and values of what it
// changed.
function searchedText(entry: ChangeEntry): string {
  return [
    entry.madeBy ?? "Fathom",
    ...entry.records.map(recordSearchText),
  ].join(" ");
}

// Whether the change history shows the actor a record's removal, as the History page would, with
// nothing since: undoing a removal puts the record back, live, as a later change.
export async function historyShowsRemoval(
  database: Database,
  actor: Actor,
  recordId: string,
): Promise<boolean> {
  const mayShow = opensWith(pageNeeds.changes, actor)
    ? changesShownTo(actor)
    : undefined;
  if (mayShow === undefined) return false;
  const [latest] = await database
    .select({ action: changes.action, changeSetId: changes.changeSetId })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(and(eq(changes.recordId, recordId), eq(changes.draft, false)))
    .orderBy(...latestFirst)
    .limit(1);
  if (latest?.action !== "deleted") return false;
  const removals = await database
    .select({ row: changes })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        eq(changes.changeSetId, latest.changeSetId),
        eq(changes.recordId, recordId),
        eq(changes.action, "deleted"),
        mayShow,
        seenSets(actor),
      ),
    );
  const { visible } = await namedRows(
    database,
    actor,
    removals.map(({ row }) => row),
    columnTiersNow(database),
  );
  return visible.length > 0;
}

// The change sets saved before the one named, or the latest, holding a change the actor may see,
// and, when searching, holding every word searched for. Reading goes on until there is a page of
// entries or as many change sets have been read as one request may, and the next page goes on from
// there.
export async function readChangeHistory(
  database: Database,
  actor: Actor,
  before?: string,
  search = "",
): Promise<ReadChangeHistory> {
  const mayShow = changesShownTo(actor);
  const words = searchWords(search);
  // Each column's tier now, read once for every batch.
  const tierNow = columnTiersNow(database);
  // Who reads each discussion, with any page it needs read once for every batch.
  const reads = discussionReader(database, actor);
  const found: Batch["entries"] = [];
  let next: string | null = before ?? null;
  let read = 0;
  do {
    const batch = await readBatch(
      database,
      actor,
      mayShow,
      next ?? undefined,
      shownChangeSets,
      tierNow,
      reads,
    );
    found.push(
      ...batch.entries.filter(({ entry }) =>
        matchesWords(searchedText(entry), words),
      ),
    );
    next = batch.next;
    read += shownChangeSets;
  } while (
    next !== null &&
    found.length < shownChangeSets &&
    read < searchedChangeSets
  );
  return {
    entries: found.map(({ entry }) => entry),
    next,
    includedSensitive: found.some(({ sensitive }) => sensitive),
  };
}
