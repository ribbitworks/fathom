// SPDX-License-Identifier: Apache-2.0

// A person's details: their fields and the tiers that cover them, their values, and the checks on
// the values asked for and the changes recorded. Part of the data access layer.

import { type Database, fieldOfValue, people, type Reader } from "@fathom/db";
import {
  askedColumnIds,
  type ClassAccess,
  type ColumnValue,
  type ColumnValueMap,
  type ColumnValues,
  columnValueMaps,
  type Days,
  type Duration,
  type Durations,
  eachColumnValueMap,
  type Efforts,
  isLink,
  type FieldType,
  type FileRef,
  linkedTableSchema,
  type Flags,
  type Link,
  type Links,
  type Notes,
  type Numbers,
  type Linked,
  type SomeRequestedColumnValues,
  type Texts,
  textProblem,
  type Tier,
} from "@fathom/shared";
import { inArray } from "drizzle-orm";
import { type Actor, seesSensitivity } from "../access.ts";
import { BadRequestError } from "../errors.ts";
import { type Change, changesBetween, type Transaction } from "./changes.ts";
import {
  type Draft,
  drafted,
  fitsColumns,
  type Recorded,
  same,
  tidy,
} from "./draft-records.ts";
import { choicesWithAdded } from "./added-columns.ts";
import { checkBuiltInChoice } from "./built-in-lists.ts";
import {
  isDate,
  isDuration,
  isEffort,
  isFiles,
  isFlag,
  isLinkedRecords,
  isNote,
  isNumber,
  isText,
  seesColumn,
  seesLinksTo,
  typeOf,
} from "./column-types.ts";
import { recordEvents } from "./history.ts";
import { filesAsked } from "./files-asked.ts";
import { type LinksBefore, linksAsked } from "./linked-records.ts";
import type { HiddenReader } from "./listed-people.ts";
import { keptNote } from "./records.ts";
import { reportingFields } from "./reporting.ts";
import { plansLine } from "./planned-lines.ts";
import {
  type ColumnInfo,
  type TableColumns,
  type FieldValue,
  inListOrder,
  readColumns,
  readValues,
  recordedValues,
  valueField,
  valueFieldsIn,
} from "./values.ts";

// A person's row, with their position and manager mark on the day read.
export type PersonRow = typeof people.$inferSelect & {
  positionId: string;
  isManager: boolean;
};

export const noPerson = "There is no such person";
const noColumn = "There is no such column";
export const detailFields = [
  "preferredName",
  "employeeId",
  "positionId",
  "startDate",
  "endDate",
  "isManager",
  "stateId",
] as const;
export const personFields = [...detailFields, ...reportingFields];

// The fields of a person kept in classes of their own: their dates, and changes to their manager.
export const personalDetailFields = [
  "startDate",
  "endDate",
  "managerId",
  "managerFrom",
] as const;

// The tier of each field of a person: dates are in their own classes, and changes to their manager
// in past managers', since they name them, or future reorganizations' where a version given has a
// line from a later day; the position, state, and each column's values are as sensitive as their
// list, and the rest is General. Every value field recorded is for one of the columns given.
export function personTier(
  columns: TableColumns,
  versions: readonly (Recorded | undefined)[],
) {
  const { startDate, endDate, managerHistory, futureReorganizations } =
    columns.dataClasses;
  const planned = versions.some(
    (version) => version !== undefined && plansLine(version, columns.today),
  );
  const lineTier = planned ? futureReorganizations : managerHistory;
  const tiers = new Map<string, Tier>([
    ["positionId", columns.positionTier],
    ["stateId", columns.stateTier],
    ["startDate", startDate],
    ["endDate", endDate],
    ["managerId", lineTier],
    ["managerFrom", lineTier],
    ["comingManagerId", futureReorganizations],
    ["comingFrom", futureReorganizations],
    ...columns.map((column): [string, Tier] => [
      valueField(column.id),
      column.tier,
    ]),
  ]);
  return (field: string): Tier => tiers.get(field) ?? "general";
}

// The required columns among those given that an editor must fill in: those they see, by the
// shared rule, or any of a private page, whose maker's own sight is checked as the page is saved. A
// column the editor can't see holds nothing they can give, so it is never named to them.
export const requiredOf = (
  editor: Pick<ClassAccess, "permissions">,
  columns: readonly ColumnInfo[],
): ColumnInfo[] =>
  columns.filter(
    (column) =>
      column.required &&
      (column.pageId !== null || seesColumn(editor.permissions, column)),
  );

// The value fields of the columns given that the actor doesn't see, by the shared rule.
export const unseenColumnFields = (
  actor: Actor,
  columns: readonly ColumnInfo[],
): Set<string> =>
  new Set(
    columns
      .filter((column) => !seesColumn(actor.permissions, column))
      .map(({ id }) => valueField(id)),
  );

// The tiers of a person's draft's fields, its line's by the day of the line it holds or replaces.
export const draftTiers = (
  columns: TableColumns,
  live: Recorded | undefined,
  draft: Draft | undefined,
) => personTier(columns, [live, drafted(live, draft)]);

// Whether an actor sees a field of a person's draft: a detail, or a value in one of the columns
// given that they see, of a class the actor sees, the versions given deciding a line's class.
// Deciding a draft needs every field it holds seen.
export function seesPersonField(
  actor: Actor,
  columns: TableColumns,
  versions: readonly (Recorded | undefined)[],
) {
  const tierOf = personTier(columns, versions);
  const unseen = unseenColumnFields(actor, columns);
  const shown = new Set(
    columns
      .map(({ id }) => valueField(id))
      .filter((field) => !unseen.has(field)),
  );
  return (field: string): boolean =>
    (fieldOfValue(field) === null || shown.has(field)) &&
    seesSensitivity(actor, tierOf(field));
}

export function recorded(
  row: PersonRow,
  values: ReadonlyMap<string, FieldValue>,
): Recorded {
  return {
    preferredName: row.preferredName,
    employeeId: row.employeeId,
    positionId: row.positionId,
    startDate: row.startDate,
    endDate: row.endDate,
    // Recorded only when marked, so adding or removing someone who is not records nothing for it.
    ...(row.isManager ? { isManager: true } : {}),
    // Recorded only when chosen; with none, a person has the first state of their meaning.
    ...(row.stateId === null ? {} : { stateId: row.stateId }),
    ...recordedValues(values),
  };
}

// The meaning of a person's state: Left once their end date has passed, and Hired until then.
export const meaningOn = (person: Recorded, today: string): "hired" | "left" =>
  typeof person.endDate === "string" && person.endDate < today
    ? "left"
    : "hired";

// Refuses a person's state that is not a hiring state with the meaning their end date gives them.
// A state they already have stays valid when retired.
export async function checkState(
  reader: Reader,
  person: Recorded,
  stateId: string,
  today: string,
  had: unknown,
): Promise<void> {
  const meaning = await checkBuiltInChoice(
    reader,
    "hiring-states",
    stateId,
    had,
  );
  if (meaning === "proposed" || meaning === "open") {
    throw new BadRequestError("That state is for planned hires");
  }
  if (meaning !== meaningOn(person, today)) {
    throw new BadRequestError(
      meaning === "left"
        ? "A Left state is for someone whose end date has passed"
        : "This person has left, so choose a state meaning Left",
    );
  }
}

// A person as recorded, with Has reports left out unless checked, or unchecked from a live check,
// since only a check is recorded: so unchecking what the live person does not have changes nothing.
export function withMark(
  person: Recorded,
  live: Recorded | undefined,
): Recorded {
  if (person.isManager === true || live?.isManager === true) return person;
  return Object.fromEntries(
    Object.entries(person).filter(([field]) => field !== "isManager"),
  );
}

// A record's choices, by column, as recorded.
export function valuesOf(person: Recorded): Map<string, string[]> {
  return new Map(
    Object.entries(person).flatMap(([field, value]) => {
      const fieldId = fieldOfValue(field);
      return fieldId === null || !Array.isArray(value)
        ? []
        : [[fieldId, value.map(String)]];
    }),
  );
}

type Shows = (columnId: string) => boolean;

const showsAll: Shows = () => true;

// What a column of one value holds for a person or planned hire, by column, as recorded, in only
// the columns shown. Each type's value is told apart by its shape, which no other type's shares.
const valuesHolding = <Held, Read>(
  person: Recorded,
  holds: (value: unknown) => value is Held,
  shows: Shows,
  copied: (held: Held) => Read,
): Record<string, Read> =>
  Object.fromEntries(
    Object.entries(person).flatMap(([field, value]) => {
      const fieldId = fieldOfValue(field);
      return fieldId === null || !shows(fieldId) || !holds(value)
        ? []
        : [[fieldId, copied(value)]];
    }),
  );

// A person's or planned hire's links, by column, as recorded.
const linksOf = (person: Recorded, shows: Shows): Links =>
  valuesHolding(person, isLink, shows, ({ address, text }) => ({
    address,
    text,
  }));

const notesOf = (person: Recorded, shows: Shows): Notes =>
  valuesHolding(person, isNote, shows, String);

const numbersOf = (person: Recorded, shows: Shows): Numbers =>
  valuesHolding(person, isNumber, shows, Number);

const flagsOf = (person: Recorded, shows: Shows): Flags =>
  valuesHolding(person, isFlag, shows, (): true => true);

const textsOf = (person: Recorded, shows: Shows): Texts =>
  valuesHolding(person, isText, shows, ({ text }) => text);

const daysOf = (person: Recorded, shows: Shows): Days =>
  valuesHolding(person, isDate, shows, ({ date }) => date);

const linkedOf = (person: Recorded, shows: Shows): Linked =>
  valuesHolding(person, isLinkedRecords, shows, (held) =>
    Object.values(held).flat(),
  );
const filesHeldOf = (
  person: Recorded,
  shows: Shows,
): Record<string, FileRef[]> =>
  valuesHolding(person, isFiles, shows, (held) => held.files);
const durationsOf = (person: Recorded, shows: Shows): Durations =>
  valuesHolding(person, isDuration, shows, ({ amount, unit }) => ({
    amount,
    unit,
  }));
const effortsOf = (person: Recorded, shows: Shows): Efforts =>
  valuesHolding(person, isEffort, shows, ({ hours }) => hours);

const columnValueReaders: {
  [Kind in ColumnValueMap]: (
    person: Recorded,
    shows: Shows,
  ) => ColumnValues[Kind];
} = {
  links: linksOf,
  notes: notesOf,
  numbers: numbersOf,
  flags: flagsOf,
  texts: textsOf,
  days: daysOf,
  linked: linkedOf,
  files: filesHeldOf,
  durations: durationsOf,
  efforts: effortsOf,
};

// A record's values in every column, as recorded.
export const valueFieldsOf = (record: Recorded): Recorded =>
  Object.fromEntries(
    Object.entries(record).filter(([field]) => fieldOfValue(field) !== null),
  );

// A person's or planned hire's values in each map, by column, as recorded, in only the columns
// shown.
export const columnValuesOf = (
  record: Recorded,
  shows = showsAll,
): ColumnValues =>
  eachColumnValueMap<ColumnValues>((map) =>
    // The map is one of the readers' own.
    // eslint-disable-next-line security/detect-object-injection
    columnValueReaders[map](record, shows),
  );

// The values a change to a record asks for, as a request would name them: the choices and linked
// records of each column it changes, those whose checks read the data. The rest it keeps.
export function askedOfDraft(
  columns: readonly ColumnInfo[],
  after: Recorded,
  before: Recorded | undefined,
): {
  values: Record<string, string[]>;
  linked: Record<string, string[]>;
} {
  const changed = (type: string) =>
    columns.filter(
      (column) =>
        column.type === type &&
        !same(after[valueField(column.id)], before?.[valueField(column.id)]),
    );
  const values = valuesOf(after);
  const linked = new Map(Object.entries(columnValuesOf(after).linked));
  return {
    values: Object.fromEntries(
      changed("choice").map(({ id }) => [id, values.get(id) ?? []]),
    ),
    linked: Object.fromEntries(
      changed("record").map(({ id }) => [id, linked.get(id) ?? []]),
    ),
  };
}

// Refuses a person's or planned hire's values as a change already made has them, against those they
// had, as a request's are refused: a choice not offered, or a link to a record gone or a table the
// editor doesn't see.
export async function checkDraftValues(
  transaction: Transaction,
  editor: Actor,
  columns: readonly ColumnInfo[],
  after: Recorded,
  before: Recorded | undefined,
  hidden: HiddenReader,
): Promise<void> {
  const asked = askedOfDraft(columns, after, before);
  checkedValues(
    columns,
    await choicesAskedFor(transaction, editor.user.id, [asked]),
    asked.values,
    before === undefined ? undefined : valuesOf(before),
  );
  await checkedColumnValues(
    transaction,
    editor,
    columns,
    { linked: asked.linked },
    // Links as the change made them, the hidden ones kept included, are its own.
    { hidden, current: after },
  );
}

// A person's or planned hire's values, by column, in only the columns the reader is shown.
export const shownValuesOf = (record: Recorded, shows: Shows) => ({
  values: Object.fromEntries(
    [...valuesOf(record)].filter(([columnId]) => shows(columnId)),
  ),
  ...columnValuesOf(record, shows),
});

// The changes between two versions of a person, with each field's tier.
export function personChanges(
  columns: TableColumns,
  id: string,
  action: Change["action"],
  before: Recorded | undefined,
  after: Recorded | undefined,
): Change[] {
  const fieldNames = [
    ...personFields,
    ...new Set(valueFieldsIn(before, after)),
  ];
  return changesBetween(
    "person",
    id,
    action,
    before,
    after,
    fieldNames,
    personTier(columns, [before, after]),
  );
}

// Records, in the access history, each person whose Personal or Confidential details changed,
// live or in a draft.
export async function recordSensitiveChanges(
  transaction: Pick<Database, "insert">,
  actorId: string | null,
  made: readonly Change[],
): Promise<void> {
  const changed = new Set(
    made
      .filter(
        (change) => change.recordType === "person" && change.tier !== "general",
      )
      .map((change) => change.recordId),
  );
  await recordEvents(
    transaction,
    [...changed].map((subjectId) => ({
      actorId,
      action: "personal-changed" as const,
      subjectId,
    })),
  );
}

export type ChoiceRow = Awaited<ReturnType<typeof inListOrder>>[number];

// Every choice asked for in the requests, live or drafted to be added as the editor sees it, in
// list order, read at once. The drafts lock keeps them from being deleted, or their drafts
// discarded, until the drafts holding them are saved.
export async function choicesAskedFor(
  transaction: Transaction,
  editor: string,
  requests: readonly (Parameters<typeof askedColumnIds>[0] & {
    values?: Readonly<Record<string, readonly string[]>> | undefined;
  })[],
): Promise<ChoiceRow[]> {
  return choicesWithAdded(
    transaction,
    editor,
    requests.flatMap((request) => Object.values(request.values ?? {}).flat()),
  );
}

// Checks the choices asked for each column, and returns them in list order. Choices a person
// already has stay valid when retired; new ones must be offered.
export function checkedValues(
  columns: readonly ColumnInfo[],
  known: readonly ChoiceRow[],
  requested: Readonly<Record<string, readonly string[]>>,
  current: ReadonlyMap<string, readonly string[]> | undefined,
): Map<string, string[]> {
  const checked = new Map<string, string[]>();
  for (const [fieldId, choiceIds] of Object.entries(requested)) {
    const column = columns.find(({ id }) => id === fieldId);
    if (column?.type !== "choice") {
      throw new BadRequestError("There is no such column");
    }
    const choices = known.filter(({ id }) => choiceIds.includes(id));
    if (
      choices.length !== choiceIds.length ||
      choices.some(({ listId }) => listId !== column.listId)
    ) {
      throw new BadRequestError(`Choose ${column.name} from the column's list`);
    }
    const had = current?.get(fieldId) ?? [];
    if (
      choices.some(
        ({ id, retired }) =>
          !had.includes(id) && (retired || column.listRetired),
      )
    ) {
      throw new BadRequestError(`Choose a ${column.name} that is offered`);
    }
    if (!column.multiple && choices.length > 1) {
      throw new BadRequestError(`${column.name} takes one choice`);
    }
    checked.set(
      fieldId,
      choices.map(({ id }) => id),
    );
  }
  return checked;
}

// What is asked for columns of one type, as recorded, refusing any column not of that type.
function checkedOfType<Asked>(
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, Asked>> | undefined,
  type: FieldType,
  recorded: (asked: Asked, column: ColumnInfo) => unknown,
): Recorded {
  return Object.fromEntries(
    Object.entries(requested ?? {}).map(
      ([fieldId, asked]): [string, unknown] => {
        const column = columns.find(({ id }) => id === fieldId);
        if (column?.type !== type) {
          throw new BadRequestError(noColumn);
        }
        return [valueField(fieldId), recorded(asked, column)];
      },
    ),
  );
}

// The links asked for each column, as recorded: a link, or no choices for a link removed. The
// shared schema has already checked and normalized each link.
const checkedLinks = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, Link | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "link", (link) =>
    link === null ? [] : { ...link },
  );

// The notes asked for each column, as recorded: a note kept exactly as sent, or no choices for a
// note removed, as an empty note also is. A note holding anything notes do not allow is refused
// rather than cleaned, so what is kept is what the editor showed.
const checkedNotes = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, string | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "note", (note) => keptNote(note) ?? []);

// The numbers asked for each column, as recorded, or no choices for a number removed. The shared
// schema has already checked each number.
const checkedNumbers = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, number | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "number", (number) => number ?? []);

// A record's values in the columns given: those a request names replace those it has, each checked
// against its column, given the choices asked for, and every required column must then hold one.
// A choice is offered unless the record before the change had it, as given apart from the version
// its other values are kept from.
export async function askedColumnValues(
  reader: Reader,
  editor: Pick<Actor, "permissions"> & { user: Pick<Actor["user"], "id"> },
  columns: readonly ColumnInfo[],
  known: readonly ChoiceRow[],
  request: SomeRequestedColumnValues & {
    values?: Readonly<Record<string, readonly string[]>> | undefined;
  },
  current: Recorded | undefined,
  before: Recorded | undefined,
  links: LinksBefore,
): Promise<Recorded> {
  const had = before === undefined ? undefined : valuesOf(before);
  const chosen = checkedValues(columns, known, request.values ?? {}, had);
  const kept = Object.fromEntries(
    Object.entries(current ?? {}).filter(
      ([field]) => fieldOfValue(field) !== null,
    ),
  );
  const values: Recorded = {
    ...kept,
    ...Object.fromEntries(
      [...chosen].map(([fieldId, ids]) => [valueField(fieldId), ids]),
    ),
    ...(await checkedColumnValues(reader, editor, columns, request, {
      ...links,
      current,
    })),
  };
  refuseUnfilled(editor, columns, values);
  return tidy(values);
}

// Refuses a record with no value in a column that must be filled in, of those the editor sees.
function refuseUnfilled(
  editor: Pick<ClassAccess, "permissions">,
  columns: readonly ColumnInfo[],
  record: Recorded,
): void {
  for (const column of requiredOf(editor, columns)) {
    if (typeOf(column).count(record[valueField(column.id)]) === 0) {
      throw new BadRequestError(`${column.name} must be filled in`);
    }
  }
}

// The boxes asked for each column, as recorded: a ticked box, or no choices for one unticked.
const checkedFlags = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, true | null>> | undefined,
): Recorded => checkedOfType(columns, requested, "flag", (box) => box ?? []);

// The texts asked for each column, as recorded, or none, for a text removed. Each must fit its
// column: on one line, and within its limit.
const checkedTexts = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, string | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "text", (text, column) => {
    if (text === null) return [];
    const problem = textProblem(text);
    if (problem !== undefined) {
      throw new BadRequestError(`${column.name}: ${problem}`);
    }
    return { text };
  });

// The days asked for each column, as recorded, or none, for a day removed. The shared schema has
// already checked that each day exists.
const checkedDays = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, string | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "date", (date) =>
    date === null ? [] : { date },
  );

// The records asked for each column, as recorded under the column's table, or none, for links
// removed. A column taking one record refuses several; checkedColumnValues checks first that each
// record exists.
const checkedLinked = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, readonly string[] | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "record", (ids, column) => {
    if (ids === null || ids.length === 0) return [];
    if (!column.multiple && ids.length > 1) {
      throw new BadRequestError(`${column.name} takes one record`);
    }
    // Kept in the order they are read back in, so saving them again changes nothing.
    return { [linkedTableSchema.parse(column.linkedTable)]: [...ids].sort() };
  });
// The files asked for each column, as recorded with their details, or none, for files removed;
// checkedColumnValues checks first that each may be named.
const checkedFiles = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, FileRef[] | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "files", (named) =>
    named === null ? [] : { files: named },
  );
// The lengths asked for each column, as recorded, or none, for a length removed. The shared schema
// has already checked each is a whole amount in a unit.
const checkedDurations = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, Duration | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "duration", (length) =>
    length === null ? [] : { amount: length.amount, unit: length.unit },
  );
// The efforts asked for each column, as recorded in hours, or none, for an effort removed. The
// shared schema has already checked and rounded each.
const checkedEfforts = (
  columns: readonly ColumnInfo[],
  requested: Readonly<Record<string, number | null>> | undefined,
): Recorded =>
  checkedOfType(columns, requested, "effort", (hours) =>
    hours === null ? [] : { hours },
  );

// The values asked for in each map, once a request's files are read, as each map shows them.
type CheckedColumnValues = {
  readonly [Kind in ColumnValueMap]?:
    Readonly<Record<string, ColumnValue<Kind> | null>> | undefined;
};

const columnValueCheckers: {
  [Kind in ColumnValueMap]: (
    columns: readonly ColumnInfo[],
    requested: CheckedColumnValues[Kind],
  ) => Recorded;
} = {
  links: checkedLinks,
  notes: checkedNotes,
  numbers: checkedNumbers,
  flags: checkedFlags,
  texts: checkedTexts,
  days: checkedDays,
  linked: checkedLinked,
  files: checkedFiles,
  durations: checkedDurations,
  efforts: checkedEfforts,
};

// The values asked for in each map, as recorded, checked in turn, given what their links replace. A
// column linking to a table the editor doesn't see is not there for them.
export async function checkedColumnValues(
  reader: Reader,
  editor: Pick<Actor, "permissions"> & { user: Pick<Actor["user"], "id"> },
  columns: readonly ColumnInfo[],
  asked: SomeRequestedColumnValues,
  links: LinksBefore,
): Promise<Recorded> {
  if (
    Object.keys(asked.linked ?? {}).some(
      (id) =>
        !seesLinksTo(
          editor.permissions,
          columns.find((column) => column.id === id)?.linkedTable,
        ),
    )
  ) {
    throw new BadRequestError(noColumn);
  }
  const requested: CheckedColumnValues = {
    ...asked,
    linked: await linksAsked(reader, columns, asked.linked ?? {}, links),
    files: await filesAsked(
      reader,
      editor.user.id,
      columns,
      asked.files ?? {},
      links,
    ),
  };
  // Only a type parameter lets the compiler match each map's checker to the values asked for in it.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  const checkedIn = <Kind extends ColumnValueMap>(map: Kind) =>
    // The map is one of the checkers' own.
    // eslint-disable-next-line security/detect-object-injection
    columnValueCheckers[map](columns, requested[map]);
  return Object.fromEntries(
    columnValueMaps.flatMap((map) => Object.entries(checkedIn(map))),
  );
}

// Whether the live people given, as they are now, fit their columns, as fitsColumns sets out. Used
// after an undo or an approval puts people's values in place, since the columns may have changed
// since.
export async function peopleFitColumns(
  transaction: Transaction,
  personIds: readonly string[],
): Promise<boolean> {
  const present = await transaction
    .select({ id: people.id })
    .from(people)
    .where(inArray(people.id, [...personIds]));
  if (present.length === 0) return true;
  const columns = await readColumns(transaction);
  const values = await readValues(
    transaction,
    present.map(({ id }) => id),
    columns.map(({ id }) => id),
    "person",
  );
  const choices = await inListOrder(
    transaction,
    [...values.values()].flatMap((byColumn) =>
      [...byColumn.values()].flatMap((value) =>
        Array.isArray(value) ? value : [],
      ),
    ),
  );
  const listOf = new Map(choices.map(({ id, listId }) => [id, listId]));
  return present.every(({ id }) =>
    fitsColumns(
      columns,
      listOf,
      Object.fromEntries(
        [...(values.get(id) ?? [])].map(([fieldId, value]) => [
          valueField(fieldId),
          value,
        ]),
      ),
    ),
  );
}

// Refuses a person missing a required column's value, or with dates out of order.
export function checkComplete(
  editor: Pick<ClassAccess, "permissions">,
  columns: readonly ColumnInfo[],
  person: Recorded,
): void {
  for (const column of requiredOf(editor, columns)) {
    if (person[valueField(column.id)] === undefined) {
      throw new BadRequestError(`${column.name} must be filled in`);
    }
  }
  const { startDate, endDate } = person;
  if (
    typeof startDate === "string" &&
    typeof endDate === "string" &&
    endDate < startDate
  ) {
    throw new BadRequestError("The end date cannot be before the start date");
  }
}
