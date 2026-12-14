// SPDX-License-Identifier: Apache-2.0

// The columns added to tables as their drafts make them: reading them with the lists they draw on,
// the rules a column's draft must keep, and each column as the reader sees it. Part of the data
// access layer.

import { changes, fields, lists, type Reader } from "@fathom/db";
import {
  addedColumnsRefusal,
  builtInHeadingTaken,
  builtInColumnTiers,
  builtInColumnsFrom,
  seesBuiltInColumn,
  seesColumnTable,
  type ColumnTable,
  type RecordTable,
  columnTableOf,
  activityColumnKeys,
  columnTablePolicies,
  canBeRequiredOn,
  editsColumnsOf,
  fieldTypeSchema,
  isAddedColumnId,
  firstLinkedTables,
  customerColumnKeys,
  featureColumnKeys,
  milestoneColumnKeys,
  projectColumnKeys,
  releaseColumnKeys,
  scheduleColumnKeys,
  proposalColumnKeys,
  type Field,
  type FieldDraft,
  linkedTablePolicies,
  linkedTableSchema,
  seesLinkedTable,
  type Tier,
} from "@fathom/shared";
import { and, asc, eq, inArray, min } from "drizzle-orm";
import { type Actor, mostSensitive, seesSensitivity } from "../access.ts";
import { BadRequestError, ConflictError, ForbiddenError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import { readColumnOrder } from "./column-order.ts";
import {
  type Draft,
  drafted,
  type Recorded,
  type Viewer,
} from "./draft-records.ts";
import { draftMakers, everything, fieldsDraftOut } from "./draft-makers.ts";
import { readDrafts } from "./drafts.ts";
import { seesLinksTo, typeOf } from "./column-types.ts";
import { fieldFields } from "./fields.ts";
import {
  keptList,
  listExists,
  type ListsState,
  listTier,
  readState,
} from "./list-state.ts";
import { keyNumberOf, readKeyNumbers } from "./record-keys.ts";
import { type FieldRow, privateTable, readBuiltInTiers } from "./values.ts";

// The table whose columns these are.
export const table = "people";
export const noField = "There is no such column";

// The built-in columns of each table other than People, in the order the tables show them.
const ownColumnKeys: Readonly<Record<RecordTable, readonly string[]>> = {
  features: featureColumnKeys,
  activities: activityColumnKeys,
  proposals: proposalColumnKeys,
  projects: projectColumnKeys,
  customers: customerColumnKeys,
  milestones: milestoneColumnKeys,
  releases: releaseColumnKeys,
  schedules: scheduleColumnKeys,
};

// What differs between the tables that can have columns added, for a column by its recorded table.
export const policyOf = (tableName: unknown) =>
  columnTablePolicies[columnTableOf(tableName)];

// Checks the actor may add and change a table's columns, and returns who to record as making the
// change.
export function columnEditor(actor: Actor, table: ColumnTable): Actor {
  if (!editsColumnsOf(actor.permissions, table)) throw new ForbiddenError();
  return actor;
}

export const duplicateField = "There is already a column with that name";
export const toBeRemoved =
  "This column's draft removes it; discard the draft to change it";

export const fieldRecord = (row: FieldRow): Recorded => ({
  tableName: row.tableName,
  name: row.name,
  type: row.type,
  listId: row.listId,
  visibility: row.visibility,
  linkedTable: row.linkedTable,
  multiple: row.multiple,
  required: row.required,
  unit: row.unit,
  calculation: row.calculation,
  lookupVia: row.lookupVia,
  lookupShows: row.lookupShows,
  dated: row.dated,
});

// Every table's added columns, live and in drafts, and the live order of the People table's columns,
// read together, with the lists they draw on, as the viewer sees them.
export interface ColumnsState {
  fields: Map<string, Recorded>;
  fieldDrafts: Map<string, Draft>;
  liveOrder: string[];
  lists: ListsState;
}

// No columns, where none are read, beside the lists given.
export const emptyColumns = (lists: ListsState): ColumnsState => ({
  fields: new Map(),
  fieldDrafts: new Map(),
  liveOrder: [],
  lists,
});

export async function readColumnsState(
  reader: Reader,
  viewer?: Viewer,
  // The lists as the same viewer sees them, where already read; another's would mix versions.
  lists?: ListsState,
): Promise<ColumnsState> {
  // Every table's columns, since a column's draft is decided the same way whichever table it is on.
  const rows = await reader.select().from(fields).orderBy(asc(fields.id));
  return {
    fields: new Map(rows.map((row) => [row.id, fieldRecord(row)])),
    fieldDrafts: await readDrafts(reader, "field", undefined, viewer),
    liveOrder: await readColumnOrder(reader),
    lists: lists ?? (await readState(reader, viewer)),
  };
}

export const draftedField = (state: ColumnsState, id: string) =>
  drafted(state.fields.get(id), state.fieldDrafts.get(id));

// A column as someone sees it: live, or as a draft makes it, their own unpublished ones included;
// undefined once there is no trace of it.
export async function columnAsSeenBy(
  reader: Reader,
  viewer: string,
  id: string,
): Promise<Recorded | undefined> {
  const state = await readColumnsState(reader, viewer);
  return state.fields.get(id) ?? draftedField(state, id);
}

// Whether a column is on a table; a draft written before columns had tables is on People.
export const isOnTable = (
  state: ColumnsState,
  id: string,
  tableName: ColumnTable,
) =>
  (state.fields.get(id)?.tableName ??
    state.fieldDrafts.get(id)?.fields.tableName ??
    table) === tableName;

export const fieldExists = (state: ColumnsState, id: string) =>
  state.fields.has(id) || state.fieldDrafts.get(id)?.action === "created";

// The columns drafted to be added, in the order they were drafted.
export const addedFields = (
  state: ColumnsState,
  tableName: ColumnTable = table,
): string[] =>
  [...state.fieldDrafts]
    .filter(
      ([id, draft]) =>
        draft.action === "created" &&
        !state.fields.has(id) &&
        draft.fields.tableName === tableName,
    )
    .map(([id]) => id);

const lower = (value: unknown) => String(value).trim().toLowerCase();

// The table a column is on, live or only drafted to be added.
const tableOfField = (state: ColumnsState, id: string, draft?: Draft) =>
  state.fields.get(id)?.tableName ?? draft?.fields.tableName;

// The columns added to a table: those live, and those drafted to be added, as the state holds them.
export const addedColumnsOn = (
  state: ColumnsState,
  within: ColumnTable,
): number =>
  [...state.fields.values()].filter(({ tableName }) => tableName === within)
    .length + addedFields(state, within).length;

// Refuses adding columns to a table past its cap, counted as the state holds them.
export function refuseAddedColumnsPast(
  state: ColumnsState,
  within: ColumnTable,
  adding: number,
): void {
  const refusal = addedColumnsRefusal(
    within,
    addedColumnsOn(state, within),
    adding,
  );
  if (refusal !== undefined) throw new ConflictError(refusal);
}

// Whether another column on the same table has the name: a built-in one, or an added one live or in
// a draft the editor sees, as for lists' names.
export function nameTaken(
  state: ColumnsState,
  name: string,
  except?: string,
  within: unknown = table,
): boolean {
  const wanted = lower(name);
  return (
    builtInHeadingTaken(columnTableOf(within), name) ||
    [...state.fields].some(
      ([id, field]) =>
        id !== except &&
        field.tableName === within &&
        lower(field.name) === wanted,
    ) ||
    [...state.fieldDrafts].some(
      ([id, draft]) =>
        id !== except &&
        tableOfField(state, id, draft) === within &&
        draft.fields.name !== undefined &&
        lower(draft.fields.name) === wanted,
    )
  );
}

// The tier of a column's values, as its type sets it, with each list's tier live or as drafted,
// whichever is more sensitive.
export function columnTier(state: ColumnsState, field: Recorded): Tier {
  const type = typeOf(field);
  return type.tier(type.settings(field), (listId) =>
    listTier(state.lists, listId),
  );
}

// The class a change between versions of a column is recorded at: the strictest of theirs, as
// columnTier gives each, since its name and settings are as sensitive as its values. On a table
// whose columns are all General it is General, as a list drafted with one there, which the state
// may not hold yet, always is.
export function columnChangeTier(
  state: ColumnsState,
  versions: readonly (Recorded | undefined)[],
): Tier {
  const known = versions.filter((version) => version !== undefined);
  const [field] = known;
  if (
    field !== undefined &&
    field.tableName !== privateTable &&
    policyOf(field.tableName).generalOnly
  ) {
    return "general";
  }
  return mostSensitive(known.map((version) => columnTier(state, version)));
}

// Whether a column's draft draws on a list only drafted to be added, whose draft it then uses.
export function usesAddedList(state: ColumnsState, field: Recorded): boolean {
  const { listId } = typeOf(field).settings(field);
  return listId !== null && !state.lists.lists.has(listId);
}

export const badRequest = (message: string) => new BadRequestError(message);

// Refuses a list a column may not draw on: one that is neither live nor drafted to be added, one
// drafted to be removed unless the removal was rejected, or one that is retired: a live list as it is live, since approving its
// retirement is refused while a column draws on it. The refusal is made by the caller's own error.
export async function checkList(
  transaction: Transaction,
  state: ColumnsState,
  listId: string,
  refusal: (message: string) => Error,
) {
  const list = listExists(state.lists, listId)
    ? keptList(state.lists, listId)
    : undefined;
  if (list === undefined) throw refusal("There is no such list");
  if ((state.lists.lists.get(listId) ?? list).retired === true) {
    throw refusal("Choose a list that is not retired");
  }
  // Locked shared, so the list cannot be approved as retired until this draft is saved. A list only
  // drafted to be added has no row yet; the drafts lock keeps its draft in place instead.
  await transaction
    .select({ id: lists.id })
    .from(lists)
    .where(eq(lists.id, listId))
    .for("share");
}

// A column as its row in the database, as approving writes it.
export const columnRow = (id: string, field: Recorded): FieldRow => ({
  id,
  tableName: String(field.tableName),
  // Only drafted columns are approved, never a private page's.
  pageId: null,
  name: String(field.name),
  ...typeOf(field).settings(field),
  required: field.required === true,
  dated: field.dated === true,
});

export const toFieldOut = (
  id: string,
  keyNumber: number,
  field: Recorded,
): Field => {
  const {
    type,
    listId,
    visibility,
    linkedTable,
    multiple,
    unit,
    calculation,
    lookupVia,
    lookupShows,
  } = typeOf(field).settings(field);
  return {
    id,
    keyNumber,
    name: String(field.name),
    type,
    listId,
    visibility,
    linkedTable,
    multiple,
    required: field.required === true,
    unit,
    calculation,
    lookupVia,
    lookupShows,
    ...(field.dated === true ? { dated: true } : {}),
    table: columnTableOf(field.tableName),
  };
};

// Refuses a Record column or lookup on a table whose columns link to none, or linking to a table the
// editor can't see.
export function refuseUnseenLinkedTable(editor: Actor, field: Recorded) {
  const table = linkedTableSchema.safeParse(field.linkedTable);
  if (!table.success) return;
  const { name } = policyOf(field.tableName);
  if (firstLinkedTables[columnTableOf(field.tableName)] === undefined) {
    throw new BadRequestError(`${name} columns can't link to records`);
  }
  if (!seesLinkedTable(editor, table.data)) {
    throw new BadRequestError(
      `This role can't see ${linkedTablePolicies[table.data].name}`,
    );
  }
}

// Refuses a required note column on a table whose records are added where no note can be written.
export function refuseRequiredNote(field: Recorded) {
  if (
    field.required === true &&
    !canBeRequiredOn(
      columnTableOf(field.tableName),
      fieldTypeSchema.parse(field.type),
    )
  ) {
    throw new BadRequestError(
      `A note column on ${policyOf(field.tableName).name} can't be required`,
    );
  }
}

// Whether the actor sees a column, live or only drafted to be added, by the table it links to. A
// column's table never changes, so its live version says, if it has one.
export const seesLinksOf = (
  state: ColumnsState,
  actor: Actor,
  id: string,
): boolean =>
  seesLinksTo(
    actor,
    (state.fields.get(id) ?? state.fieldDrafts.get(id)?.fields)?.linkedTable,
  );

// The columns, live or only drafted to be added, whose values the actor may not see: those linking
// to a table they don't see.
export const unseenColumns = (state: ColumnsState, actor: Actor): Set<string> =>
  new Set(
    [...new Set([...state.fields.keys(), ...state.fieldDrafts.keys()])].filter(
      (id) => !seesLinksOf(state, actor, id),
    ),
  );

// Whether the actor sees a column's values, live or drafted to be added, once it may read the table:
// the table it links to, and, but on a table whose columns are all General, the strictest of its
// classes live, as its draft makes it, and as the submitted draft a private change stands over
// makes it. A column they don't see is not there for them: not shown, not named, and refused as
// one that doesn't exist.
export function seesColumnIn(
  state: ColumnsState,
  actor: Actor,
  id: string,
): boolean {
  const live = state.fields.get(id);
  const draft = state.fieldDrafts.get(id);
  const field = drafted(live, draft) ?? live;
  if (field === undefined || !seesLinksOf(state, actor, id)) return false;
  return seesClassesOf(state, actor, [
    field,
    live,
    submittedUnder(live, draft),
  ]);
}

const submittedUnder = (live: Recorded | undefined, draft: Draft | undefined) =>
  draft?.shared && drafted(live, draft.shared);

// Whether the actor sees the strictest class of the versions of a column given, but on a table whose
// columns are all General.
function seesClassesOf(
  state: ColumnsState,
  actor: Actor,
  versions: readonly [Recorded, ...(Recorded | undefined)[]],
): boolean {
  const [field] = versions;
  // A private page's columns take any class.
  if (
    field.tableName !== privateTable &&
    policyOf(field.tableName).generalOnly
  ) {
    return true;
  }
  return seesSensitivity(
    actor,
    mostSensitive(
      versions
        .filter((version) => version !== undefined)
        .map((version) => columnTier(state, version)),
    ),
  );
}

// The columns a refusal mustn't name, as the actor doesn't see them.
export interface Hidden {
  has: (id: string) => boolean;
}

// A column's table, which no draft changes, for one live or only drafted to be added.
export const columnTableName = (state: ColumnsState, id: string) =>
  (state.fields.get(id) ?? state.fieldDrafts.get(id)?.fields)?.tableName;

// The added columns the actor doesn't see, each checked only when asked: those whose values it
// doesn't see, and those on a shared table it doesn't read, which a lookup following another table
// may be. Built-in columns are named by their fixed headings, never hidden.
export const hiddenColumns = (state: ColumnsState, actor: Actor): Hidden => ({
  has: (id) => {
    const tableName = columnTableName(state, id);
    return (
      isAddedColumnId(id) &&
      (!seesColumnIn(state, actor, id) ||
        (tableName !== privateTable &&
          !seesColumnTable(actor.permissions, columnTableOf(tableName))))
    );
  },
});

// Why a table's columns are all General, where they are.
export const seenByAll = (tableName: unknown): string => {
  const { name } = policyOf(tableName);
  return `Everyone who sees ${name} sees its columns`;
};

// Refuses a column whose values are not General on a table whose readers are all sent them.
export function refuseSensitivePlanColumn(
  state: ColumnsState,
  field: Recorded,
) {
  if (
    policyOf(field.tableName).generalOnly &&
    columnTier(state, field) !== "general"
  ) {
    throw new BadRequestError(
      `${seenByAll(field.tableName)}, so choose a General list or visibility`,
    );
  }
}

// Whether one who may change a table's columns may also remove a column's values: on People, only
// one who sees how sensitive they are; on Features, whose values are General, anyone.
export function mayRemoveValuesOf(
  actor: Actor,
  field: Recorded,
  tier: Tier,
): boolean {
  return policyOf(field.tableName).generalOnly || seesSensitivity(actor, tier);
}

const shownFieldFields = fieldFields.filter((field) => field !== "tableName");

// The columns given, in the order they were first added, which approving one leaves alone.
// Features' columns have no stored order to keep them in until they can be moved.
async function columnsAsAdded(
  reader: Reader,
  ids: readonly string[],
): Promise<string[]> {
  const rows = await reader
    .select({ id: changes.recordId })
    .from(changes)
    .where(
      and(eq(changes.recordType, "field"), inArray(changes.recordId, [...ids])),
    )
    .groupBy(changes.recordId)
    .orderBy(min(changes.id));
  return rows.map(({ id }) => id);
}

// A table's columns as the actor may see them, as their drafts make them, with the drafts beside,
// and the order of the columns they see: on People, those drafted to be added last, and on Features,
// the order they were first added in. A column whose values are
// more sensitive than the actor may see is left out, as are built-in dates for those without
// Personal details.
export async function readColumnsOut(
  reader: Reader,
  actor: Actor,
  tableName: ColumnTable = table,
  // The columns as the actor sees them, when the caller has read them already.
  read?: ColumnsState,
): Promise<{
  fields: Field[];
  order: string[];
}> {
  const state = read ?? (await readColumnsState(reader, actor.user.id));
  const ids = [
    ...[...state.fields]
      .filter(([, field]) => field.tableName === tableName)
      .map(([id]) => id),
    ...addedFields(state, tableName),
  ].filter((id) => seesColumnIn(state, actor, id));
  const makers = await draftMakers(reader, "field", ids, everything, actor);
  const keys = await readKeyNumbers(reader, "column", ids);
  const shown = ids.map((id): Field => {
    const live = state.fields.get(id);
    const draft = state.fieldDrafts.get(id);
    // Every column read is live, or drafted to be added.
    const field = (drafted(live, draft) ?? live) as Recorded;
    return {
      ...toFieldOut(id, keyNumberOf(keys, id), field),
      ...(draft === undefined
        ? {}
        : {
            draft: fieldsDraftOut<FieldDraft["live"]>(
              shownFieldFields,
              live,
              draft,
              makers.get(id),
            ),
          }),
    };
  });
  if (tableName !== "people") {
    const shownIds = new Set(shown.map(({ id }) => id));
    return {
      fields: shown,
      order: [
        // The table is always one of the fixed tables.
        // eslint-disable-next-line security/detect-object-injection
        ...ownColumnKeys[tableName],
        ...(await columnsAsAdded(reader, [...shownIds])),
      ],
    };
  }
  const tiers = await readBuiltInTiers(reader);
  const builtIn = builtInColumnTiers(tiers);
  const visible = new Set([
    ...[...builtIn]
      .filter(
        ([key, tier]) =>
          seesSensitivity(actor, tier) &&
          seesBuiltInColumn(actor.permissions, key) &&
          (builtInColumnsFrom.get(key) ?? []).every((from) =>
            // Every column a built-in one is worked out from is built in too.
            seesSensitivity(actor, builtIn.get(from) as Tier),
          ),
      )
      .map(([key]) => key),
    ...shown.map(({ id }) => id),
  ]);
  return {
    fields: shown,
    order: [...state.liveOrder, ...addedFields(state)].filter((key) =>
      visible.has(key),
    ),
  };
}
