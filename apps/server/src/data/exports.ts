// SPDX-License-Identifier: Apache-2.0

// Recording an export in the access history.

import type { Database } from "@fathom/db";
import {
  type ClassifiedColumns,
  classedDetails,
  classifiedData,
  classNames,
  columnTablePolicies,
  type ExportRecorded,
  type ExportRequest,
  type FixedClassTable,
  fixedClassesOf,
  fixedClassTables,
  heldTiers,
  isPrivateTable,
  isFixedClassTable,
  isMonthGridTable,
  monthGridColumnSchema,
  monthGridTables,
  type MonthGridTable,
  privatePageOfTable,
  monthGridDetails,
  seesEmployment,
} from "@fathom/shared";
import {
  type Actor,
  requireAnyPermission,
  requirePermission,
  seesSensitivity,
} from "../access.ts";
import { BadRequestError, ConflictError, ForbiddenError } from "../errors.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { readDataClasses } from "./data-classes.ts";
import { seesLinksTo } from "./column-types.ts";
import { recordEvent } from "./history.ts";
import { checkedPage, seenColumns } from "./private-page-reads.ts";
import { columnClasses } from "./values.ts";

// Said when an export names the hiring plan to a role it isn't sent to.
const unseenPlan =
  "This file holds the hiring plan, which this role can't see.";

// Said when the page names a column the server no longer has, such as one removed since it opened,
// whose class can't be checked.
const changedColumns =
  "The table's columns have changed since the page opened. Reload the page and export again.";

// Said when an export names a detail its table's rows don't hold, such as any for a table whose rows
// hold nothing apart from their columns.
const noDetails = "This table's rows don't hold that detail.";

// An export of a table whose columns' classes are fixed. Everyone the table is shown to sees all its
// columns, as they hold only the classes it shows that reader, so it is recorded but never refused
// for their classes.
async function recordFixedExport(
  database: Database,
  actor: Actor,
  table: FixedClassTable,
  { columns, details }: Pick<ExportRequest, "columns" | "details">,
): Promise<ExportRecorded> {
  // The table is one of the fixed tables, each a key of the tables.
  // eslint-disable-next-line security/detect-object-injection
  const fixed = fixedClassTables[table];
  requireAnyPermission(actor, fixed.viewNeeds);
  if (details.length > 0) throw new BadRequestError(noDetails);
  const held = classifiedData(
    columns.flatMap((key) => {
      const name = fixed.columns.get(key)?.name;
      const classes = fixedClassesOf(table, key, actor.permissions);
      if (name === undefined || classes === undefined) {
        throw new ConflictError(changedColumns);
      }
      return classes.map((dataClass) => ({ name, dataClass }));
    }),
  );
  return recordHeld(database, actor, fixed.name, held);
}

// Refuses an export naming the hiring plan to a role it isn't sent to.
function requirePlanSeen(actor: Actor, details: readonly string[]): void {
  if (
    details.includes("hiringPlan") &&
    !seesSensitivity(actor, "hiring-plan")
  ) {
    throw new ForbiddenError(unseenPlan);
  }
}

// Refuses an export holding a class the role doesn't see.
function requireHeldSeen(actor: Actor, held: ClassifiedColumns): void {
  const unseen = heldTiers(held).find((tier) => !seesSensitivity(actor, tier));
  if (unseen !== undefined) {
    throw new ForbiddenError(
      // eslint-disable-next-line security/detect-object-injection
      `This file holds ${classNames[unseen]} data, which this role can't see.`,
    );
  }
}

// An export of one of Capacity's month grids, whose columns, the person and the months, are General.
// Every export of a grid holds its details, so the server records them whatever the page says; the
// page says only whether planned hires' rows, the hiring plan, are in the file.
async function recordMonthGridExport(
  database: Database,
  actor: Actor,
  table: MonthGridTable,
  { columns, details }: Pick<ExportRequest, "columns" | "details">,
): Promise<ExportRecorded> {
  // The table is one of the typed grids, each a key of the grids.
  // eslint-disable-next-line security/detect-object-injection
  const grid = monthGridTables[table];
  for (const permission of grid.needs) requirePermission(actor, permission);
  if (!columns.every((key) => monthGridColumnSchema.safeParse(key).success)) {
    throw new ConflictError(changedColumns);
  }
  const shownDetails = monthGridDetails(table, seesEmployment(actor));
  const gridDetails: readonly string[] = shownDetails;
  if (
    !details.every(
      (field) => field === "hiringPlan" || gridDetails.includes(field),
    )
  ) {
    throw new BadRequestError(noDetails);
  }
  requirePlanSeen(actor, details);
  const held = classifiedData(
    classedDetails(
      [
        ...shownDetails,
        ...(details.includes("hiringPlan") ? (["hiringPlan"] as const) : []),
      ],
      await readDataClasses(database),
    ),
  );
  requireHeldSeen(actor, held);
  return recordHeld(database, actor, grid.name, held);
}

// Records an export holding Personal or Confidential data, naming the table and those columns.
async function recordHeld(
  database: Database,
  actor: Actor,
  exported: string,
  held: ClassifiedColumns,
): Promise<ExportRecorded> {
  if (heldTiers(held).length === 0) return { recorded: false };
  const { personal = [], confidential = [] } = held;
  await recordEvent(database, {
    actorId: actor.user.id,
    action: "data-exported",
    subjectId: null,
    details: {
      exported,
      ...(personal.length > 0 ? { personalColumns: [...personal] } : {}),
      ...(confidential.length > 0
        ? { confidentialColumns: [...confidential] }
        : {}),
    },
  });
  return { recorded: true };
}

const columnCount = (columns: readonly string[]) =>
  columns.length === 0
    ? []
    : [columns.length === 1 ? "1 column" : `${String(columns.length)} columns`];

// An export of a private page, which the access history's readers may not see, so the entry names
// neither the page nor its columns, only the classes held.
async function recordPrivateExport(
  database: Database,
  actor: Actor,
  pageId: string,
  { columns, details }: Pick<ExportRequest, "columns" | "details">,
): Promise<ExportRecorded> {
  const page = await checkedPage(database, actor, pageId, false);
  if (details.length > 0) throw new BadRequestError(noDetails);
  const seen = new Map(
    (await seenColumns(database, actor, page.id)).map((column) => [
      column.id,
      column,
    ]),
  );
  const { personal = [], confidential = [] } = classifiedData(
    columns.map((key) => {
      const column = seen.get(key);
      if (column === undefined) throw new ConflictError(changedColumns);
      return { name: column.name, dataClass: column.tier };
    }),
  );
  return recordHeld(database, actor, "A private page", {
    personal: columnCount(personal),
    confidential: columnCount(confidential),
  });
}

export async function recordExport(
  database: Database,
  actor: Actor,
  { table, columns, details }: ExportRequest,
): Promise<ExportRecorded> {
  if (isPrivateTable(table)) {
    return recordPrivateExport(database, actor, privatePageOfTable(table), {
      columns,
      details,
    });
  }
  if (isMonthGridTable(table)) {
    return recordMonthGridExport(database, actor, table, { columns, details });
  }
  if (isFixedClassTable(table)) {
    return recordFixedExport(database, actor, table, { columns, details });
  }
  // The table is one of the typed tables, each a key of the policies.
  // eslint-disable-next-line security/detect-object-injection
  const policy = columnTablePolicies[table];
  requireAnyPermission(actor, policy.readWith);
  // A table whose data is all General holds nothing to record.
  if (policy.generalOnly) return { recorded: false };
  // The columns drafted to be added that the actor sees are exported too, and every class is read
  // in one snapshot, so the classes checked are the ones the page was sent.
  const shown = await database.transaction(
    async (transaction) => columnsWithAdded(transaction, actor.user.id),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  const byKey = columnClasses(shown);
  // A role sent the hiring plan but not people's dates is sent a Start column holding only planned
  // hires' target dates, which are the plan.
  const startIsPlan =
    table === "people" &&
    !seesEmployment(actor) &&
    seesSensitivity(actor, "hiring-plan");
  requirePlanSeen(actor, details);
  const held = classifiedData([
    ...classedDetails(details, shown.dataClasses),
    ...columns.map((key) => {
      const column = byKey.get(key);
      // A column linking to a table the actor doesn't see is not there for them.
      if (column === undefined || !seesLinksTo(actor, column.linkedTable)) {
        throw new ConflictError(changedColumns);
      }
      if (startIsPlan && key === "startDate") {
        return { name: column.name, dataClass: shown.dataClasses.hiringPlan };
      }
      return { name: column.name, dataClass: column.tier };
    }),
  ]);
  requireHeldSeen(actor, held);
  return recordHeld(database, actor, policy.name, held);
}
