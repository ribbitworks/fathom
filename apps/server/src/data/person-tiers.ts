// SPDX-License-Identifier: Apache-2.0

// The classes of a person's fields, and which of them a reader sees. Part of the data access layer.

import {
  type ClassAccess,
  comingDayField,
  comingValueField,
  mostSensitive,
  type Tier,
} from "@fathom/shared";
import { type Actor, seesSensitivity } from "../access.ts";
import { type Draft, drafted, type Recorded } from "./draft-records.ts";
import { seesColumn } from "./column-types.ts";
import { plansLine } from "./planned-lines.ts";
import { columnOfField } from "./dated-changes.ts";
import { valueDayField } from "./dated-fields.ts";
import { type ColumnInfo, type TableColumns, valueField } from "./values.ts";

// The tier of each field of a person: dates are in their own classes, and changes to their manager
// in past managers', since they name them, or future reorganizations' where a version given has a
// line from a later day; the position, state, and each column's values are as sensitive as their
// list, and the rest is General. Every value field recorded is for one of the columns given.
export function personTier(
  columns: TableColumns,
  versions: readonly (Recorded | undefined)[],
) {
  const {
    startDate,
    endDate,
    managerHistory,
    futureReorganizations,
    pastValues,
    plannedValues,
  } = columns.dataClasses;
  const planned = versions.some(
    (version) => version !== undefined && plansLine(version, columns.today),
  );
  const lineTier = planned ? futureReorganizations : managerHistory;
  // A dated detail changed from another day takes planned or past values' class, as well as its own.
  const datedTier = (dayField: string, own: Tier): Tier => {
    const days = versions.flatMap((version) => {
      // The field is one of the dated details' day fields.
      // eslint-disable-next-line security/detect-object-injection
      const day = version?.[dayField];
      return typeof day === "string" ? [day] : [];
    });
    return mostSensitive([
      own,
      ...days.map((day) => (day > columns.today ? plannedValues : pastValues)),
    ]);
  };
  const positionTier = datedTier("positionFrom", columns.positionTier);
  const markTier = datedTier("isManagerFrom", "general");
  const tiers = new Map<string, Tier>([
    ["positionId", positionTier],
    ["positionFrom", positionTier],
    ["isManager", markTier],
    ["isManagerFrom", markTier],
    ["stateId", columns.stateTier],
    ["startDate", startDate],
    ["endDate", endDate],
    ["managerId", lineTier],
    ["managerFrom", lineTier],
    ["comingManagerId", futureReorganizations],
    ["comingFrom", futureReorganizations],
    ["comingPositionId", mostSensitive([plannedValues, columns.positionTier])],
    ["comingPositionFrom", plannedValues],
    ["comingIsManager", plannedValues],
    ["comingIsManagerFrom", plannedValues],
    ...columns.flatMap((column): [string, Tier][] => {
      if (!column.dated) return [[valueField(column.id), column.tier]];
      const tier = datedTier(valueDayField(column.id), column.tier);
      return [
        [valueField(column.id), tier],
        [valueDayField(column.id), tier],
        [
          comingValueField(column.id),
          mostSensitive([plannedValues, column.tier]),
        ],
        [comingDayField(column.id), plannedValues],
      ];
    }),
  ]);
  return (field: string): Tier => tiers.get(field) ?? "general";
}

// The required columns among those given that an editor must fill in: those they see, by the
// shared rule, or any of a private page, whose maker's own sight is checked as the page is saved. A
// column the editor can't see holds nothing they can give, so it is never named to them.
export const requiredOf = (
  editor: ClassAccess,
  columns: readonly ColumnInfo[],
): ColumnInfo[] =>
  columns.filter(
    (column) =>
      column.required && (column.pageId !== null || seesColumn(editor, column)),
  );

// The value fields of the columns given that the actor doesn't see, by the shared rule.
export const unseenColumnFields = (
  actor: Actor,
  columns: readonly ColumnInfo[],
): Set<string> =>
  new Set(
    columns
      .filter((column) => !seesColumn(actor, column))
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
  return (field: string): boolean => {
    const columnId = columnOfField(field);
    return (
      (columnId === null || shown.has(valueField(columnId))) &&
      seesSensitivity(actor, tierOf(field))
    );
  };
}
