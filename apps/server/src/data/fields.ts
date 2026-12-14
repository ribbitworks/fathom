// SPDX-License-Identifier: Apache-2.0

// The columns people add to tables: checking a column's settings against the records' values, and
// deleting a live column with its values. Part of the data access layer.

import {
  activities,
  customers,
  features,
  fields,
  fieldValues,
  lists,
  milestones,
  people,
  plannedHires,
  projects,
  releases,
  releaseStreams,
  proposals,
} from "@fathom/db";
import {
  type ColumnTable,
  columnTableOf,
  type FieldRequest,
  type Tier,
} from "@fathom/shared";
import {
  and,
  asc,
  count,
  countDistinct,
  eq,
  gt,
  inArray,
  isNull,
} from "drizzle-orm";
import { BadRequestError, ConflictError } from "../errors.ts";
import { type Change, changesBetween, type Transaction } from "./changes.ts";
import {
  datedHolders,
  holdsChoices,
  peopleHolding,
  peopleWithSeveral,
} from "./dated-fits.ts";
import { draftedValues } from "./drafted-values.ts";
import { hireChanges, readHireTier } from "./hire-fields.ts";
import { personChanges } from "./person-fields.ts";
import { readToday } from "./settings.ts";
import {
  type FieldRow,
  ownerColumn,
  ownerColumnsByKey,
  ownerKey,
  readColumns,
  readValues,
  type SoleOwner,
  soleOwners,
  soleOwnerTableOf,
  valueField,
  valueOwnersOf,
} from "./values.ts";

export const fieldFields = [
  "tableName",
  "name",
  "type",
  "listId",
  "visibility",
  "linkedTable",
  "multiple",
  "required",
  "unit",
  "calculation",
  "lookupVia",
  "lookupShows",
  "dated",
] as const;

// The changes between two versions of a column, each recorded at the tier given, which
// columnChangeTier works out.
export const fieldChanges = (
  id: string,
  action: Change["action"],
  before: FieldRow | undefined,
  after: FieldRow | undefined,
  tier: Tier,
) =>
  changesBetween("field", id, action, before, after, fieldFields, () => tier);

// Every column on people, locked.
export async function lockFields(
  transaction: Transaction,
): Promise<FieldRow[]> {
  return transaction
    .select()
    .from(fields)
    .where(eq(fields.tableName, "people"))
    .orderBy(asc(fields.id))
    .for("update");
}

// Refuses live lists that do not exist or are retired, since a retired list is no longer offered,
// read in one query.
export async function checkLiveLists(
  transaction: Transaction,
  listIds: readonly string[],
) {
  const wanted = [...new Set(listIds)];
  const found = await transaction
    .select({ retired: lists.retired })
    .from(lists)
    .where(inArray(lists.id, wanted))
    .for("share");
  if (found.length < wanted.length) {
    throw new BadRequestError("There is no such list");
  }
  if (found.some(({ retired }) => retired)) {
    throw new BadRequestError("Choose a list that is not retired");
  }
}

export const checkLiveList = (transaction: Transaction, listId: string) =>
  checkLiveLists(transaction, [listId]);

// The total a count query found.
async function totalOf(query: Promise<{ total: number }[]>): Promise<number> {
  return (await query).reduce((sum, { total }) => sum + total, 0);
}

// A number of records in words, with the verb that follows.
const have = (total: number, one: string, several: string) =>
  total === 1 ? `1 ${one} has` : `${String(total)} ${several} have`;

export const peopleHave = (total: number) => have(total, "person", "people");
export const hiresHave = (total: number) =>
  have(total, "planned hire", "planned hires");
export const featuresHave = (total: number) =>
  have(total, "feature", "features");
const activitiesHave = (total: number) => have(total, "activity", "activities");
const proposalsHave = (total: number) => have(total, "proposal", "proposals");
const projectsHave = (total: number) => have(total, "project", "projects");
const customersHave = (total: number) => have(total, "customer", "customers");
const milestonesHave = (total: number) =>
  have(total, "milestone", "milestones");
const releasesHave = (total: number) => have(total, "release", "releases");
const schedulesHave = (total: number) => have(total, "schedule", "schedules");
const rowsHave = (total: number) => have(total, "row", "rows");

// The record of a table other than People a value row is held by.
const heldBy = (
  row: Readonly<Record<ReturnType<typeof ownerKey<SoleOwner>>, string | null>>,
  owner: SoleOwner,
) => row[ownerKey(owner)];

// Each table's own records, which a required column needs a value from, and how many lack one is
// said.
const recordsOf: Readonly<
  Record<
    ColumnTable,
    {
      records:
        | typeof people
        | typeof features
        | typeof activities
        | typeof proposals
        | typeof projects
        | typeof customers
        | typeof milestones
        | typeof releases
        | typeof releaseStreams;
      have: (total: number) => string;
    }
  >
> = {
  people: { records: people, have: peopleHave },
  features: { records: features, have: featuresHave },
  activities: { records: activities, have: activitiesHave },
  proposals: { records: proposals, have: proposalsHave },
  projects: { records: projects, have: projectsHave },
  customers: { records: customers, have: customersHave },
  milestones: { records: milestones, have: milestonesHave },
  releases: { records: releases, have: releasesHave },
  schedules: { records: releaseStreams, have: schedulesHave },
};

// Refuses settings that the people and planned hires already in Fathom, live or in drafts, do not
// meet: a required column that someone has no value for, or one choice where anyone has several. A
// value is never required of a planned hire, and a filled hire, which has left People and cannot be
// changed, keeps its values as they were without holding back any change. A draft that changes someone without changing the
// column keeps their live value. The caller checks the list, which a draft may draw from before it
// is approved.
export async function checkValuesFit(
  transaction: Transaction,
  field: FieldRow,
  request: Pick<FieldRequest, "multiple" | "required"> & {
    listId?: string | null | undefined;
  },
  editor: string | undefined,
): Promise<void> {
  const severalValues =
    field.type === "record" ? "several records" : "several choices";
  // A private page's column is never drafted, nor are its rows.
  const inDrafts =
    field.pageId === null
      ? await draftedValues(transaction, field.id, field.tableName, editor)
      : [];
  const listChanges = (request.listId ?? null) !== field.listId;
  if (
    request.required &&
    inDrafts.some(
      ({ hire, adds, held }) =>
        // A draft adding someone holds only the columns with values.
        !hire && (adds ? held === undefined : held === 0),
    )
  ) {
    throw new ConflictError(
      `Drafts leave ${field.name} empty, so it cannot be required yet`,
    );
  }
  if (!request.multiple && inDrafts.some(({ held }) => (held ?? 0) > 1)) {
    throw new ConflictError(
      `Drafts have ${severalValues} for ${field.name}, so it cannot take only one yet`,
    );
  }
  if (listChanges && inDrafts.some(({ held }) => (held ?? 0) > 0)) {
    throw new ConflictError(
      `Drafts have values from the list of ${field.name}, so its list cannot change`,
    );
  }
  if (request.required && !field.required) {
    const table = columnTableOf(field.tableName);
    // The table is always one of the fixed tables.
    // eslint-disable-next-line security/detect-object-injection
    const { records, have: haveNone } = recordsOf[table];
    const everyone = await totalOf(
      transaction.select({ total: count() }).from(records),
    );
    const filled = await totalOf(
      transaction
        .select({
          // The table is always one of the fixed tables.
          // eslint-disable-next-line security/detect-object-injection
          total: countDistinct(ownerColumn(valueOwnersOf[table][0])),
        })
        .from(fieldValues)
        .where(eq(fieldValues.fieldId, field.id)),
    );
    const missing =
      everyone -
      filled -
      (field.dated
        ? await peopleHolding(
            transaction,
            field.id,
            await readToday(transaction),
          )
        : 0);
    if (missing > 0) {
      const have = haveNone(missing);
      throw new ConflictError(
        `${have} no ${field.name}, so it cannot be required yet`,
      );
    }
  }
  if (!request.multiple && field.multiple) {
    const several = await transaction
      .select(ownerColumnsByKey)
      .from(fieldValues)
      .leftJoin(plannedHires, eq(plannedHires.id, fieldValues.plannedHireId))
      .where(
        and(eq(fieldValues.fieldId, field.id), isNull(plannedHires.filledBy)),
      )
      .groupBy(...Object.values(ownerColumnsByKey))
      .having(gt(count(), 1));
    const people =
      several.filter(({ personId }) => personId !== null).length +
      (field.dated ? await peopleWithSeveral(transaction, field.id) : 0);
    if (people > 0) {
      throw new ConflictError(
        `${peopleHave(people)} ${severalValues} for ${field.name}, so it cannot take only one yet`,
      );
    }
    for (const owner of soleOwners) {
      const holding = several.filter((row) => heldBy(row, owner) !== null);
      if (holding.length > 0) {
        throw new ConflictError(
          // The owner is always one of the fixed kinds.
          // eslint-disable-next-line security/detect-object-injection
          `${recordsOf[soleOwnerTableOf[owner]].have(holding.length)} ${severalValues} for ${field.name}, so it cannot take only one yet`,
        );
      }
    }
    const rows = several.filter(
      ({ privateRowId }) => privateRowId !== null,
    ).length;
    if (rows > 0) {
      throw new ConflictError(
        `${rowsHave(rows)} ${severalValues} for ${field.name}, so it cannot take only one yet`,
      );
    }
    if (several.length > 0) {
      throw new ConflictError(
        `${hiresHave(several.length)} ${severalValues} for ${field.name}, so it cannot take only one yet`,
      );
    }
  }
  if (listChanges) {
    const used = await totalOf(
      transaction
        .select({ total: count() })
        .from(fieldValues)
        .leftJoin(plannedHires, eq(plannedHires.id, fieldValues.plannedHireId))
        .where(
          and(eq(fieldValues.fieldId, field.id), isNull(plannedHires.filledBy)),
        ),
    );
    if (
      used > 0 ||
      (field.dated && (await holdsChoices(transaction, field.id)))
    ) {
      throw new ConflictError(
        `${field.name} has values from its list, so its list cannot change`,
      );
    }
  }
}

// Deletes a live column and its values, as approving its removal does, and returns the changes to
// record: the column's, and each person's and planned hire's values in it, with their tiers, which
// the caller checks the actor may see.
export async function deleteLiveField(
  transaction: Transaction,
  id: string,
  // The column's class, which its removal is recorded at.
  tier: Tier,
): Promise<Change[]> {
  // Approved only for a live column.
  const [before] = (await transaction
    .select()
    .from(fields)
    .where(eq(fields.id, id))
    .for("update")) as [FieldRow];
  const columns = await readColumns(transaction);
  const holders = await transaction
    .selectDistinct(ownerColumnsByKey)
    .from(fieldValues)
    .where(eq(fieldValues.fieldId, id));
  const soleOwned: Change[] = [];
  for (const owner of soleOwners) {
    const ownerIds = holders.flatMap((holder) => {
      const held = heldBy(holder, owner);
      return held === null ? [] : [held];
    });
    const held = await readValues(transaction, ownerIds, [id], owner);
    soleOwned.push(
      ...ownerIds.flatMap((ownerId) =>
        changesBetween(
          owner,
          ownerId,
          "changed",
          { [valueField(id)]: held.get(ownerId)?.get(id) },
          {},
          [valueField(id)],
        ),
      ),
    );
  }
  const personIds = [
    ...new Set([
      ...holders.flatMap(({ personId }) =>
        personId === null ? [] : [personId],
      ),
      ...(before.dated ? await datedHolders(transaction, id) : []),
    ]),
  ];
  const hireIds = holders.flatMap(({ plannedHireId }) =>
    plannedHireId === null ? [] : [plannedHireId],
  );
  const values = await readValues(transaction, personIds, [id], "person");
  const hireValues = await readValues(
    transaction,
    hireIds,
    [id],
    "planned-hire",
  );
  const hireTier = await readHireTier(transaction, columns);
  const valueChanges = [
    ...soleOwned,
    ...personIds.flatMap((personId) =>
      personChanges(
        columns,
        personId,
        "changed",
        { [valueField(id)]: values.get(personId)?.get(id) },
        {},
      ),
    ),
    ...hireIds.flatMap((hireId) =>
      hireChanges(
        hireId,
        "changed",
        { [valueField(id)]: hireValues.get(hireId)?.get(id) },
        {},
        hireTier,
      ),
    ),
  ];
  await transaction.delete(fields).where(eq(fields.id, id));
  // The column's key stays in the order, so it would come back in its place.
  return [
    ...fieldChanges(id, "deleted", before, undefined, tier),
    ...valueChanges,
  ];
}
