// SPDX-License-Identifier: Apache-2.0

// The tables of the columns people add to Fathom's tables, each table's column order, and the
// columns' values.

import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { fathomSchema } from "./schema-core.ts";
import { files } from "./schema-files.ts";
import { lists, listItems } from "./schema-lists.ts";
import { people, plannedHires } from "./schema-people.ts";
import {
  activities,
  customers,
  features,
  milestones,
  projects,
  proposals,
  releaseStreams,
  releases,
} from "./schema-plan.ts";
import { privatePages, privateRows } from "./schema-private.ts";
import { featureTeams } from "./schema-teams.ts";

// The types a column changing over time may have: those whose values dated_values holds.
export const datedTypes = [
  "choice",
  "link",
  "number",
  "flag",
  "text",
  "date",
  "duration",
  "effort",
  "record",
] as const;

// The tables a Record column can link to. A table that becomes linkable adds itself here, and its
// link column below, in its own migration.
export const linkableTables = [
  "people",
  "features",
  "projects",
  "proposals",
  "customers",
  "milestones",
  "releases",
  "schedules",
  "feature_teams",
  "activities",
  "planned_hires",
] as const;

// The columns people add to Fathom's tables, as ADR 0005 sets out, and the columns of a private
// page. Names are unique within a table, or within a page, ignoring letter case. A list cannot be
// deleted while a column draws on it. A column on people is offered on planned hires too, where a
// value is never required.
export const fields = fathomSchema.table(
  "fields",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // The table the column is on, such as "people", or "private" for a private page's, checked by
    // the server.
    tableName: text("table_name").notNull(),
    // The private page the column is on, exactly when the table is "private"; removing the page
    // removes its columns.
    pageId: uuid("page_id").references((): AnyPgColumn => privatePages.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    // "choice" for a column drawing on a list, "link" for a web link, "note" for a note, "number"
    // for a number, "flag" for a checkbox, "text" for text, "date" for a day, "duration" for a
    // length such as 2 wk, "effort" for an amount of work in hours, "record" for a link to another
    // table's records, "calculated_date", "calculated_duration", "calculated_team_size" or
    // "calculated_end_date" for a day, length, team size or end day worked out from others, or
    // "lookup" for a column of the records a Record column links to.
    type: text("type").notNull().default("choice"),
    listId: uuid("list_id").references(() => lists.id, {
      onDelete: "restrict",
    }),
    // The class of every column's values but a choice column's, which takes its list's.
    visibility: text("visibility"),
    // Several choices, or several linked records.
    multiple: boolean("multiple").notNull().default(false),
    // The table a record column links to, one of linkableTables.
    linkedTable: text("linked_table"),
    required: boolean("required").notNull().default(false),
    // The unit a Duration column's bare number takes: "d", "wd", "wk" or "mo".
    unit: text("unit"),
    // How a calculated column works out its values, as the server checks it: its start, and the
    // length it adds, the end it runs to, or the effort and team it works from.
    calculation: jsonb("calculation"),
    // The Record column on the same table a lookup follows, which can't be removed while a lookup
    // follows it.
    lookupVia: uuid("lookup_via").references((): AnyPgColumn => fields.id, {
      onDelete: "no action",
    }),
    // The column of the linked table a lookup shows: a built-in column's key, such as "name", or
    // an added column's identifier, checked by the server.
    lookupShows: text("lookup_shows"),
    // Whether a People column keeps its values from the day each takes effect, in dated_values, set
    // when the column is added and never changed after.
    dated: boolean("dated").notNull().default(false),
  },
  (table) => [
    uniqueIndex("fields_table_name_index")
      .on(table.tableName, sql`lower(${table.name})`)
      .where(sql`${table.pageId} IS NULL`),
    uniqueIndex("fields_page_name_index")
      .on(table.pageId, sql`lower(${table.name})`)
      .where(sql`${table.pageId} IS NOT NULL`),
    check(
      "fields_page_private",
      sql`(${table.pageId} IS NOT NULL) = (${table.tableName} = 'private')`,
    ),
    // A choice column has a list and takes its class; every other type has a class of its own and
    // no list. Only choice and record columns take several values, and a record column, and a
    // lookup, which keeps its Record column's, alone name the table they link to.
    check(
      "fields_type_settings",
      sql`((${table.linkedTable} IS NOT NULL) = (${table.type} IN ('record', 'lookup'))) AND (${table.linkedTable} IS NULL OR ${table.linkedTable} IN (${sql.raw(linkableTables.map((name) => `'${name}'`).join(", "))})) AND ((${table.type} = 'choice' AND ${table.listId} IS NOT NULL AND ${table.visibility} IS NULL) OR (${table.type} = 'record' AND ${table.listId} IS NULL AND ${table.visibility} IS NOT NULL) OR (${table.type} IN ('link', 'note', 'number', 'flag', 'text', 'date', 'duration', 'effort', 'calculated_date', 'calculated_duration', 'calculated_team_size', 'calculated_end_date', 'lookup') AND ${table.listId} IS NULL AND ${table.visibility} IS NOT NULL AND NOT ${table.multiple}) OR (${table.type} = 'files' AND ${table.listId} IS NULL AND ${table.visibility} IS NOT NULL AND ${table.multiple}))`,
    ),
    // A Duration column, and only it, has a unit a bare number takes.
    check(
      "fields_unit",
      sql`(${table.unit} IS NOT NULL) = (${table.type} = 'duration') AND (${table.unit} IS NULL OR ${table.unit} IN ('d', 'wd', 'wk', 'mo'))`,
    ),
    // A calculated column, and only it, has a calculation.
    check(
      "fields_calculation",
      sql`(${table.calculation} IS NOT NULL) = (${table.type} IN ('calculated_date', 'calculated_duration', 'calculated_team_size', 'calculated_end_date'))`,
    ),
    // A lookup, and only it, follows a Record column and shows a column of its table.
    check(
      "fields_lookup",
      sql`(${table.lookupVia} IS NOT NULL) = (${table.type} = 'lookup') AND (${table.lookupShows} IS NOT NULL) = (${table.type} = 'lookup')`,
    ),
    // Only a People column holding its own values changes over time: never a note or files, which
    // dated_values can't hold, nor a column worked out from or following others.
    check(
      "fields_dated",
      sql`NOT ${table.dated} OR (${table.tableName} = 'people' AND ${table.type} IN (${sql.raw(datedTypes.map((type) => `'${type}'`).join(", "))}))`,
    ),
    index("fields_lookup_via_index")
      .on(table.lookupVia)
      .where(sql`${table.lookupVia} IS NOT NULL`),
  ],
);

// The order of each table's columns, built-in and added alike, as the keys of its columns: a built-in
// column's name, such as "employeeId", or an added column's identifier. Keys of deleted columns are
// left in place, so undoing a deletion puts the column back where it was, and are skipped when read.
export const columnOrders = fathomSchema.table("column_orders", {
  tableName: text("table_name").primaryKey(),
  keys: jsonb("keys").$type<string[]>().notNull().default([]),
});

// The value columns that column values and dated values share: a choice, a web link, a number, a
// box, a text, a date, a length, or a record linked from the column. A linked record can't be deleted
// while a value still links it, so its links are never lost unrecorded. Each key is checked when the
// change is saved, not at once, so records that link themselves or each other can be deleted with
// their values; drizzle can't say so, so each migration adding them does, and the tests fail if a key
// stops being deferred.
const valueColumns = () => ({
  choiceId: uuid("choice_id").references(() => listItems.id, {
    onDelete: "restrict",
  }),
  linkAddress: text("link_address"),
  // Empty to show the address itself.
  linkText: text("link_text"),
  // A number, or an Effort column's hours.
  number: numeric("number", { mode: "number" }),
  flag: boolean("flag"),
  text: text("text"),
  date: date("date"),
  // A length, a whole amount in one unit, kept as typed, such as 2 and "wk".
  durationAmount: integer("duration_amount"),
  durationUnit: text("duration_unit"),
  linkedPersonId: uuid("linked_person_id").references(() => people.id, {
    onDelete: "no action",
  }),
  linkedPlannedHireId: uuid("linked_planned_hire_id").references(
    () => plannedHires.id,
    { onDelete: "no action" },
  ),
  linkedFeatureId: uuid("linked_feature_id").references(() => features.id, {
    onDelete: "no action",
  }),
  linkedProjectId: uuid("linked_project_id").references(() => projects.id, {
    onDelete: "no action",
  }),
  linkedProposalId: uuid("linked_proposal_id").references(() => proposals.id, {
    onDelete: "no action",
  }),
  linkedCustomerId: uuid("linked_customer_id").references(() => customers.id, {
    onDelete: "no action",
  }),
  linkedReleaseId: uuid("linked_release_id").references(() => releases.id, {
    onDelete: "no action",
  }),
  linkedFeatureTeamId: uuid("linked_feature_team_id").references(
    () => featureTeams.id,
    { onDelete: "no action" },
  ),
  linkedActivityId: uuid("linked_activity_id").references(() => activities.id, {
    onDelete: "no action",
  }),
  linkedMilestoneId: uuid("linked_milestone_id").references(
    () => milestones.id,
    { onDelete: "no action" },
  ),
  linkedReleaseStreamId: uuid("linked_release_stream_id").references(
    () => releaseStreams.id,
    { onDelete: "no action" },
  ),
});

type ValueColumns = {
  [Name in keyof ReturnType<typeof valueColumns>]: AnyPgColumn;
};

// The columns linking to other tables' records, of a table holding values.
const linksOf = (table: ValueColumns) => [
  table.linkedPersonId,
  table.linkedPlannedHireId,
  table.linkedFeatureId,
  table.linkedProjectId,
  table.linkedProposalId,
  table.linkedCustomerId,
  table.linkedReleaseId,
  table.linkedFeatureTeamId,
  table.linkedActivityId,
  table.linkedMilestoneId,
  table.linkedReleaseStreamId,
];

// The values of columns, one row for each record, column, and choice or linked record, or for each
// record and column of a kind held once, as ADR 0005 sets out. Each table that can have columns has
// its own owner column, and exactly one is set. A value is deleted with its record or column. A
// choice, and a linked record, cannot be deleted while a value uses it.
export const fieldValues = fathomSchema.table(
  "field_values",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fieldId: uuid("field_id")
      .notNull()
      .references(() => fields.id, { onDelete: "cascade" }),
    personId: uuid("person_id").references(() => people.id, {
      onDelete: "cascade",
    }),
    plannedHireId: uuid("planned_hire_id").references(() => plannedHires.id, {
      onDelete: "cascade",
    }),
    featureId: uuid("feature_id").references(() => features.id, {
      onDelete: "cascade",
    }),
    activityId: uuid("activity_id").references(() => activities.id, {
      onDelete: "cascade",
    }),
    proposalId: uuid("proposal_id").references(() => proposals.id, {
      onDelete: "cascade",
    }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "cascade",
    }),
    milestoneId: uuid("milestone_id").references(() => milestones.id, {
      onDelete: "cascade",
    }),
    releaseId: uuid("release_id").references(() => releases.id, {
      onDelete: "cascade",
    }),
    releaseStreamId: uuid("release_stream_id").references(
      () => releaseStreams.id,
      { onDelete: "cascade" },
    ),
    privateRowId: uuid("private_row_id").references(() => privateRows.id, {
      onDelete: "cascade",
    }),
    // Markdown, as the server checks it; a note removed has no row.
    note: text("note"),
    // A file the column holds, which can't be deleted while a value names it.
    fileId: uuid("file_id").references(() => files.id, {
      onDelete: "restrict",
    }),
    ...valueColumns(),
  },
  (table) => {
    // The columns linking to other tables' records, each with the name its indexes take.
    const links = [...linksOf(table), table.fileId].map(
      (held) => [held.name.replace(/_id$/u, ""), held] as const,
    );
    // The kinds a column holds once for each record, each with the name its index takes.
    const heldOnce = [
      ["link", table.linkAddress],
      ["note", table.note],
      ["number", table.number],
      ["flag", table.flag],
      ["text", table.text],
      ["date", table.date],
      ["duration", table.durationAmount],
    ] as const;
    // Each kind of record holding values, its owner column, with the name its indexes take.
    const owners = [
      ["person", table.personId],
      ["planned_hire", table.plannedHireId],
      ["feature", table.featureId],
      ["activity", table.activityId],
      ["proposal", table.proposalId],
      ["project", table.projectId],
      ["customer", table.customerId],
      ["milestone", table.milestoneId],
      ["release", table.releaseId],
      ["release_stream", table.releaseStreamId],
      ["private_row", table.privateRowId],
    ] as const;
    return [
      // Each owner's values are indexed apart, so each index holds only its own owner's rows: one row
      // for each value a column holds several of, and one row in all for a value it holds once.
      ...owners.flatMap(([owner, ownerId]) => [
        uniqueIndex(`field_values_${owner}_choice_index`)
          .on(table.fieldId, ownerId, table.choiceId)
          .where(sql`${ownerId} IS NOT NULL`),
        ...links.map(([kind, held]) =>
          uniqueIndex(`field_values_${owner}_${kind}_index`)
            .on(table.fieldId, ownerId, held)
            .where(sql`${ownerId} IS NOT NULL AND ${held} IS NOT NULL`),
        ),
        ...heldOnce.map(([kind, held]) =>
          uniqueIndex(`field_values_${owner}_${kind}_index`)
            .on(table.fieldId, ownerId)
            .where(sql`${ownerId} IS NOT NULL AND ${held} IS NOT NULL`),
        ),
        index(`field_values_${owner}_index`)
          .on(ownerId)
          .where(sql`${ownerId} IS NOT NULL`),
      ]),
      index("field_values_choice_index").on(table.choiceId),
      ...links.map(([kind, held]) =>
        index(`field_values_${kind}_index`)
          .on(held)
          .where(sql`${held} IS NOT NULL`),
      ),
      check(
        "field_values_one_owner",
        sql`num_nonnulls(${sql.join(
          owners.map(([, ownerId]) => ownerId),
          sql`, `,
        )}) = 1`,
      ),
      check(
        "field_values_one_kind",
        sql`num_nonnulls(${sql.join(
          [table.choiceId, ...[...heldOnce, ...links].map(([, held]) => held)],
          sql`, `,
        )}) = 1 AND (${table.linkAddress} IS NULL) = (${table.linkText} IS NULL) AND (${table.durationAmount} IS NULL) = (${table.durationUnit} IS NULL)`,
      ),
      // The server checks each address in full; this keeps anything but a web address out whatever
      // writes the row.
      check(
        "field_values_web_address",
        sql`${table.linkAddress} IS NULL OR ${table.linkAddress} ~ '^https?://'`,
      ),
      check("field_values_note_not_empty", sql`${table.note} <> ''`),
      check("field_values_text_not_empty", sql`${table.text} <> ''`),
      // Only a ticked box has a row.
      check("field_values_flag_ticked", sql`${table.flag}`),
      check(
        "field_values_duration_unit",
        sql`${table.durationUnit} IS NULL OR ${table.durationUnit} IN ('d', 'wd', 'wk', 'mo')`,
      ),
    ];
  },
);

// The built-in details of a person that change over time, each kept here from a day, with the kind of
// value it holds.
export const datedBuiltIns = {
  positionId: "choice_id",
  isManager: "flag",
} as const;

export type DatedBuiltIn = keyof typeof datedBuiltIns;

// The day a row takes effect from, with the first, which has none, earliest.
export const fromDay = (fromDate: AnyPgColumn) =>
  sql`coalesce(${fromDate}, '-infinity'::date)`;

// A person's dated values, as ADR 0005 sets out for column values: each a built-in detail's or an
// added column's, in force from its day until the next row of the same person and column. The first
// has no day and holds from the start. A row of an added column holding no value empties it from its
// day; a built-in detail always holds one. A box keeps No as well as Yes, since unticking it from a
// day is a change.
export const datedValues = fathomSchema.table(
  "dated_values",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    builtIn: text("built_in"),
    fieldId: uuid("field_id").references(() => fields.id, {
      onDelete: "cascade",
    }),
    fromDate: date("from_date"),
    ...valueColumns(),
  },
  (table) => {
    const links = linksOf(table);
    const heldOnce = [
      table.linkAddress,
      table.number,
      table.flag,
      table.text,
      table.date,
      table.durationAmount,
    ];
    return [
      // One value for each person, built-in detail and day, read in order of day.
      uniqueIndex("dated_values_built_in_index")
        .on(table.personId, table.builtIn, fromDay(table.fromDate))
        .where(sql`${table.builtIn} IS NOT NULL`),
      // One row for each person, added column and day, or for each choice or linked record of a
      // column holding several.
      uniqueIndex("dated_values_field_index")
        .on(
          table.personId,
          table.fieldId,
          fromDay(table.fromDate),
          sql`coalesce(${sql.join([table.choiceId, ...links], sql`, `)}, '00000000-0000-0000-0000-000000000000'::uuid)`,
        )
        .where(sql`${table.fieldId} IS NOT NULL`),
      index("dated_values_column_index")
        .on(table.fieldId)
        .where(sql`${table.fieldId} IS NOT NULL`),
      index("dated_values_choice_index")
        .on(table.choiceId)
        .where(sql`${table.choiceId} IS NOT NULL`),
      ...links.map((held) =>
        index(`dated_values_${held.name}_index`)
          .on(held)
          .where(sql`${held} IS NOT NULL`),
      ),
      check(
        "dated_values_one_column",
        sql`num_nonnulls(${table.builtIn}, ${table.fieldId}) = 1`,
      ),
      // A built-in detail holds exactly its own kind of value.
      check(
        "dated_values_built_in_value",
        sql`${table.builtIn} IS NULL OR ${sql.raw(
          Object.entries(datedBuiltIns)
            .map(
              ([name, held]) =>
                `("built_in" = '${name}' AND "${held}" IS NOT NULL AND num_nonnulls(${[
                  "choice_id",
                  ...heldOnce.map(({ name: column }) => column),
                  ...links.map(({ name: column }) => column),
                ].join(", ")}) = 1)`,
            )
            .join(" OR "),
        )}`,
      ),
      check(
        "dated_values_one_kind",
        sql`num_nonnulls(${sql.join([table.choiceId, ...heldOnce, ...links], sql`, `)}) <= 1 AND (${table.linkAddress} IS NULL) = (${table.linkText} IS NULL) AND (${table.durationAmount} IS NULL) = (${table.durationUnit} IS NULL)`,
      ),
      check(
        "dated_values_web_address",
        sql`${table.linkAddress} IS NULL OR ${table.linkAddress} ~ '^https?://'`,
      ),
      check("dated_values_text_not_empty", sql`${table.text} <> ''`),
      check(
        "dated_values_duration_unit",
        sql`${table.durationUnit} IS NULL OR ${table.durationUnit} IN ('d', 'wd', 'wk', 'mo')`,
      ),
    ];
  },
);
