// SPDX-License-Identifier: Apache-2.0

// Naming what the change history refers to: each record by the names the reader may see, and each
// value as it shows. Part of the data access layer.

import {
  changes,
  changeSets,
  type Database,
  fieldOfValue,
  inChunks,
  listItems,
  lists,
  plannedHires,
} from "@fathom/db";
import {
  builtInFieldNames,
  calculationInWords,
  calculationSchema,
  capitalized,
  columnsUsed,
  isAddedColumnId,
  linkedTableSchema,
  lookupShowable,
  type ChangedField,
  type ChangeValue,
  durationText,
  filesChanged,
  hireCalled,
  isLink,
  isNoteField,
  linkInWords,
  namingFields,
  notePlainText,
  type ClassAccess,
  temporaryId,
} from "@fathom/shared";
import { and, eq, inArray, notInArray, or, sql } from "drizzle-orm";
import { type Actor, seesSensitivity } from "../access.ts";
import { builtInTier } from "./values.ts";
import { seenSets } from "./gone-sets.ts";
import { type RecordKind, readsKind } from "./record-state.ts";
import { recordKinds } from "./records.ts";
import type { StoredChange } from "./changes.ts";
import {
  filesOf,
  isDate,
  isDuration,
  isEffort,
  isFlag,
  isText,
  linkedRecordsOf,
} from "./column-types.ts";
import { latestFirst, madeInOrder } from "./history-order.ts";

// A database or transaction, read for naming what the history refers to.
export type HistoryReader = Pick<Database, "select" | "selectDistinctOn">;

// The kinds of record that belong to a list or another record, which the history names them by, as
// a choice is by its list.
const listBelonging = new Map<string, string>([
  ["list-item", "listId"],
  ...recordKinds.flatMap((kind): [string, string][] =>
    kind.belongsTo === undefined ? [] : [[kind.type, kind.belongsTo]],
  ),
]);

const listFields = new Set(listBelonging.values());

// A private page's columns, which belong to a list as other columns do, are named by their page.
const pageField = "pageId";

export const belonging = new Map<string, string>([
  ...listBelonging,
  ["private-column", pageField],
  ["private-row", pageField],
]);

// The records whose drafts a reader doesn't see, so that names labelling what they are shown come
// only from approved changes: people's details, feature teams', and the hiring plan.
const draftsUnseenBy = (actor: Actor): string[] => {
  const seesPeople = actor.permissions.includes("people:view");
  const seesTeams = actor.permissions.includes("feature-teams:view");
  return [
    ...(seesPeople ? [] : ["person"]),
    ...(seesPeople && seesTeams ? [] : ["feature-team"]),
    ...(seesSensitivity(actor, "hiring-plan") ? [] : ["planned-hire"]),
  ];
};

// Fields whose value is one record's identifier: a choice's list, a list's order, a manager, or a
// choice in a built-in list, such as a position or a hiring state.
// The changes an actor may be told of: those in change sets they see, a draft only of a kind whose
// drafts they see.
export const seenBy = (actor: Actor) =>
  and(
    seenSets(actor),
    or(
      eq(changes.draft, false),
      notInArray(changes.recordType, draftsUnseenBy(actor)),
    ),
  );

const referencesOne = (field: string) =>
  ["listId", "order", "managerId", "positionId", "stateId", "leadId"].includes(
    field,
  );

// The plan's kinds of record, by type.
const planKindOf = new Map<string, RecordKind>(
  recordKinds.map((kind) => [kind.type, kind]),
);

// The lines a change reads as in the history where its kind splits it, such as an allocation's
// changed months.
export const changeInLines = (row: StoredChange) =>
  planKindOf
    .get(row.recordType)
    ?.changeInLines?.(row.field, row.oldValue, row.newValue);

// A field of a record named by the records its addition named, which names one of them.
const namesPart = (row: { recordType: string; field: string }) =>
  planKindOf.get(row.recordType)?.historyName?.fields.includes(row.field) ===
  true;

// The fields of each kind of the plan's records that hold one record's identifier or a list of
// them: its links, and the people, choices, and feature teams it names.
const planReferences = new Map(
  recordKinds.map((kind) => [
    kind.type as string,
    new Set([...Object.keys(kind.links), ...Object.keys(kind.refers ?? {})]),
  ]),
);

const referencesPlan = (row: StoredChange) =>
  planReferences.get(row.recordType)?.has(row.field) === true;

// The text in a value as stored that holds a list, or none.
export const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];

// The identifiers a column's value names: its choices, or the records it links to.
const namedInColumn = (value: unknown): string[] =>
  linkedRecordsOf(value)?.ids ?? strings(value);

// A calculated column's calculation as recorded, or none for another field's value.
const calculationIn = (row: StoredChange, value: unknown) =>
  row.recordType === "field" && row.field === "calculation"
    ? calculationSchema.safeParse(value).data
    : undefined;

// A lookup's settings naming the columns it follows, an added one by its identifier, on a table or
// on a private page.
const lookupFields = new Set(["lookupVia", "lookupShows"]);
// Whether a change is to a column's name or settings, on a table or a private page.
export const isColumn = (recordType: string) =>
  recordType === "field" || recordType === "private-column";

// What a built-in column a lookup shows is named by among the history's names, by the lookup and
// the column's key, since a key names a column only on its own table.
const lookupShownName = (lookupId: string, key: string) => `${lookupId} ${key}`;

// Names each built-in column a lookup's change shows by its heading on the table the lookup linked
// to: as the same change set moved it, where it did, or as last recorded.
export function nameLookupsShown(
  rows: readonly StoredChange[],
  facts: Facts,
): void {
  const tableChanges = new Map(
    rows
      .filter(
        ({ recordType, field }) =>
          isColumn(recordType) && field === "linkedTable",
      )
      .map((row) => [`${row.changeSetId} ${row.recordId}`, row]),
  );
  for (const row of rows) {
    if (!isColumn(row.recordType) || row.field !== "lookupShows") continue;
    const moved = tableChanges.get(`${row.changeSetId} ${row.recordId}`);
    const latest = facts.linkedTables.get(row.recordId);
    for (const [key, table] of [
      [row.oldValue, moved === undefined ? latest : moved.oldValue],
      [row.newValue, moved === undefined ? latest : moved.newValue],
    ]) {
      const linked = linkedTableSchema.safeParse(table).data;
      if (typeof key !== "string" || linked === undefined) continue;
      // eslint-disable-next-line security/detect-object-injection -- one of the fixed linked tables
      const heading = lookupShowable[linked].get(key);
      if (heading !== undefined) {
        facts.names.set(lookupShownName(row.recordId, key), heading);
        facts.approvedNames.set(lookupShownName(row.recordId, key), heading);
      }
    }
  }
}

// The identifiers a change's values refer to, which are named in its place.
export function referencedIds(row: StoredChange): string[] {
  const values = [row.oldValue, row.newValue];
  const calculations = values.flatMap((value) => {
    const calculation = calculationIn(row, value);
    return calculation === undefined ? [] : [calculation];
  });
  if (calculations.length > 0) return calculations.flatMap(columnsUsed);
  if (isColumn(row.recordType) && lookupFields.has(row.field)) {
    return values.filter(
      (value): value is string =>
        typeof value === "string" && isAddedColumnId(value),
    );
  }
  const named = new Map(
    Object.entries(planKindOf.get(row.recordType)?.idsInValue ?? {}),
  ).get(row.field);
  const inValue = values.flatMap((value) => named?.ids(value) ?? []);
  if (inValue.length > 0) return inValue;
  if (fieldOfValue(row.field) !== null) {
    return [
      fieldOfValue(row.field) as string,
      ...values.flatMap(namedInColumn),
    ];
  }
  if (row.recordType === "choice-order") {
    return values.flatMap(strings);
  }
  if (referencesPlan(row)) {
    return values.flatMap((value) =>
      typeof value === "string" ? [value] : strings(value),
    );
  }
  if (
    referencesOne(row.field) ||
    namesPart(row) ||
    (row.recordType === "planned-hire" && row.field === "filledBy")
  ) {
    return values.filter((value) => typeof value === "string");
  }
  return [];
}

export interface Facts {
  // The latest name of each record, drafts included.
  names: Map<string, string>;
  // The latest approved name of each record that has one.
  approvedNames: Map<string, string>;
  // The list each choice and column belongs to, latest first.
  lists: Map<string, string>;
  // The private page each of its columns and rows is on.
  pages: Map<string, string>;
  // The latest visibility recorded for each list, for lists deleted since.
  visibilities: Map<string, unknown>;
  // The table each Record column links to, as recorded when it was added.
  linkedTables: Map<string, unknown>;
}

// The latest value the history the actor may see recorded in each of the fields given of each record,
// of approved changes alone when asked.
const latestRecorded = (
  database: HistoryReader,
  actor: Actor,
  ids: readonly string[],
  fields: Iterable<string>,
  { approvedOnly = false } = {},
) =>
  database
    .selectDistinctOn([changes.recordId, changes.field], {
      recordId: changes.recordId,
      field: changes.field,
      value: changes.newValue,
    })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        inArray(changes.recordId, [...ids]),
        inArray(changes.field, [...fields]),
        sql`${changes.newValue} IS NOT NULL`,
        seenBy(actor),
        approvedOnly ? eq(changes.draft, false) : undefined,
      ),
    )
    .orderBy(changes.recordId, changes.field, ...latestFirst);

// Names a record as it is live, which is as approved, and as drafted unless a draft names it.
const nameAsLive = (facts: Facts, id: string, name: string) => {
  facts.approvedNames.set(id, name);
  if (!facts.names.has(id)) facts.names.set(id, name);
};

// How a change names a record: a draft by its latest name, and an approved change by its latest
// approved name, or its latest for one never approved.
export const namerFor =
  (facts: Pick<Facts, "names" | "approvedNames">, draft: boolean) =>
  (id: string): string | undefined =>
    (draft ? undefined : facts.approvedNames.get(id)) ?? facts.names.get(id);

// What the history the actor may see last recorded about each record: its name, as drafted and as
// approved, its list, a list's visibility, and the table a column links to.
export async function readFacts(
  database: HistoryReader,
  actor: Actor,
  ids: readonly string[],
  facts: Facts = {
    names: new Map(),
    approvedNames: new Map(),
    lists: new Map(),
    pages: new Map(),
    visibilities: new Map(),
    linkedTables: new Map(),
  },
): Promise<Facts> {
  for (const chunk of inChunks([...new Set(ids)])) {
    const rows = await latestRecorded(database, actor, chunk, [
      ...namingFields,
      ...new Set(belonging.values()),
      "visibility",
      "linkedTable",
    ]);
    // Names, labels, lists, and pages are always recorded as text.
    for (const { recordId, field, value } of rows) {
      if (listFields.has(field)) facts.lists.set(recordId, String(value));
      else if (field === pageField) facts.pages.set(recordId, String(value));
      else if (field === "visibility") facts.visibilities.set(recordId, value);
      else if (field === "linkedTable") facts.linkedTables.set(recordId, value);
      else facts.names.set(recordId, String(value));
    }
    for (const { recordId, value } of await latestRecorded(
      database,
      actor,
      chunk,
      namingFields,
      { approvedOnly: true },
    )) {
      facts.approvedNames.set(recordId, String(value));
    }
    // Lists and choices with no approved history of their name, such as Positions and the hiring
    // states Fathom starts with, are named as they are.
    const unnamed = chunk.filter(
      (id) => !facts.approvedNames.has(id) && uuidPattern.test(id),
    );
    if (unnamed.length > 0) {
      for (const choice of await database
        .select({
          id: listItems.id,
          label: listItems.label,
          listId: listItems.listId,
        })
        .from(listItems)
        .where(inArray(listItems.id, unnamed))) {
        nameAsLive(facts, choice.id, choice.label);
        facts.lists.set(choice.id, choice.listId);
      }
      for (const list of await database
        .select({ id: lists.id, name: lists.name })
        .from(lists)
        .where(inArray(lists.id, unnamed))) {
        nameAsLive(facts, list.id, list.name);
      }
    }
  }
  return facts;
}

const uuidPattern =
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

// The fields a planned hire is named by: its position and its ID.
const hireNameFields = ["name", "positionId", "requisition", "temporaryNumber"];

// Names each planned hire given by its name, or, while it has none, by its position and ID, as the
// history the actor may see last recorded them, such as "Software Engineer, TBD-7", or by its ID
// alone to those who cannot see the Positions list's tier. Removing a hire records no values, so
// the name it had stays. Drafts of hires are the hiring plan, so any other role is given the name as
// approved.
export async function nameHires(
  database: HistoryReader,
  actor: Actor,
  ids: readonly string[],
  facts: Facts,
): Promise<void> {
  const latest = new Map<string, Map<string, unknown>>();
  const approved = new Map<string, Map<string, unknown>>();
  const record = (
    fieldsOf: Map<string, Map<string, unknown>>,
    {
      recordId,
      field,
      value,
    }: { recordId: string; field: string; value: unknown },
  ) => {
    const fields = fieldsOf.get(recordId) ?? new Map<string, unknown>();
    fields.set(field, value);
    fieldsOf.set(recordId, fields);
  };
  for (const chunk of inChunks([...new Set(ids)])) {
    const rows = await database
      .select({
        recordId: changes.recordId,
        field: changes.field,
        value: changes.newValue,
        draft: changes.draft,
      })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .where(
        and(
          eq(changes.recordType, "planned-hire"),
          inArray(changes.recordId, chunk),
          inArray(changes.field, hireNameFields),
          sql`${changes.action} <> 'deleted'`,
          seenSets(actor),
          seesSensitivity(actor, "hiring-plan")
            ? undefined
            : eq(changes.draft, false),
        ),
      )
      .orderBy(...madeInOrder);
    for (const row of rows) {
      record(latest, row);
      if (!row.draft) record(approved, row);
    }
  }
  // A hire records its position and ID together when added, so every hire read has both.
  const positions = [...latest.values(), ...approved.values()].map((fields) =>
    String(fields.get("positionId")),
  );
  await readFacts(
    database,
    actor,
    positions.filter(
      (id) => !facts.names.has(id) || !facts.approvedNames.has(id),
    ),
    facts,
  );
  const seesPositions = seesSensitivity(
    actor,
    await builtInTier(database, "positions"),
  );
  const named = (name: unknown, position: string, shownId: string) =>
    hireCalled(
      typeof name === "string" ? name : null,
      shownId,
      seesPositions ? position : undefined,
    );
  const nameOf = (
    fields: Map<string, unknown>,
    positionName: (id: string) => string | undefined,
  ) => {
    const position = positionName(String(fields.get("positionId")));
    const requisition = fields.get("requisition");
    const shownId =
      typeof requisition === "string"
        ? requisition
        : temporaryId(Number(fields.get("temporaryNumber")));
    return named(fields.get("name"), String(position), shownId);
  };
  for (const [id, fields] of latest) {
    facts.names.set(id, nameOf(fields, namerFor(facts, true)));
  }
  for (const [id, fields] of approved) {
    facts.approvedNames.set(id, nameOf(fields, namerFor(facts, false)));
  }
  // Hires carried over from before they had positions and IDs are named as they are now.
  const unnamed = [...new Set(ids)].filter((id) => !latest.has(id));
  for (const chunk of inChunks(unnamed)) {
    for (const hire of await database
      .select({
        id: plannedHires.id,
        name: plannedHires.name,
        requisition: plannedHires.requisition,
        temporaryNumber: plannedHires.temporaryNumber,
        position: listItems.label,
      })
      .from(plannedHires)
      .innerJoin(listItems, eq(listItems.id, plannedHires.positionId))
      .where(inArray(plannedHires.id, chunk))) {
      nameAsLive(
        facts,
        hire.id,
        named(
          hire.name,
          hire.position,
          hire.requisition ?? temporaryId(Number(hire.temporaryNumber)),
        ),
      );
    }
  }
}

// What a changed value of a kind the reader can't read is named, such as "A feature" in a project's
// features or a proposal's removal reasons, when the field names records of such a kind.
export function unseenValueName(
  row: StoredChange,
  access: ClassAccess,
): string | undefined {
  const kind = planKindOf.get(row.recordType);
  const named = new Map([
    ...Object.entries(kind?.links ?? {}),
    ...Object.entries(kind?.idsInValue ?? {}).map(
      ([field, { kind: linked }]) => [field, linked] as const,
    ),
  ]);
  const linked = planKindOf.get(named.get(row.field) ?? "");
  return linked !== undefined && !readsKind(linked, access)
    ? capitalized(linked.unseenSubject)
    : undefined;
}

export function filesMark(row: StoredChange): Pick<ChangedField, "files"> {
  if (fieldOfValue(row.field) === null) return {};
  const before = filesOf(row.oldValue);
  const after = filesOf(row.newValue);
  if (before === undefined && after === undefined) return {};
  return { files: filesChanged(before ?? [], after ?? []) };
}

// What a value shows: text, yes or no, or several names, with identifiers named, a note as its
// words without their formatting, a number as written, an effort as its hours, a box as ticked or
// not, a text as it is, a day as written, such as 2026-03-14, linked records by their names, and
// files by theirs.
export function shown(
  row: StoredChange,
  value: unknown,
  name: (id: string) => string | undefined,
  other?: unknown,
): ChangeValue {
  const named = (ids: string[]) =>
    ids.flatMap((id) => {
      const found = builtInFieldNames.get(id) ?? name(id);
      return found === undefined ? [] : [found];
    });
  if (fieldOfValue(row.field) !== null && isLink(value)) {
    return linkInWords(value);
  }
  if (fieldOfValue(row.field) !== null && typeof value === "string") {
    return notePlainText(value);
  }
  if (fieldOfValue(row.field) !== null && isText(value)) return value.text;
  const files = fieldOfValue(row.field) === null ? undefined : filesOf(value);
  if (files !== undefined) return files.map((file) => file.name);
  if (fieldOfValue(row.field) !== null && isDate(value)) return value.date;
  if (fieldOfValue(row.field) !== null && isDuration(value)) {
    return durationText(value);
  }
  if (fieldOfValue(row.field) !== null && isEffort(value)) {
    return String(value.hours);
  }
  if (fieldOfValue(row.field) !== null && typeof value === "number") {
    return String(value);
  }
  // Only a ticked box is recorded, so beside one, no value is a box unticked.
  if (
    fieldOfValue(row.field) !== null &&
    [row.oldValue, row.newValue].some(isFlag)
  ) {
    return value === true;
  }
  if (
    fieldOfValue(row.field) !== null ||
    row.recordType === "choice-order" ||
    (referencesPlan(row) && Array.isArray(value))
  ) {
    return value === null ? null : named(namedInColumn(value));
  }
  if (row.field === "definition") return null;
  if (isColumn(row.recordType) && lookupFields.has(row.field)) {
    if (typeof value !== "string") return null;
    return (
      name(
        isAddedColumnId(value) ? value : lookupShownName(row.recordId, value),
      ) ?? null
    );
  }
  const calculation = calculationIn(row, value);
  if (calculation !== undefined) return calculationInWords(calculation, name);
  const words = planKindOf
    .get(row.recordType)
    ?.valueInWords?.(row.field, value, name, other);
  if (words !== undefined) return words;
  if (isNoteField(row.recordType, row.field)) {
    return typeof value === "string" ? notePlainText(value) : null;
  }
  if (
    referencesOne(row.field) ||
    referencesPlan(row) ||
    namesPart(row) ||
    (row.recordType === "planned-hire" && row.field === "filledBy")
  ) {
    return typeof value === "string" ? (name(value) ?? null) : null;
  }
  if (typeof value === "string" || typeof value === "boolean") return value;
  // Such as the length of a release stream's cycles.
  if (typeof value === "number") return String(value);
  // Such as the working days.
  if (Array.isArray(value)) return value.map(String);
  return null;
}

// The records named in the parts of each record changed among the rows whose kind is named by
// them, by field, from the change that added it, since later changes record only what changed.
export async function partsOf(
  database: HistoryReader,
  rows: readonly StoredChange[],
): Promise<Map<string, Record<string, string>>> {
  const parts = new Map<string, Record<string, string>>();
  for (const kind of recordKinds) {
    if (kind.historyName === undefined) continue;
    const ids = [
      ...new Set(
        rows
          .filter((row) => row.recordType === kind.type)
          .map((row) => row.recordId),
      ),
    ];
    for (const chunk of inChunks(ids)) {
      for (const { recordId, field, oldValue, newValue } of await database
        .select({
          recordId: changes.recordId,
          field: changes.field,
          oldValue: changes.oldValue,
          newValue: changes.newValue,
        })
        .from(changes)
        .where(
          and(
            eq(changes.recordType, kind.type),
            inArray(changes.field, [...kind.historyName.fields]),
            inArray(changes.recordId, chunk),
          ),
        )) {
        // Each part is recorded once, as an identifier, when the record is added or removed.
        parts.set(recordId, {
          ...parts.get(recordId),
          [field]: String(newValue ?? oldValue),
        });
      }
    }
  }
  return parts;
}

// Names each record named by its parts, as its kind puts their names together, each part named as
// the history names it: a person or feature by its latest name, and a planned hire as nameHires
// does.
export async function nameByParts(
  database: HistoryReader,
  actor: Actor,
  rows: readonly StoredChange[],
  parts: ReadonlyMap<string, Record<string, string>>,
  facts: Facts,
): Promise<void> {
  const named = () =>
    [
      ...new Set(
        [...parts.values()].flatMap((recorded) => Object.values(recorded)),
      ),
    ].filter((id) => !facts.names.has(id));
  await readFacts(database, actor, named(), facts);
  await nameHires(database, actor, named(), facts);
  // A part of a kind the actor doesn't read is named by its kind alone.
  const partNamed = (
    linkedType: string | undefined,
    partId: string,
    draft: boolean,
  ) => {
    const linked = planKindOf.get(linkedType ?? "");
    return linked !== undefined && !readsKind(linked, actor)
      ? linked.unseenSubject
      : namerFor(facts, draft)(partId);
  };
  for (const row of rows) {
    const kind = planKindOf.get(row.recordType);
    const naming = kind?.historyName;
    const recorded = parts.get(row.recordId);
    if (kind === undefined || naming === undefined || recorded === undefined)
      continue;
    const links = new Map(Object.entries(kind.links));
    for (const [draft, names] of [
      [true, facts.names],
      [false, facts.approvedNames],
    ] as const) {
      const name = naming.name(
        Object.fromEntries(
          Object.entries(recorded).map(([field, partId]) => [
            field,
            partNamed(links.get(field), partId, draft),
          ]),
        ),
      );
      if (name !== undefined) names.set(row.recordId, name);
    }
  }
}
