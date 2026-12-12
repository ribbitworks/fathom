// SPDX-License-Identifier: Apache-2.0

// The columns a calculated column works out from, and a lookup follows and shows, and the classes
// they keep it in. Part of the data access layer.

import {
  builtInDayOf,
  builtInShownTier,
  type ClassifiedField,
  type ColumnTable,
  columnTables,
  classifiedColumns,
  classifiedFieldNames,
  classNames,
  columnsUsed,
  type DataClasses,
  type DaySource,
  isAddedColumnId,
  isBuiltInDay,
  columnsReached,
  type BuiltInTiers,
  type LengthSource,
  linkedTableSchema,
  fieldTypeSchema,
  type FieldType,
  hasPlannedEffort,
  holdsDays,
  lookupShowable,
  lookupShowsSpan,
  spanColumnsOf,
  type TeamCalculation,
  type Tier,
} from "@fathom/shared";
import { mostSensitive } from "../access.ts";
import { BadRequestError, ConflictError } from "../errors.ts";
import type { Transaction } from "./changes.ts";
import {
  type ColumnsState,
  columnTableName,
  columnTier,
  draftedField,
  type Hidden,
  isOnTable,
  readColumnsState,
} from "./column-state.ts";
import { typeOf } from "./column-types.ts";
import { lockDrafts } from "./drafts.ts";
import type { Recorded } from "./draft-records.ts";
import { type ListsState, listTier } from "./list-state.ts";
import { refuseUnusableLookup } from "./lookup-columns.ts";
import { privateTable } from "./values.ts";

const calculationOf = (field: Recorded) =>
  typeOf(field).settings(field).calculation;

// The columns a column follows: those a calculation works out from, or the Record column a lookup
// follows and the column it shows. Built-in columns are named by key.
export function columnsFollowed(field: Recorded): string[] {
  const { calculation, lookupVia, lookupShows } = typeOf(field).settings(field);
  if (calculation !== null) return columnsUsed(calculation);
  return lookupVia === null || lookupShows === null
    ? []
    : [lookupVia, lookupShows];
}

const uses = (field: Recorded | undefined, id: string) =>
  field !== undefined && columnsFollowed(field).includes(id);

// How a refusal says a column follows another: a lookup follows its Record column and the column it
// shows, and a calculated column works out from its inputs.
const follows = (field: Recorded) =>
  field.type === "lookup" ? "follows" : "works out from";

// A lookup on a private page follows a column of a shared table without holding it back, since only
// the page's maker may know of the page; its class follows the shown column's as it is read instead.
const onPage = (field: Recorded | undefined) =>
  field?.tableName === privateTable;

// Each calculated column or lookup, as it is live and as its draft makes it, that follows a column.
function usersOf(
  state: ColumnsState,
  id: string,
): { id: string; version: Recorded }[] {
  const ids = new Set([...state.fields.keys(), ...state.fieldDrafts.keys()]);
  const countsPageUsers = onPage(state.fields.get(id));
  return [...ids].flatMap((other) =>
    [state.fields.get(other), draftedField(state, other)]
      .filter(
        (version): version is Recorded =>
          uses(version, id) && (countsPageUsers || !onPage(version)),
      )
      .map((version) => ({ id: other, version })),
  );
}

const noneHidden: Hidden = { has: () => false };

// A refusal for a column that one the actor doesn't see follows, which names neither: on a private
// page, a lookup its maker no longer sees, removed with the column; on a shared table, a column of a
// class or table the actor doesn't see, which stays.
const hiddenFollows = (
  state: ColumnsState,
  id: string,
  name: unknown,
  stays: string,
) => {
  const called = String(name);
  return new ConflictError(
    columnTableName(state, id) === privateTable
      ? `A column on this page follows ${called}, so remove ${called} first.`
      : `A column you can't see follows ${called}, so ${called} ${stays}.`,
  );
};

// Whether an added column whose type the test holds is on the table, as its drafts make it.
const addedOfType = (
  state: ColumnsState,
  column: string,
  table: ColumnTable,
  holds: (type: FieldType) => boolean,
): boolean => {
  const type = fieldTypeSchema.safeParse(
    draftedField(state, column)?.type,
  ).data;
  return type !== undefined && holds(type) && isOnTable(state, column, table);
};

// Refuses a calculation whose inputs aren't columns of the kinds it takes on the calculated column's
// own table, as its drafts make the table: a Date column for a Calculated date's or duration's Start
// and End, and a Duration column for its Add; or a team size's or end date's.
export function refuseUnusableColumns(
  state: ColumnsState,
  field: Recorded,
  refusal: (message: string) => Error = (message) =>
    new BadRequestError(message),
): void {
  refuseUnusableLookup(state, field, refusal);
  const calculation = calculationOf(field);
  if (calculation === null) return;
  const table = field.tableName as ColumnTable;
  if ("effort" in calculation) {
    const own = columnTables.find((each) => each === field.tableName);
    refuseUnusableTeamInputs(state, table, own, calculation, refusal);
    return;
  }
  const needs = (
    source: DaySource | LengthSource,
    type: "date" | "duration",
    problem: string,
  ) => {
    if (!("column" in source)) return;
    // People's own dates are offered on People alone, and only as a day.
    if (isBuiltInDay(source.column)) {
      if (type !== "date" || table !== "people") throw refusal(problem);
      return;
    }
    if (!addedOfType(state, source.column, table, (held) => held === type)) {
      throw refusal(problem);
    }
  };
  needs(calculation.start, "date", "Start needs to be a Date column");
  if ("add" in calculation) {
    needs(calculation.add, "duration", "Add needs to be a Duration column");
  } else {
    needs(calculation.end, "date", "End needs to be a Date column");
  }
}

// Refuses a team size's or end date's inputs that aren't of the kinds it takes on its table: a
// Start and End on a day, month or cycle (a built-in one, an added day, or a lookup showing one of
// those), an Effort column or the plan's own Effort, and a Number or Calculated team size column.
function refuseUnusableTeamInputs(
  state: ColumnsState,
  table: ColumnTable,
  // The table whose built-in columns it may use; none on a private page.
  own: ColumnTable | undefined,
  calculation: TeamCalculation,
  refusal: (message: string) => Error,
): void {
  const spans = (column: string): boolean => {
    if (own !== undefined && spanColumnsOf(own).includes(column)) return true;
    if (addedOfType(state, column, table, holdsDays)) return true;
    const used = draftedField(state, column);
    if (used?.type !== "lookup" || !isOnTable(state, column, table)) {
      return false;
    }
    const { lookupShows } = typeOf(used).settings(used);
    return lookupShowsSpan(
      linkedTableSchema.safeParse(used.linkedTable).data,
      lookupShows,
      lookupShows === null
        ? undefined
        : fieldTypeSchema.safeParse(draftedField(state, lookupShows)?.type)
            .data,
    );
  };
  const needsSpan = (source: DaySource, side: "Start" | "End") => {
    if ("column" in source && !spans(source.column)) {
      throw refusal(`${side} needs to be a date, month or cycle column`);
    }
  };
  needsSpan(calculation.start, "Start");
  if ("end" in calculation) needsSpan(calculation.end, "End");
  const { column } = calculation.effort;
  const effortOk =
    column === "estimateHours"
      ? own !== undefined && hasPlannedEffort(own)
      : addedOfType(state, column, table, (held) => held === "effort");
  if (!effortOk) throw refusal("Effort needs to be an Effort column");
  if (
    "team" in calculation &&
    "column" in calculation.team &&
    !addedOfType(
      state,
      calculation.team.column,
      table,
      (held) => held === "number" || held === "calculated_team_size",
    )
  ) {
    throw refusal(
      "Team size needs to be a Number or Calculated team size column",
    );
  }
}

// Every column a column's settings reach through the columns it works out from, as their drafts
// make them, stopping at the column itself, `id`, so its own draft is never read.
function columnsReachedFrom(
  state: ColumnsState,
  id: string,
  field: Recorded,
): Set<string> {
  const followed = (column: string) => {
    const used =
      column === id || !isAddedColumnId(column)
        ? undefined
        : draftedField(state, column);
    return used === undefined ? [] : columnsFollowed(used);
  };
  return new Set(columnsReached(columnsFollowed(field), followed));
}

// Refuses a change making a calculated column work from itself through the columns it works out
// from, as their drafts make them. A new column can't, as no column works from it yet.
export function refuseWorkingFromItself(
  state: ColumnsState,
  id: string,
  field: Recorded,
  refusal: (message: string) => Error = (message) =>
    new BadRequestError(message),
): void {
  if (columnsReachedFrom(state, id, field).has(id)) {
    throw refusal(`${String(field.name)} would work from itself.`);
  }
}

// Refuses putting a column's settings back, by a discard or an undo, or by publishing either, where
// another column, as its draft makes it, would then follow it round to itself: naming that column,
// whose draft is the one to change.
export function refuseBringingBackLoop(
  state: ColumnsState,
  id: string,
  settings: Recorded,
  // How the closing column is let go: a draft discarded, or on a private page, which has none, the
  // column removed.
  letGo: "discard" | "remove" = "discard",
  // Columns the actor doesn't see, never named as closing the loop.
  hidden: Hidden = noneHidden,
): void {
  const reached = columnsReachedFrom(state, id, settings);
  if (!reached.has(id)) return;
  const name = String(settings.name);
  const closing = [...reached]
    .filter(
      (column) =>
        column !== id && isAddedColumnId(column) && !hidden.has(column),
    )
    .map((column) => draftedField(state, column))
    .find(
      (field) => field !== undefined && columnsFollowed(field).includes(id),
    );
  if (closing === undefined) {
    throw new ConflictError(`${name} would work from itself.`);
  }
  const by = String(closing.name);
  throw new ConflictError(
    `${by} works out from ${name}, so change or ${letGo} ${by} first.`,
  );
}

// Refuses removing a column, or discarding one drafted to be added, while a calculated column or a
// lookup, live or as its draft makes it, follows it; one hidden from the remover is not named. Of
// several, it names the left-most by the table's order, so the refusal reads the same on every seed;
// a table's added columns that order doesn't name stand in the order they are read, as they show.
export function refuseRemovingUsed(
  state: ColumnsState,
  id: string,
  name: unknown,
  {
    hiddenUsers = noneHidden,
    order = state.liveOrder,
  }: { hiddenUsers?: Hidden; order?: readonly string[] } = {},
): void {
  const placeOf = (user: { id: string }) => {
    const place = order.indexOf(user.id);
    return place === -1 ? order.length : place;
  };
  const [found] = usersOf(state, id).toSorted(
    (one, other) => placeOf(one) - placeOf(other),
  );
  if (found !== undefined) {
    if (hiddenUsers.has(found.id)) {
      throw hiddenFollows(state, id, name, "can't be removed");
    }
    const user = found.version;
    const called = String(user.name);
    throw new ConflictError(
      `${called} ${follows(user)} ${String(name)}, so change or remove ${called} first.`,
    );
  }
}

// Refuses approving a calculated column or lookup while an added column it follows isn't live, nor
// approved with it.
export function refuseUnapprovedInputs(
  state: ColumnsState,
  field: Recorded,
  approvedWith: readonly string[],
): void {
  for (const id of columnsFollowed(field)) {
    // Built-in columns are always there.
    if (!isAddedColumnId(id)) continue;
    if (!state.fields.has(id) && !approvedWith.includes(id)) {
      // The column exists as a draft, as refuseUnusableColumns has checked.
      const name = String(draftedField(state, id)?.name);
      throw new ConflictError(
        `${String(field.name)} ${follows(field)} ${name}, which isn't approved yet, so approve ${name} first or with it.`,
      );
    }
  }
}

const looser = (one: Tier, other: Tier) => mostSensitive([one, other]) !== one;

// The refusals of a class gap: a calculated column looser than an input, or an input moved past a
// calculated column that works out from it.
const needsStricter = (input: string, tier: Tier, field: unknown) =>
  new BadRequestError(
    // The class is always one of the fixed classes.
    // eslint-disable-next-line security/detect-object-injection
    `${input} is ${classNames[tier]}, so ${String(field)} needs that class or a stricter one`,
  );

function refuseLooserUser(
  state: ColumnsState,
  id: string,
  input: string,
  to: Tier,
  hiddenUsers: Hidden = noneHidden,
) {
  const found = usersOf(state, id).find(({ version }) =>
    looser(columnTier(state, version), to),
  );
  if (found !== undefined) {
    if (hiddenUsers.has(found.id)) {
      throw hiddenFollows(state, id, input, "can't take that class");
    }
    const user = found.version;
    throw new ConflictError(
      `${String(user.name)} ${follows(user)} ${input}, so give ${String(user.name)} that class first.`,
    );
  }
}

// The class of a built-in list's values, as drafted or live, whichever is more sensitive, or, as for
// any list the state doesn't hold, the most sensitive. Read from the lists the columns state holds,
// as an added column's list is, rather than live as builtInTier reads it, so a drafted move counts.
const builtInListTier = (lists: ListsState, key: string): Tier =>
  listTier(
    lists,
    String(
      new Map([...lists.builtIn].map(([id, builtIn]) => [builtIn, id])).get(
        key,
      ),
    ),
  );

const builtInTiersOf = (
  state: ColumnsState,
  dataClasses: DataClasses,
): BuiltInTiers => ({
  positionTier: builtInListTier(state.lists, "positions"),
  stateTier: builtInListTier(state.lists, "hiring-states"),
  dataClasses,
});

// The classes of the column a lookup shows, live and as its drafts make it.
export function shownTiers(
  state: ColumnsState,
  field: Recorded,
  shows: string,
  dataClasses: DataClasses,
): Tier[] {
  const linked = linkedTableSchema.parse(field.linkedTable);
  const builtIn = builtInTiersOf(state, dataClasses);
  if (!isAddedColumnId(shows))
    return [builtInShownTier(linked, shows, builtIn)];
  return [state.fields.get(shows), draftedField(state, shows)]
    .filter((version): version is Recorded => version !== undefined)
    .map((version) => columnTier(state, version));
}

// A column a calculation or lookup follows, by name and class: People's own date as the Data classes
// page names it, a built-in column a lookup shows as its table heads it, or an added column as its
// drafts make it; none for a column gone.
function inputOf(
  state: ColumnsState,
  field: Recorded,
  used: string,
  dataClasses: DataClasses,
) {
  if (field.type === "lookup" && !isAddedColumnId(used)) {
    const linked = linkedTableSchema.parse(field.linkedTable);
    return {
      // eslint-disable-next-line security/detect-object-injection -- one of the fixed linked tables
      name: String(lookupShowable[linked].get(used)),
      tier: builtInShownTier(linked, used, builtInTiersOf(state, dataClasses)),
    };
  }
  if (isBuiltInDay(used)) {
    const { detail, tier } = builtInDayOf(used, dataClasses);
    return { name: detail, tier };
  }
  const version = draftedField(state, used);
  return (
    version && { name: String(version.name), tier: columnTier(state, version) }
  );
}

// Refuses a column's class where a calculated column or lookup would show values of a stricter
// class than its own: one of the columns it follows, built-in ones among them, or the column
// itself, followed by a calculated column or lookup.
export function refuseClassGap(
  state: ColumnsState,
  id: string,
  field: Recorded,
  dataClasses: DataClasses,
  hiddenUsers: Hidden = noneHidden,
): void {
  for (const used of columnsFollowed(field)) {
    refuseLooserThan(state, field, used, dataClasses, hiddenUsers);
  }
  refuseLooserUser(
    state,
    id,
    String(field.name),
    columnTier(state, field),
    hiddenUsers,
  );
}

// Refuses a calculated column or lookup of a looser class than one column it follows.
export function refuseLooserThan(
  state: ColumnsState,
  field: Recorded,
  used: string,
  dataClasses: DataClasses,
  hidden: Hidden = noneHidden,
): void {
  const input = inputOf(state, field, used, dataClasses);
  if (input === undefined || !looser(columnTier(state, field), input.tier)) {
    return;
  }
  if (hidden.has(used)) {
    throw new BadRequestError(
      `${String(field.name)} ${follows(field)} a column you can't see, so it needs a stricter class`,
    );
  }
  throw needsStricter(input.name, input.tier, field.name);
}

// Refuses moving a built-in detail or list of People to a class stricter than a calculated column
// or lookup that follows one of People's columns holding it, which would then show its values to
// readers who can't see them. Drafting and approving columns take the drafts' lock, so neither
// passes beside the move.
async function refuseBuiltInClass(
  transaction: Transaction,
  columnsOf: (state: ColumnsState) => readonly string[],
  name: string,
  to: Tier,
  viewer: string,
): Promise<void> {
  await lockDrafts(transaction);
  // The mover's own unpublished drafts among them; another editor's are checked once approved.
  const state = await readColumnsState(transaction, viewer);
  for (const column of columnsOf(state)) {
    refuseLooserUser(state, column, name, to);
  }
}

// The move of one of People's classified details, whose columns are its own date, or the column
// holding it.
export const refuseBuiltInDetailClass = (
  transaction: Transaction,
  key: ClassifiedField,
  to: Tier,
  viewer: string,
): Promise<void> =>
  refuseBuiltInClass(
    transaction,
    () => [
      ...new Set([
        ...(isBuiltInDay(key) ? [key] : []),
        ...[...classifiedColumns]
          .filter(([, detail]) => detail === key)
          .map(([column]) => column),
      ]),
    ],
    // The key is always one of the fixed details.
    // eslint-disable-next-line security/detect-object-injection
    classifiedFieldNames[key],
    to,
    viewer,
  );

// People's built-in columns whose values come from a built-in list, by the list's key.
const listColumns: ReadonlyMap<string, string> = new Map([
  ["positions", "positionId"],
  ["hiring-states", "stateId"],
]);

// The move of a list: a built-in one People's columns draw on, or one added columns draw on.
export function refuseListClass(
  transaction: Transaction,
  list: { id: string; name: string; builtIn: string | null },
  to: Tier,
  viewer: string,
): Promise<void> {
  const builtIn =
    list.builtIn === null ? undefined : listColumns.get(list.builtIn);
  return refuseBuiltInClass(
    transaction,
    (state) => [
      ...(builtIn === undefined ? [] : [builtIn]),
      ...[
        ...new Set([...state.fields.keys(), ...state.fieldDrafts.keys()]),
      ].filter((id) =>
        [state.fields.get(id), draftedField(state, id)].some(
          (version) => version?.listId === list.id,
        ),
      ),
    ],
    list.name,
    to,
    viewer,
  );
}
