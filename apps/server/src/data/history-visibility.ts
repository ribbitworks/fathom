// SPDX-License-Identifier: Apache-2.0

// Which changes in the change history each reader may see, by the kinds and classes of data their
// roles cover. Part of the data access layer.

import { columnOfField } from "./dated-changes.ts";
import {
  changes,
  changeSets,
  fieldOfValue,
  inChunks,
  lists,
  messages,
} from "@fathom/db";
import {
  type ColumnTable,
  columnTableOf,
  columnTables,
  type DiscussedKind,
  discussedKindSchema,
  discussionClass,
  type Permission,
  readsDiscussionsOf,
  recordTypeSchema,
  seesClass,
  seesColumnTable,
  type Tier,
  tierSchema,
} from "@fathom/shared";
import {
  and,
  eq,
  inArray,
  ne,
  notExists,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  type Actor,
  mostSensitive,
  seesSensitivity,
  type Sensitivity,
  storedTier,
  tierOfSensitivity,
} from "../access.ts";
import {
  isPrivateRecordType,
  type RecordType,
  type StoredChange,
} from "./changes.ts";
import {
  linkedPeopleChanged,
  linkedPeopleOf,
  linkedRecordsOf,
  seesLinksTo,
} from "./column-types.ts";
import { rejectedField } from "./draft-records.ts";
import { featureTeamTier } from "./feature-team-sight.ts";
import {
  type HireTier,
  hireSensitivities,
  hiringPlanFields,
  readHireTier,
} from "./hire-fields.ts";
import { linkingTableOf } from "./linked-people.ts";
import { currentOn, datesOf } from "./listed-people.ts";
import { readsKind } from "./record-state.ts";
import { recordKinds } from "./records.ts";
import {
  columnChangeTier,
  type ColumnsState,
  draftedField,
  emptyColumns,
  fieldRecord,
} from "./column-state.ts";
import { draftsForRules } from "./drafts.ts";
import { readState } from "./list-state.ts";
import { readColumnsById } from "./values.ts";
import {
  opensAnyViews,
  readKeptViewChanges,
  seesViewHistory,
  type ViewNow,
  viewsNow,
} from "./view-history.ts";
import {
  type Facts,
  type HistoryReader,
  isColumn,
  strings,
} from "./history-names.ts";
import { madeInOrder, placeMade } from "./history-order.ts";
import { ownPrivateChanges } from "./private-history.ts";

// Configuration is seen by those who may open the configuration pages, and people by those who may
// see people. A table's columns go with its records, and saved views are seen by those who open
// their table's page.
const configurationKinds: readonly RecordType[] = [
  "list",
  "list-item",
  "choice-order",
];
const columnKinds: readonly RecordType[] = ["field"];
const judgedByClass = new Set<string>([...configurationKinds, ...columnKinds]);
const peopleKinds: readonly RecordType[] = ["person"];

// The hiring plan, by those who see people and the hiring plan.
const hiringKinds: readonly RecordType[] = ["planned-hire"];

// The plan's records, such as release streams, and the planning settings.
const planKinds: readonly RecordType[] = recordTypeSchema.options;

// The kinds of the plan's records the actor sees: General plan data, seen with the permissions each
// kind is read with rather than through the tiers of people's data, and, for a kind that needs one,
// with every class of data its view needs.
const seenPlanKinds = (actor: Actor): RecordType[] =>
  recordKinds.filter((kind) => readsKind(kind, actor)).map((kind) => kind.type);

// Each list's visibility now: as it is, or, for a list deleted since, as it was last recorded. A
// tier the server no longer knows is treated as the most sensitive rather than trusted.
async function listTiersNow(
  database: HistoryReader,
  facts: Facts,
): Promise<(listId: string | undefined) => Tier> {
  const ids = [...new Set(facts.lists.values())];
  const tiers = new Map<string, Tier>(
    [...facts.visibilities].map(([id, value]) => [id, storedTier(value)]),
  );
  for (const chunk of inChunks(ids)) {
    const rows = await database
      .select({ id: lists.id, visibility: lists.visibility })
      .from(lists)
      .where(inArray(lists.id, chunk));
    for (const { id, visibility } of rows) {
      tiers.set(id, storedTier(visibility));
    }
  }
  return (listId) =>
    listId === undefined ? "general" : (tiers.get(listId) ?? "general");
}

// Whether the actor sees a change, by the rule of its kind of record. Feature teams' details are
// seen with View Feature teams and the classes they are kept in, whether or not the reader sees
// people, but their drafts only with people.
function seesRowOfKind(
  actor: Actor,
  row: StoredChange,
  tier: Tier,
  sensitivities: readonly Sensitivity[],
  seenPlan: readonly RecordType[],
): boolean {
  // Only the changes to the actor's own pages are read at all; each is seen in every class it was
  // made in and is in now.
  if (isPrivateRecordType(row.recordType)) {
    return sensitivities.every((each) =>
      seesClass(actor.permissions, tierOfSensitivity(actor.dataClasses)(each)),
    );
  }
  if (row.recordType === "feature-team") {
    return (
      (!row.draft || actor.permissions.includes("people:view")) &&
      seesClass(actor.permissions, tier)
    );
  }
  // Configuration and columns are seen without people, at the classes their changes need.
  if (judgedByClass.has(row.recordType)) {
    return seesClass(actor.permissions, tier);
  }
  if (planKinds.includes(row.recordType as RecordType)) {
    return (
      seenPlan.includes(row.recordType as RecordType) && tier === "general"
    );
  }
  return sensitivities.every((each) => seesSensitivity(actor, each));
}

// A record's draft as a rejection found it, from the changes to each of the record's fields since
// the field was last changed live, up to the rejection: each that is a change to its draft, other
// than a rejection's own reason. Every save of a draft counts, since each is recorded against the
// save before it, so the first holds the live value it replaces. A field changed live since, as by
// approving the draft or removing an unrelated column, is not the draft's. A discard still counts,
// since it holds the value taken back; a reason is never judged as less sensitive than its draft.
export const draftAsRejected = (
  sinceLive: readonly StoredChange[],
): StoredChange[] =>
  sinceLive.filter((change) => change.draft && change.field !== rejectedField);

// Changes saved with the rejection count too, as undoing a discard restores a rejected draft's reason
// before its values.
export async function readRejected(
  database: HistoryReader,
  rows: readonly StoredChange[],
): Promise<Map<number, StoredChange[]>> {
  const rejections = rows.filter((row) => row.field === rejectedField);
  const found = new Map<number, StoredChange[]>(
    rejections.map(({ id }) => [id, []]),
  );
  const rejection = alias(changes, "rejection");
  const rejectionSet = alias(changeSets, "rejection_set");
  const live = alias(changes, "live");
  const liveSet = alias(changeSets, "live_set");
  const placeOfChange = placeMade(changeSets.madeAt, changes.id);
  const placeOfRejection = placeMade(rejectionSet.madeAt, rejection.id);
  const placeOfLive = placeMade(liveSet.madeAt, live.id);
  for (const chunk of inChunks(rejections.map(({ id }) => id))) {
    const sinceLive = await database
      .select({ rejectionId: rejection.id, change: changes })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .innerJoin(
        rejection,
        and(
          eq(rejection.recordType, changes.recordType),
          eq(rejection.recordId, changes.recordId),
        ),
      )
      .innerJoin(rejectionSet, eq(rejectionSet.id, rejection.changeSetId))
      .where(
        and(
          inArray(rejection.id, chunk),
          or(
            sql`${placeOfChange} < ${placeOfRejection}`,
            eq(changes.changeSetId, rejection.changeSetId),
          ),
          eq(changes.draft, true),
          ne(changes.field, rejectedField),
          notExists(
            database
              .select({ one: sql`1` })
              .from(live)
              .innerJoin(liveSet, eq(liveSet.id, live.changeSetId))
              .where(
                and(
                  eq(live.recordType, changes.recordType),
                  eq(live.recordId, changes.recordId),
                  eq(live.field, changes.field),
                  eq(live.draft, false),
                  sql`${placeOfLive} > ${placeOfChange}`,
                  or(
                    sql`${placeOfLive} < ${placeOfRejection}`,
                    eq(live.changeSetId, rejection.changeSetId),
                  ),
                ),
              ),
          ),
        ),
      )
      .orderBy(rejection.id, ...madeInOrder);
    for (const { rejectionId, change } of sinceLive) {
      found.get(rejectionId)?.push(change);
    }
  }
  return new Map(
    [...found].map(([id, changed]) => [id, draftAsRejected(changed)]),
  );
}

// The class now of each column the rows change, its list's included: live, as its page reads it
// for a private page's column, so a lookup there is as sensitive as the column it shows, and as the
// waiting draft of one on a table makes it, whichever is stricter, so a column only drafted to be
// added has one too. A column since removed, or whose draft adding it is gone, has none. Only the
// columns the rows change, and their drafts, are read, and the lists only for a draft.
async function changedColumnTiers(
  database: HistoryReader,
  rows: readonly StoredChange[],
): Promise<Map<string, Tier>> {
  const ids = [
    ...new Set(
      rows
        .filter(({ recordType }) => isColumn(recordType))
        .map(({ recordId }) => recordId),
    ),
  ];
  if (ids.length === 0) return new Map();
  const live = await readColumnsById(database, ids);
  const tiers = new Map(live.map(({ id, tier }) => [id, tier]));
  const fieldDrafts = await draftsForRules(database, "field", ids);
  if (fieldDrafts.size === 0) return tiers;
  const state: ColumnsState = {
    ...emptyColumns(await readState(database)),
    fields: new Map(live.map((column) => [column.id, fieldRecord(column)])),
    fieldDrafts,
  };
  for (const id of fieldDrafts.keys()) {
    tiers.set(
      id,
      mostSensitive([
        ...[tiers.get(id)].filter((tier) => tier !== undefined),
        columnChangeTier(state, [draftedField(state, id)]),
      ]),
    );
  }
  return tiers;
}

// Each column's tier now, read when first asked for.
export type TierNow = () => Promise<(field: string) => Tier>;

const isHire = ({ recordType }: StoredChange): boolean =>
  recordType === "planned-hire";

// Whether a change is judged by its column's tier now: a person's details, a private row's values,
// and a hire's values.
const judgedByColumn = (row: StoredChange): boolean =>
  row.recordType === "person" ||
  row.recordType === "private-row" ||
  (isHire(row) && fieldOfValue(row.field) !== null);

// Leaves out the changes the actor may not see: those to kinds of record their role does not cover,
// those kept with another user's personal saved view, and those in tiers they do not see, as sensitive as
// they were when made or are now, whichever is more: a person's choices in a column whose list has
// since become more sensitive, or a saved view on such a column.
export async function visibleRows(
  database: HistoryReader,
  actor: Actor,
  rows: readonly StoredChange[],
  facts: Facts,
  tierNow: TierNow,
  rejected: ReadonlyMap<number, readonly StoredChange[]>,
  // The record each message is on, whose discussion's class now its changes need.
  subjects: ReadonlyMap<string, { kind: DiscussedKind }>,
): Promise<{ row: StoredChange; tier: Tier }[]> {
  const listTier = await listTiersNow(database, facts);
  const columnTierNow = await changedColumnTiers(database, rows);
  // Each read only when a change judged needs it, since each reads every column.
  const judged = [...rows, ...[...rejected.values()].flat()];
  const columnTier = judged.some(judgedByColumn) ? await tierNow() : undefined;
  const hireTierNow = judged.some(isHire)
    ? await readHireTier(database)
    : undefined;
  // A person's details are as sensitive as they are now, such as a position as its list, their
  // choices, and a planned hire's, as the lists they come from, and as their column's list, even
  // once the column is deleted or draws on another list, and their links as the web link column's
  // visibility last recorded, even once the column is deleted. A private row's values are judged
  // the same way, by their column's class and list now.
  const valueTiers = (row: StoredChange): Tier[] => {
    const columnId = fieldOfValue(row.field);
    // Read above, since this row is judged by its column.
    const tierOf = columnTier as (field: string) => Tier;
    if (columnId === null) return [tierOf(row.field)];
    const visibility = facts.visibilities.get(columnId);
    return [
      tierOf(row.field),
      listTier(facts.lists.get(columnId)),
      ...(visibility === undefined ? [] : [storedTier(visibility)]),
      ...[row.oldValue, row.newValue]
        .flatMap(strings)
        .map((choiceId) => listTier(facts.lists.get(choiceId))),
    ];
  };
  // Every definition each view has had, so a view renamed on a page without its definition still
  // has the tier of the columns it uses.
  const viewIds = [
    ...new Set(
      rows
        .filter((row) => row.recordType === "saved-view")
        .map(({ recordId }) => recordId),
    ),
  ];
  const held = new Map<string, unknown[]>(viewIds.map((id) => [id, []]));
  for (const chunk of inChunks(viewIds)) {
    const definitions = await database
      .select({
        recordId: changes.recordId,
        oldValue: changes.oldValue,
        newValue: changes.newValue,
      })
      .from(changes)
      .where(
        and(
          eq(changes.recordType, "saved-view"),
          eq(changes.field, "definition"),
          inArray(changes.recordId, chunk),
        ),
      );
    for (const { recordId, oldValue, newValue } of definitions) {
      (held.get(recordId) as unknown[]).push(oldValue, newValue);
    }
  }
  const views =
    held.size === 0
      ? new Map<string, ViewNow>()
      : await viewsNow(database, actor, held);
  const keptViewChange = await readKeptViewChanges(database, actor, viewIds);
  const seenPlan = seenPlanKinds(actor);
  // A Record column's changes, and the values recorded in it, are seen only by those who see the
  // table it links to, as recorded with the column or, failing that, as the values name it.
  const linksSeen = (row: StoredChange): boolean => {
    const columnId = isColumn(row.recordType)
      ? row.recordId
      : columnOfField(row.field);
    if (columnId === null) return true;
    const linkedTable =
      facts.linkedTables.get(columnId) ??
      linkedRecordsOf(row.newValue)?.table ??
      linkedRecordsOf(row.oldValue)?.table;
    return seesLinksTo(actor, linkedTable);
  };
  const discussionClassNow = (row: StoredChange): Tier[] =>
    [subjects.get(row.recordId)]
      .filter((subject) => subject !== undefined)
      .map(({ kind }) => discussionClass(actor.dataClasses, kind));
  const tiersNow = (row: StoredChange): Tier[] => [
    ...(row.recordType === "message" ? discussionClassNow(row) : []),
    ...(judgedByColumn(row) ? valueTiers(row) : []),
    ...(row.recordType === "feature-team"
      ? [featureTeamTier(actor.dataClasses)(row.field)]
      : []),
    ...(isColumn(row.recordType)
      ? [columnTierNow.get(row.recordId)].filter((tier) => tier !== undefined)
      : []),
    ...(isHire(row)
      ? // Read above, since this row is a hire's.
        [(hireTierNow as HireTier)(row.field)]
      : []),
  ];
  // What a reader needs to see a change: each tier it was recorded at or has now, since each is its
  // own permission, not only the most sensitive. A tier the server no longer knows is treated as the
  // most sensitive rather than trusted. A hire's own details are seen with the hiring plan, whatever
  // tier they were recorded at.
  const sensitivitiesOf = (
    row: StoredChange,
    also: readonly Tier[] = [],
  ): Sensitivity[] => {
    const tiers = [storedTier(row.tier), ...tiersNow(row), ...also];
    return isHire(row) ? hireSensitivities(row.field, tiers) : tiers;
  };
  return rows.flatMap((row) => {
    if (![row, ...(rejected.get(row.id) ?? [])].every(linksSeen)) return [];
    // A rejection's reason needs what each change it rejected needs too.
    const sensitivities = [
      ...sensitivitiesOf(
        row,
        row.recordType === "saved-view"
          ? // Every view in the rows has its tier, found just above.
            [(views.get(row.recordId) as ViewNow).tier]
          : [],
      ),
      ...(rejected.get(row.id) ?? []).flatMap((change) =>
        sensitivitiesOf(change),
      ),
    ];
    const tier = mostSensitive(
      sensitivities.map(tierOfSensitivity(actor.dataClasses)),
    );
    const seen =
      row.recordType === "saved-view"
        ? !keptViewChange(row) &&
          seesViewHistory(
            actor,
            views.get(row.recordId) as ViewNow,
            sensitivities.map(tierOfSensitivity(actor.dataClasses)),
          )
        : seesRowOfKind(actor, row, tier, sensitivities, seenPlan);
    return seen ? [{ row, tier }] : [];
  });
}

// Which of the people and planned hires given are people not current today, who have not started
// or have left. Planned hires are never among them.
export async function notCurrentAmong(
  database: HistoryReader,
  actor: Actor,
  ids: readonly string[],
  today: string,
): Promise<Set<string>> {
  const dates = await datesOf(database, actor, ids);
  return new Set(
    [...dates].flatMap(([id, recorded]) =>
      currentOn(recorded, today) ? [] : [id],
    ),
  );
}

// The people a change names, whom a reader who doesn't see start and end dates may not see while
// they haven't started or once they have left: the person changed, a team's lead, a hire's manager
// or filler, and the people a Record column of People or a private page links to. A planned hire
// leading a team is never hidden.
export function peopleNamedBy(row: StoredChange): string[] {
  const linked = linksOnPlan(row) ? [] : linkedBy(row);
  if (row.recordType === "person") return [row.recordId, ...linked];
  if (linked.length > 0) return linked;
  return (row.recordType === "planned-hire" &&
    (row.field === "managerId" || row.field === "filledBy")) ||
    (row.recordType === "feature-team" && row.field === "leadId")
    ? valuesNamed(row)
    : [];
}

// The people a change links or no longer links, or keeps.
const linkedBy = (row: StoredChange): string[] =>
  [row.oldValue, row.newValue].flatMap(linkedPeopleOf);

// Whether a change is to a Record column of the plan's links to people.
const linksOnPlan = (row: StoredChange): boolean =>
  linkingTableOf(row.recordType) !== "people" && linkedBy(row).length > 0;

// The owners a change names, and the people a Record column of the plan links to, whom the plan hides
// only while they haven't started, naming those who have left as retired.
export const ownersNamedBy = (row: StoredChange): string[] => {
  if (linksOnPlan(row)) return linkedBy(row);
  return namesOwner(row) ? valuesNamed(row) : [];
};

// Those a change names whom a reader doesn't see, as the table it is to hides them.
export const unseenIn = (
  row: StoredChange,
  { people, owners }: Unseen,
): ReadonlySet<string> =>
  namesOwner(row) || linksOnPlan(row) ? owners : people;

// Whether a change is to a project's or proposal's owner.
const namesOwner = (row: { recordType: string; field: string }) =>
  (row.recordType === "project" || row.recordType === "proposal") &&
  row.field === "ownerId";

const valuesNamed = (row: StoredChange) =>
  [row.oldValue, row.newValue].filter(
    (value): value is string => typeof value === "string",
  );

// Those a reader doesn't see: people who haven't started or have left, and owners who haven't
// started, since the plan names an owner who has left as retired.
export interface Unseen {
  people: ReadonlySet<string>;
  owners: ReadonlySet<string>;
}

// The people a change to a draft names, as a reason rejecting it may: for those a Record column of
// People links to, those it adds or removes; for a lead's day, those it dates; otherwise as the
// change names them.
export function namedInDraft(change: StoredChange): string[] {
  if (!linksOnPlan(change) && linkedBy(change).length > 0) {
    return [
      ...(change.recordType === "person" ? [change.recordId] : []),
      ...linkedPeopleChanged(change.oldValue, change.newValue),
    ];
  }
  if (change.recordType === "feature-team" && change.field === "leadFrom") {
    return [change.oldValue, change.newValue].flatMap((days) =>
      typeof days === "object" && days !== null ? Object.keys(days) : [],
    );
  }
  return peopleNamedBy(change);
}

// The owners a change to a draft names, with the people a Record column of the plan adds or removes.
export const ownersInDraft = (change: StoredChange): string[] =>
  linksOnPlan(change)
    ? linkedPeopleChanged(change.oldValue, change.newValue)
    : ownersNamedBy(change);

// Whether a rejected draft names someone the reader doesn't see, whom its reason may name too.
export const draftNamesUnseen = (
  draft: readonly StoredChange[],
  { people, owners }: Unseen,
): boolean =>
  draft.some(
    (change) =>
      namedInDraft(change).some((id) => people.has(id)) ||
      ownersInDraft(change).some((id) => owners.has(id)),
  );

// The changes of some kinds an area the actor sees shows: those at a tier the actor sees, or to one
// of some fields whatever their tier, and, for columns, those of the tables given.
interface ShownChanges {
  kinds: readonly string[];
  tiers: readonly Tier[];
  fields?: readonly string[];
  tables?: readonly ColumnTable[];
  // For messages, the kinds of record whose discussions the actor reads.
  discussed?: readonly DiscussedKind[];
}

const discussedKinds = (actor: Actor): DiscussedKind[] =>
  discussedKindSchema.options.filter((kind) => readsDiscussionsOf(actor, kind));

// Whether a change is to a message on a record of one of the kinds given.
const onDiscussed = (kinds: readonly DiscussedKind[]): SQL =>
  sql`${changes.recordId} IN (SELECT ${messages.id}::text FROM ${messages} WHERE ${inArray(messages.subjectKind, [...kinds])})`;

// The tables whose columns' changes the actor sees: those whose records they see.
const seenColumnTables = (actor: Actor): ColumnTable[] =>
  columnTables.filter((table) => seesColumnTable(actor.permissions, table));

// The changes each area the actor sees shows. Configuration and columns are seen whether or not
// the role sees people, so each area shows the classes the role sees.
function shownAreas(actor: Actor): ShownChanges[] {
  const has = (permission: Permission) =>
    actor.permissions.includes(permission);
  const tiers = tierSchema.options.filter((tier) =>
    seesClass(actor.permissions, tier),
  );
  const plan = seenPlanKinds(actor);
  const tables = seenColumnTables(actor);
  const areas: (ShownChanges | false)[] = [
    has("configuration:view") && { kinds: configurationKinds, tiers },
    tables.length > 0 && { kinds: columnKinds, tiers, tables },
    has("people:view") && { kinds: peopleKinds, tiers },
    // A hire's own details are recorded as Confidential, but seen with the hiring plan.
    has("people:view") &&
      seesSensitivity(actor, "hiring-plan") && {
        kinds: hiringKinds,
        tiers,
        fields: hiringPlanFields,
      },
    has("feature-teams:view") && { kinds: ["feature-team"], tiers },
    plan.length > 0 && { kinds: plan, tiers: ["general"] },
    // Which table's views, and the classes they use now, are checked change by change.
    opensAnyViews(actor) && { kinds: ["saved-view"], tiers },
    // Messages on the kinds whose discussions the role reads, none if it reads none. Which of their
    // records, the one rule decides change by change.
    { kinds: ["message"], tiers, discussed: discussedKinds(actor) },
  ];
  return areas.filter((area) => area !== false);
}

const columnKind: RecordType = "field";
const tableField = "tableName";

// The table of the column a change is to, as its history last recorded it, or People for one
// recorded before columns had tables, as columnTableOf has it. One expression for the history's
// filter and for readColumnTables.
function columnTableOfChange(): SQL {
  const recorded = (column: { name: string }) =>
    sql`recorded.${sql.identifier(column.name)}`;
  return sql`coalesce((
    SELECT ${recorded(changes.newValue)} #>> '{}'
    FROM ${changes} AS recorded
    WHERE ${recorded(changes.recordType)} = ${columnKind}
      AND ${recorded(changes.recordId)} = ${changes.recordId}
      AND ${recorded(changes.field)} = ${tableField}
      AND ${recorded(changes.newValue)} IS NOT NULL
    ORDER BY ${recorded(changes.id)} DESC
    LIMIT 1
  ), ${columnTableOf(undefined)})`;
}

// Which changes the actor may see: those of the kinds and classes each area they see shows, or none.
export function changesShownTo(actor: Actor): SQL {
  const shown = [
    ...shownAreas(actor).map(({ kinds, tiers, fields, tables, discussed }) =>
      and(
        inArray(changes.recordType, [...kinds]),
        fields === undefined
          ? inArray(changes.tier, [...tiers])
          : or(
              inArray(changes.tier, [...tiers]),
              inArray(changes.field, [...fields]),
            ),
        tables === undefined
          ? undefined
          : inArray(columnTableOfChange(), [...tables]),
        discussed === undefined ? undefined : onDiscussed(discussed),
      ),
    ),
    ownPrivateChanges(actor),
  ].filter((area) => area !== undefined);
  return sql`(${sql.join([sql`false`, ...shown], sql` OR `)})`;
}

// The table of each column given, as its history last recorded it, for showsChange.
export async function readColumnTables(
  reader: HistoryReader,
  ids: readonly string[],
): Promise<Map<string, ColumnTable>> {
  const found = new Map<string, ColumnTable>();
  for (const chunk of inChunks([...new Set(ids)])) {
    const rows = await reader
      .selectDistinctOn([changes.recordId], {
        recordId: changes.recordId,
        table: sql<string>`${columnTableOfChange()}`,
      })
      .from(changes)
      .where(
        and(
          eq(changes.recordType, columnKind),
          inArray(changes.recordId, chunk),
        ),
      );
    for (const { recordId, table } of rows) {
      found.set(recordId, columnTableOf(table));
    }
  }
  return found;
}

// The same rule as changesShownTo, for a change not read from the history, such as a value not yet
// saved, given the tables of the columns it may be to. A message's record isn't checked here, since
// the history's row rules show a message's changes only by the one rule for discussions.
export function showsChange(
  actor: Actor,
  tablesOf: ReadonlyMap<string, ColumnTable>,
): (
  change: Pick<StoredChange, "recordType" | "recordId" | "field" | "tier">,
) => boolean {
  const areas = shownAreas(actor);
  return ({ recordType, recordId, field, tier }) =>
    areas.some(
      (area) =>
        area.kinds.includes(recordType) &&
        (area.tiers.includes(storedTier(tier)) ||
          (area.fields ?? []).includes(field)) &&
        (area.tables === undefined ||
          area.tables.includes(
            tablesOf.get(recordId) ?? columnTableOf(undefined),
          )),
    );
}
