// SPDX-License-Identifier: Apache-2.0

// People, their drafts, and the columns added to the People table, as requests send them and
// readers receive them.

import { z } from "zod";
import {
  calculationProblem,
  calculationSchema,
  isCalculatedType,
} from "./calculations.ts";
import { durationUnitSchema } from "./durations.ts";
import { holdsAny, type Permission, type Tier, tierSchema } from "./access.ts";
import { seesClass } from "./data-classes.ts";
import { daySchema, monthSchema } from "./days.ts";
import { type ColumnTable, columnTableSchema } from "./column-tables.ts";
import {
  type ApprovePermission,
  draftActionSchema,
  draftShape,
  heldBySchema,
} from "./drafts.ts";
import {
  changedColumnValues,
  requestedColumnValues,
  shownColumnValues,
  valuesSchema,
} from "./column-values.ts";
import {
  choiceRequestSchema,
  listLengths,
  mostChoicesAtOnce,
} from "./lists.ts";
import { paletteColourSchema } from "./palette.ts";
import { keyNumberSchema } from "./record-keys.ts";

export {
  type ColumnTable,
  columnTableOf,
  columnTables,
  columnTableSchema,
  type PlanTable,
  planTables,
} from "./column-tables.ts";

export const personLengths = {
  preferredName: 100,
  employeeId: 40,
  teamName: 60,
  column: listLengths.name,
} as const;

// A date without a time, such as 2026-10-31.
const day = daySchema;

// A column chooses from a list, or holds a web link, a note, a number, a checkbox ("flag"), text, a
// day ("date"), links to another table's records ("record"), a length ("duration"), an amount of
// work in hours ("effort"), or a day or length worked out from others ("calculated_date" and
// "calculated_duration"). A column's type never changes.
export const fieldTypeSchema = z.enum([
  "choice",
  "link",
  "note",
  "number",
  "flag",
  "text",
  "date",
  "record",
  "duration",
  "effort",
  "calculated_date",
  "calculated_duration",
]);

export type FieldType = z.infer<typeof fieldTypeSchema>;

// The tables a Record column may link to. Its table never changes.
export const linkedTableSchema = z.enum(["people", "features"]);

export type LinkedTable = z.infer<typeof linkedTableSchema>;

// A column's draft: whether it adds, changes, or removes the column, the settings it changes, and
// their live values, which a draft that adds the column has none of.
export const fieldDraftSchema = z.object({
  action: draftActionSchema,
  changed: z.array(z.string()),
  live: z
    .object({
      name: z.string(),
      listId: z.string().nullable(),
      visibility: tierSchema.nullable(),
      linkedTable: linkedTableSchema.nullable(),
      multiple: z.boolean(),
      required: z.boolean(),
      unit: durationUnitSchema.nullable(),
      calculation: calculationSchema.nullable(),
    })
    .partial(),
  ...draftShape,
});

export type FieldDraft = z.infer<typeof fieldDraftSchema>;

// A column on the People table. The column decides what it is called and whether a value is
// required; a choice column also decides its list and whether one choice or several can be picked,
// and a web link or note column the visibility of its values. It is as its draft, if any, makes it,
// with the draft beside, or, for a draft that removes it, as it is. A column is offered on planned
// hires too, and is never required on them.
export const fieldSchema = z.object({
  id: z.string(),
  keyNumber: keyNumberSchema,
  name: z.string(),
  type: fieldTypeSchema.default("choice"),
  // Null for a web link or note column.
  listId: z.string().nullable(),
  // Null for a choice column, whose list's visibility is its own.
  visibility: tierSchema.nullable().default(null),
  // The table a Record column links to; null for every other type.
  linkedTable: linkedTableSchema.nullable().optional(),
  multiple: z.boolean(),
  required: z.boolean(),
  // The unit a Duration column's bare number takes; none for every other type.
  unit: durationUnitSchema.nullish(),
  // How a calculated column works out its values; none for every other type.
  calculation: calculationSchema.nullish(),
  // The table it is on, whose Approvers decide its drafts; one read without it is on People.
  table: columnTableSchema.optional(),
  draft: fieldDraftSchema.optional(),
  heldBy: heldBySchema,
});

export type Field = z.infer<typeof fieldSchema>;

// A person's draft, as the user may see it: whether it adds, changes, or removes them, the columns
// it changes, by key, and their live values, which a draft that adds someone has none of. Columns
// the user may not see are left out, and so is a draft that changes only those. A rejected draft's
// reason is as sensitive as the most sensitive value in the draft, and is left out for users who
// may not see it.
export const personDraftSchema = z.object({
  action: draftActionSchema,
  changed: z.array(z.string()),
  live: z.object({
    preferredName: z.string().optional(),
    employeeId: z.string().optional(),
    positionId: z.string().optional(),
    startDate: day.nullable().optional(),
    endDate: day.nullable().optional(),
    managerId: z.string().nullable().optional(),
    managerFrom: day.nullable().optional(),
    teamName: z.string().nullable().optional(),
    isManager: z.boolean().optional(),
    stateId: z.string().optional(),
    values: valuesSchema,
    ...shownColumnValues,
  }),
  ...draftShape,
});

export type PersonDraft = z.infer<typeof personDraftSchema>;

// What a row of the People table is: a person, or a planned hire not yet filled.
export const rowKindSchema = z.enum(["person", "planned-hire"]);

export type RowKind = z.infer<typeof rowKindSchema>;

// A feature team a person or planned hire is on, as People names it.
export const personFeatureTeamSchema = z.object({
  id: z.string(),
  name: z.string(),
  colour: paletteColourSchema.nullable(),
});

export type PersonFeatureTeam = z.infer<typeof personFeatureTeamSchema>;

// A planned hire's record on a feature team from a day: on it, or leading it, or from then not.
export const hireTeamRecordSchema = z.object({
  member: z.boolean(),
  fromDate: daySchema,
});

// A feature team a planned hire is on today or later, with its records on the team and as its lead
// from today, which filling the hire carries to its person. The days are the hire's, which are
// General, and a lead's day another person takes over is left out for readers who don't see the
// days people join teams.
export const hireTeamSchema = z.object({
  team: personFeatureTeamSchema,
  memberships: z.array(hireTeamRecordSchema),
  leads: z.array(hireTeamRecordSchema),
});

export type HireTeam = z.infer<typeof hireTeamSchema>;

// A row of the People table as the user sees it: a person, or a planned hire, as its draft, if any,
// makes it, with the draft beside, or, for a draft that removes it, as it is. A planned hire's
// name, which may be empty, is its preferred name, its requisition or temporary ID its ID, and its
// target date its start date.
export const personSchema = z.object({
  id: z.string(),
  // A person's key number, or a planned hire's for its row.
  keyNumber: keyNumberSchema,
  // Left out for a person.
  kind: rowKindSchema.optional(),
  preferredName: z.string(),
  employeeId: z.string(),
  // A choice in the built-in hiring states list: a planned hire's state, or, for a person, the
  // first choice meaning Hired. Left out for users who cannot see the list's tier.
  stateId: z.string().optional(),
  // The first month a planned hire can be allocated.
  expected: monthSchema.optional(),
  // Set when the expected month comes from no date, so it moves with the day.
  undated: z.literal(true).optional(),
  // A choice in the built-in Positions list, left out for users who cannot see the list's tier.
  positionId: z.string().optional(),
  // Left out for users who cannot see Personal details; null when not set.
  startDate: day.nullable().optional(),
  endDate: day.nullable().optional(),
  // Who the person reports to now, which is General, and since when, which is Personal and left
  // out like the dates. Users who see only General details see the live manager, never a draft's;
  // those who see Personal details see the manager as drafted.
  manager: z
    .object({ id: z.string(), preferredName: z.string() })
    .nullable()
    .optional(),
  managerFrom: day.nullable().optional(),
  // Set, for users who see Personal details, when the manager's end date has passed.
  managerLeft: z.boolean().optional(),
  // The name of the manager's team, the team the person is on; null while it has none, when it is
  // shown by its manager's name.
  team: z.string().nullable().optional(),
  // The name of the person's own team, the people who report to them.
  teamName: z.string().nullable().optional(),
  // Whether others can be named as reporting to the person, which is General.
  isManager: z.boolean().optional(),
  // The feature teams the person or planned hire is on, live, on the day shown, by name. Left out for
  // users who cannot see feature teams.
  featureTeams: z.array(personFeatureTeamSchema).optional(),
  // For a planned hire on a team today or later, the teams filling it carries, by team name, sent
  // with featureTeams on today.
  teamsCarried: z.array(hireTeamSchema).optional(),
  values: valuesSchema,
  ...shownColumnValues,
  // For a planned hire, who its draft fills it with, as a planned hire has it.
  filler: z.string().nullable().optional(),
  draft: personDraftSchema.optional(),
  heldBy: heldBySchema,
});

export type Person = z.infer<typeof personSchema>;

// Everyone the user may see, by preferred name, with the added columns whose values they may see,
// the order of the columns they see: built-in ones by name, such as "employeeId", and added ones
// by identifier.
// The People table's added columns as their drafts make them, and their order, without the people.
export const peopleColumnsSchema = z.object({
  fields: z.array(fieldSchema),
  order: z.array(z.string()),
});

export const peopleSchema = peopleColumnsSchema.extend({
  people: z.array(personSchema),
  // Set for users who cannot see the Positions list's tier, who see no Position column.
  positionHidden: z.literal(true).optional(),
});

// The prefix of planned hires' temporary IDs, such as TBD-7, which no ID typed in starts with,
// ignoring letter case, so it never matches one.
export const temporaryIdPrefix = "TBD-";

// An ID in the ID column: a person's Employee ID or a planned hire's requisition.
export const recordIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(personLengths.employeeId)
  .refine(
    (id) => !id.toLowerCase().startsWith(temporaryIdPrefix.toLowerCase()),
    `An ID cannot start with ${temporaryIdPrefix}, which temporary IDs use`,
  );

export const preferredNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(personLengths.preferredName);

// A planned hire's name, any label that identifies it, or null for none.
export const hireNameSchema = preferredNameSchema.nullable();
const employeeId = recordIdSchema;
// An empty name removes it.
const teamName = z
  .string()
  .trim()
  .max(personLengths.teamName)
  .transform((name) => (name === "" ? null : name))
  .nullable();
// A new manager, or null for none, from the date given, or from today, or the person's start date
// if it is later.
const reporting = {
  managerId: z.uuid().nullable().optional(),
  managerFrom: day.optional(),
  teamName: teamName.optional(),
  isManager: z.boolean().optional(),
};

export const personRequestSchema = z.object({
  preferredName: preferredNameSchema,
  employeeId,
  positionId: z.uuid(),
  startDate: day.nullable().optional(),
  endDate: day.nullable().optional(),
  // A hiring state meaning Hired, or Left for someone whose end date has passed; with none, the
  // first state of their meaning.
  stateId: z.uuid().optional(),
  ...reporting,
  ...requestedColumnValues,
});

export type PersonRequest = z.infer<typeof personRequestSchema>;

// Adds one person, or several pasted at once, all saved together.
export const peopleRequestSchema = z.object({
  people: z.array(personRequestSchema).min(1).max(1000),
});

// Changes some of a person's details; columns named in values have their choices replaced, those
// named in links their link, and those named in notes their note.
export const personChangeSchema = z.object({
  preferredName: preferredNameSchema.optional(),
  employeeId: employeeId.optional(),
  positionId: z.uuid().optional(),
  startDate: day.nullable().optional(),
  endDate: day.nullable().optional(),
  stateId: z.uuid().optional(),
  ...reporting,
  ...changedColumnValues,
});

export type PersonChange = z.infer<typeof personChangeSchema>;

// An unticked box is a value, No, so a checkbox column is never required.
const heldAlone = {
  link: { column: "A web link column", value: "link", requirable: true },
  note: { column: "A note column", value: "note", requirable: true },
  number: { column: "A number column", value: "number", requirable: true },
  flag: { column: "A checkbox column", value: "box", requirable: false },
  text: { column: "A text column", value: "text", requirable: true },
  date: { column: "A date column", value: "date", requirable: true },
  record: { column: "A link column", value: "record", requirable: true },
  duration: {
    column: "A duration column",
    value: "length",
    requirable: true,
  },
  effort: { column: "An effort column", value: "amount", requirable: true },
  calculated_date: {
    column: "A calculated date column",
    value: "date",
    requirable: false,
  },
  calculated_duration: {
    column: "A calculated duration column",
    value: "length",
    requirable: false,
  },
};

// Whether a column of the type can be one that must be filled in.
export const canBeRequired = (type: FieldType): boolean =>
  // The type is always one of the fixed types.
  // eslint-disable-next-line security/detect-object-injection
  type === "choice" || heldAlone[type].requirable;

// What changing or deciding any table's columns also needs: the sight of people that General lists
// and columns take, since their values are people's details.
export const columnSight: Permission = "people:view";

// What sets apart the tables seen, edited and approved with the plan.
const planArea = {
  readWith: ["plan:view"],
  editWith: ["plan:edit"],
  approveWith: ["plan:approve"],
  generalOnly: true,
  newLists: true,
} as const;

// Any one permission in a list is enough. Changing a table's columns, or deciding their drafts, also
// needs columnSight. A column may draft a new list where the table's editors don't make them on
// Lists.
export const columnTablePolicies: Readonly<
  Record<
    ColumnTable,
    {
      name: string;
      readWith: readonly Permission[];
      editWith: readonly Permission[];
      approveWith: readonly [ApprovePermission, ...ApprovePermission[]];
      generalOnly: boolean;
      newLists: boolean;
    }
  >
> = {
  people: {
    name: "People",
    readWith: ["people:view"],
    editWith: ["people:edit"],
    approveWith: ["people:approve"],
    generalOnly: false,
    newLists: false,
  },
  features: {
    name: "Features",
    readWith: ["features:view"],
    editWith: ["features:edit"],
    approveWith: ["features:approve"],
    generalOnly: true,
    newLists: true,
  },
  activities: {
    name: "Activities",
    readWith: ["features:view"],
    editWith: ["features:edit"],
    approveWith: ["features:approve"],
    generalOnly: true,
    newLists: true,
  },
  proposals: { name: "Proposals", ...planArea },
  projects: { name: "Projects", ...planArea },
  customers: { name: "Customers", ...planArea },
};

// The table a new Record column on each table links to until another is chosen: its own, or, for
// Activities, which no column links to, Features. The others have none, as their columns link to no
// table, since each they could link to is read with another permission than the plan's.
export const firstLinkedTables: Readonly<
  Partial<Record<ColumnTable, LinkedTable>>
> = {
  people: "people",
  features: "features",
  activities: "features",
};

// Whether permissions let a role see a table that can have columns added.
export const seesColumnTable = (
  permissions: readonly string[],
  table: ColumnTable,
): boolean =>
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  holdsAny(permissions, columnTablePolicies[table].readWith);

// Whether permissions let a role see a column's links: none, or a table the role sees.
export const seesLinkedTable = (
  permissions: readonly string[],
  linkedTable: LinkedTable | null,
): boolean => linkedTable === null || seesColumnTable(permissions, linkedTable);

// Whether permissions let a role see an added column and its values: its own table, its class, and
// the table it links to, if any, so a column linking to another table is seen only by those who see
// both.
export const seesColumnOf = (
  permissions: readonly Permission[],
  column: {
    table: ColumnTable;
    dataClass: Tier;
    linkedTable: LinkedTable | null;
  },
): boolean =>
  seesColumnTable(permissions, column.table) &&
  seesClass(permissions, column.dataClass) &&
  seesLinkedTable(permissions, column.linkedTable);

// Whether a role may change the columns of a table that any one of these permissions edits.
export const editsColumnsWith = (
  permissions: readonly string[],
  editWith: readonly Permission[],
): boolean =>
  holdsAny(permissions, editWith) && permissions.includes(columnSight);

// Whether permissions let a role add, change and remove a table's columns.
export const editsColumnsOf = (
  permissions: readonly string[],
  table: ColumnTable,
): boolean =>
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  editsColumnsWith(permissions, columnTablePolicies[table].editWith);

// A General list drafted with the column that draws on it, and its choices, in order, approved with
// the column; offered only on the plan's tables, whose editors don't make lists on Lists.
export const newListSchema = z.object({
  name: z.string().trim().min(1).max(listLengths.name),
  choices: z
    .array(choiceRequestSchema.pick({ label: true, description: true }))
    .min(1)
    .max(mostChoicesAtOnce)
    .refine(
      (choices) =>
        new Set(choices.map(({ label }) => label.toLowerCase())).size ===
        choices.length,
      "A choice is in the list twice",
    ),
});

export type NewList = z.infer<typeof newListSchema>;

// A choice column names its list, or a new one, and takes its visibility from it; every other column
// names its visibility and no list, and takes one value, but for a link column, which names the
// table it links to, and may take several records.
export const fieldRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(personLengths.column),
    type: fieldTypeSchema.default("choice"),
    listId: z.uuid().optional(),
    newList: newListSchema.optional(),
    visibility: tierSchema.optional(),
    linkedTable: linkedTableSchema.optional(),
    multiple: z.boolean().default(false),
    required: z.boolean().default(false),
    unit: durationUnitSchema.optional(),
    calculation: calculationSchema.optional(),
  })
  .superRefine((request, context) => {
    const issue = (message: string) => {
      context.addIssue({ code: "custom", message });
    };
    if (request.type !== "record" && request.linkedTable !== undefined) {
      issue("Only a link column links to a table");
    }
    if (request.type === "choice") {
      if (request.listId === undefined && request.newList === undefined) {
        issue("Choose a list");
      }
      if (request.listId !== undefined && request.newList !== undefined) {
        issue("Choose a list or a new one, not both");
      }
    } else {
      const { column, value } = heldAlone[request.type];
      if (request.visibility === undefined) issue("Choose a visibility");
      if (request.listId !== undefined || request.newList !== undefined) {
        issue(`${column} has no list`);
      }
      if (request.type === "record" && request.linkedTable === undefined) {
        issue("Choose a table");
      }
      if (request.multiple && request.type !== "record") {
        issue(`${column} holds one ${value}`);
      }
      if (request.required && !canBeRequired(request.type)) {
        issue(`${column} can't be required`);
      }
    }
    if (request.type === "duration" && request.unit === undefined) {
      issue("Choose a unit");
    }
    if (request.type !== "duration" && request.unit !== undefined) {
      issue("Only a Duration column has a unit");
    }
    if (!isCalculatedType(request.type)) {
      if (request.calculation !== undefined) {
        issue("Only a calculated column has a start");
      }
    } else if (request.calculation === undefined) {
      issue("Choose a start");
    } else {
      const problem = calculationProblem(request.type, request.calculation);
      if (problem !== undefined) issue(problem);
    }
  })
  .transform((request) =>
    request.type === "choice" ? { ...request, visibility: undefined } : request,
  );

export type FieldRequest = z.infer<typeof fieldRequestSchema>;

// The change set a change was saved in, which undoing it names; null when nothing changed.
export const changeSetIdSchema = z.uuid().nullable();

export const savedSchema = z.object({ changeSetId: changeSetIdSchema });

export type Saved = z.infer<typeof savedSchema>;
