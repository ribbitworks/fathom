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
import { tierSchema } from "./access.ts";
import { daySchema, monthSchema } from "./days.ts";
import { featureTeamDraftSchema } from "./feature-teams.ts";
import { timelineChangeSchema } from "./timeline.ts";
import { columnTableSchema } from "./column-tables.ts";
import { draftActionSchema, draftShape, sharedDraftOf } from "./drafts.ts";
import { hiddenRowsShape } from "./hidden-rows.ts";
import { isPlainText, plainName, plainTextNeeded } from "./text.ts";
import {
  changedColumnValues,
  requestedColumnValues,
  heldColumnValuesSchema,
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
  type RecordTable,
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
// day ("date"), links to another table's records ("record"), files ("files"), a length ("duration"),
// an amount of work in hours ("effort"), a day, length, team size or end day worked out from others
// ("calculated_date", "calculated_duration", "calculated_team_size" and "calculated_end_date"), or
// a column of the records a Record column links to ("lookup"). A column's type never changes.
export const fieldTypeSchema = z.enum([
  "choice",
  "link",
  "note",
  "number",
  "flag",
  "text",
  "date",
  "record",
  "files",
  "duration",
  "effort",
  "calculated_date",
  "calculated_duration",
  "calculated_team_size",
  "calculated_end_date",
  "lookup",
]);

export type FieldType = z.infer<typeof fieldTypeSchema>;

// The tables a Record column may link to. Its table never changes.
export const linkedTableSchema = z.enum([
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
]);

export type LinkedTable = z.infer<typeof linkedTableSchema>;

const fieldLiveSchema = z
  .object({
    name: z.string(),
    listId: z.string().nullable(),
    visibility: tierSchema.nullable(),
    linkedTable: linkedTableSchema.nullable(),
    multiple: z.boolean(),
    required: z.boolean(),
    unit: durationUnitSchema.nullable(),
    calculation: calculationSchema.nullable(),
    lookupVia: z.string().nullable(),
    lookupShows: z.string().nullable(),
  })
  .partial();

// A column's draft: whether it adds, changes, or removes the column, the settings it changes, and
// their live values, which a draft that adds the column has none of.
export const fieldDraftSchema = z.object({
  action: draftActionSchema,
  changed: z.array(z.string()),
  live: fieldLiveSchema,
  shared: sharedDraftOf(fieldLiveSchema),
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
  // The Record column on the same table a lookup follows, and the column of its table it shows: a
  // built-in column's key or an added column's identifier; none for every other type.
  lookupVia: z.string().nullish(),
  lookupShows: z.string().nullish(),
  // Whether a People column keeps its values over time; none for one that doesn't.
  dated: z.boolean().optional(),
  // The table it is on, whose Approvers decide its drafts; one read without it is on People.
  table: columnTableSchema.optional(),
  draft: fieldDraftSchema.optional(),
});

export type Field = z.infer<typeof fieldSchema>;

// On today, for users who see planned values, the first value planned for a later day of each column
// changing over time that they see, in the maps the person's own values are in, and its day, by
// column. A column with a day but no value is emptied from then.
const comingColumnValues = {
  comingValues: heldColumnValuesSchema.optional(),
  comingValuesFrom: z.record(z.string(), day).optional(),
};

// A person's draft, as the user may see it: whether it adds, changes, or removes them, the columns
// it changes, by key, and their live values, which a draft that adds someone has none of. Columns
// the user may not see are left out, and so is a draft that changes only those. A rejected draft's
// reason is as sensitive as the most sensitive value in the draft, and is left out for users who
// may not see it.
const personLiveSchema = z.object({
  preferredName: z.string().optional(),
  employeeId: z.string().optional(),
  positionId: z.string().optional(),
  startDate: day.nullable().optional(),
  endDate: day.nullable().optional(),
  nextChange: day.nullable().optional(),
  managerId: z.string().nullable().optional(),
  managerFrom: day.nullable().optional(),
  comingManagerId: z.string().nullable().optional(),
  comingFrom: day.nullable().optional(),
  comingPositionId: z.string().nullable().optional(),
  comingPositionFrom: day.nullable().optional(),
  comingIsManager: z.boolean().nullable().optional(),
  comingIsManagerFrom: day.nullable().optional(),
  ...comingColumnValues,
  teamName: z.string().nullable().optional(),
  isManager: z.boolean().optional(),
  stateId: z.string().optional(),
  values: valuesSchema,
  ...shownColumnValues,
});

// The day each change from another day in a draft takes effect, by the key it changes, such as a
// Position from an earlier day; sent only where its change is.
const takesEffectSchema = z.record(z.string(), day).optional();

export const personDraftSchema = z.object({
  action: draftActionSchema,
  changed: z.array(z.string()),
  live: personLiveSchema,
  takesEffect: takesEffectSchema,
  shared: sharedDraftOf(personLiveSchema)
    .unwrap()
    .extend({ takesEffect: takesEffectSchema })
    .optional(),
  ...draftShape,
});

export type PersonDraft = z.infer<typeof personDraftSchema>;

// What a row of the People table is: a person, or a planned hire not yet filled.
export const rowKindSchema = z.enum(["person", "planned-hire"]);

export type RowKind = z.infer<typeof rowKindSchema>;

// A feature team a person or planned hire is on, as People names it: as its draft renames it, with
// the draft beside, which tells only the rename, as the team's own draft tells the reader of it.
export const personFeatureTeamSchema = z.object({
  id: z.string(),
  name: z.string(),
  colour: paletteColourSchema.nullable(),
  draft: featureTeamDraftSchema.optional(),
});

export type PersonFeatureTeam = z.infer<typeof personFeatureTeamSchema>;

// A planned hire's record on a feature team from a day: leading it, or from then not.
export const hireTeamRecordSchema = z.object({
  leading: z.boolean(),
  fromDate: daySchema,
});

// A feature team a planned hire leads today or later, with its records as its lead from today, which
// filling the hire carries to its person. The days are the hire's, which are General, and a lead's
// day another person takes over is left out for readers who don't see the days people lead teams.
export const hireTeamSchema = z.object({
  team: personFeatureTeamSchema,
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
  // The next day the person's timeline changes after the day shown, as their details' Timeline
  // section names it, sent to readers who see Planned values and start and end dates; null when none
  // is coming.
  nextChange: day.nullable().optional(),
  // The change of the person's draft that moves their Next change, and its day, for its dot's tip.
  nextChangeDrafted: z.object({ day, change: timelineChangeSchema }).optional(),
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
  // On today, for users who see future reorganizations, the first line planned for a later day: the
  // manager the person is to report to, null for none, from that day.
  comingManager: z
    .object({ id: z.string(), preferredName: z.string() })
    .nullable()
    .optional(),
  comingFrom: day.optional(),
  // On today, for users who see planned values, the first Position and Has reports planned for a
  // later day, from that day.
  comingPositionId: z.string().optional(),
  comingPositionFrom: day.optional(),
  comingIsManager: z.boolean().optional(),
  comingIsManagerFrom: day.optional(),
  ...comingColumnValues,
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
  // with featureTeams on today to users who see start and end dates.
  teamsCarried: z.array(hireTeamSchema).optional(),
  values: valuesSchema,
  ...shownColumnValues,
  // For a planned hire, who its draft fills it with, as a planned hire has it.
  filler: z.string().nullable().optional(),
  draft: personDraftSchema.optional(),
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
  // Today, how many people yet to start the user's role can't see.
  ...hiddenRowsShape,
  // Today, for users who see the hiring plan, the person each filled planned hire gave way to, by
  // hire, among the people sent, so a link to the hire names and opens them.
  hiresFilled: z.record(z.string(), z.string()).optional(),
});

// Whether someone has left by a day: their end date has passed.
export const leftBy = (
  person: { readonly endDate?: string | null | undefined },
  day: string,
): boolean => typeof person.endDate === "string" && person.endDate < day;

// The prefix of planned hires' temporary IDs, such as TBD-7, which no ID typed in starts with,
// ignoring letter case, so it never matches one.
export const temporaryIdPrefix = "TBD-";

export const temporaryIdRefusal = `An ID can't start with ${temporaryIdPrefix}, which temporary IDs use.`;

export const duplicateEmployeeId = "Someone already has that ID.";

export const endBeforeStart = "The end date can't be before the start date.";

// An ID in the ID column: a person's Employee ID or a planned hire's requisition.
export const recordIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(personLengths.employeeId)
  .refine(isPlainText, plainTextNeeded)
  .refine(
    (id) => !id.toLowerCase().startsWith(temporaryIdPrefix.toLowerCase()),
    temporaryIdRefusal,
  );

export const preferredNameSchema = plainName(personLengths.preferredName);

// A planned hire's name, any label that identifies it, or null for none.
export const hireNameSchema = preferredNameSchema.nullable();
const employeeId = recordIdSchema;
// An empty name removes it.
const teamName = z
  .string()
  .trim()
  .max(personLengths.teamName)
  .refine(isPlainText, plainTextNeeded)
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
  // The day a new Position or Has reports takes effect from, given only with it; today when not given.
  positionFrom: day.optional(),
  isManagerFrom: day.optional(),
  // The day each new value of a column that changes over time takes effect from, by column, given
  // only with the value; today for one not given.
  valuesFrom: z.record(z.uuid(), day).optional(),
  startDate: day.nullable().optional(),
  endDate: day.nullable().optional(),
  stateId: z.uuid().optional(),
  ...reporting,
  ...changedColumnValues,
});

export type PersonChange = z.infer<typeof personChangeSchema>;

// What a column of a type other than choice is called, what it holds, and whether it may hold
// several, or always does. An unticked box is a value, No, so a checkbox column is never required,
// and files are uploaded only once a record exists, so a files column isn't either.
interface HeldAlone {
  column: string;
  value: string;
  requirable: boolean;
  several?: "may" | "always";
  // Whether a People column of the type may keep its values over time: never one whose values
  // can't be kept by day, such as a note or files, nor one worked out from or following others.
  datable: boolean;
}

const heldAlone: Record<Exclude<FieldType, "choice">, HeldAlone> = {
  link: {
    column: "A web link column",
    value: "link",
    requirable: true,
    datable: true,
  },
  note: {
    column: "A note column",
    value: "note",
    requirable: true,
    datable: false,
  },
  number: {
    column: "A number column",
    value: "number",
    requirable: true,
    datable: true,
  },
  flag: {
    column: "A checkbox column",
    value: "box",
    requirable: false,
    datable: true,
  },
  text: {
    column: "A text column",
    value: "text",
    requirable: true,
    datable: true,
  },
  date: {
    column: "A date column",
    value: "date",
    requirable: true,
    datable: true,
  },
  record: {
    column: "A link column",
    value: "record",
    requirable: true,
    several: "may",
    datable: true,
  },
  files: {
    column: "A files column",
    value: "file",
    requirable: false,
    several: "always",
    datable: false,
  },
  duration: {
    column: "A duration column",
    value: "length",
    requirable: true,
    datable: true,
  },
  effort: {
    column: "An effort column",
    value: "amount",
    requirable: true,
    datable: true,
  },
  calculated_date: {
    column: "A calculated date column",
    value: "date",
    requirable: false,
    datable: false,
  },
  calculated_duration: {
    column: "A calculated duration column",
    value: "length",
    requirable: false,
    datable: false,
  },
  calculated_team_size: {
    column: "A calculated team size column",
    value: "number",
    requirable: false,
    datable: false,
  },
  calculated_end_date: {
    column: "A calculated end date column",
    value: "date",
    requirable: false,
    datable: false,
  },
  lookup: {
    column: "A lookup column",
    value: "value",
    requirable: false,
    datable: false,
  },
};

// Whether a column of the type can be one that must be filled in.
export const canBeRequired = (type: FieldType): boolean =>
  // The type is always one of the fixed types.
  // eslint-disable-next-line security/detect-object-injection
  type === "choice" || heldAlone[type].requirable;

// Whether a People column of the type may change over time.
export const canChangeOverTime = (type: FieldType): boolean =>
  // The type is always one of the fixed types.
  // eslint-disable-next-line security/detect-object-injection
  type === "choice" || heldAlone[type].datable;

// Whether a column of the type holds a day, as a team size or end date may start or end on.
export const holdsDays = (type: FieldType): boolean =>
  // eslint-disable-next-line security/detect-object-injection -- one of the fixed types
  type !== "choice" && heldAlone[type].value === "date";

const comingValuePrefix = "comingValue:";
const comingDayPrefix = "comingValueFrom:";

// The fields a column's coming value and its day are sent in.
export const comingValueField = (fieldId: string) =>
  `${comingValuePrefix}${fieldId}`;
export const comingDayField = (fieldId: string) =>
  `${comingDayPrefix}${fieldId}`;

// The column a coming value's field or its day's field is for, or null for any other field.
export const columnOfComing = (field: string): string | null =>
  field.startsWith(comingDayPrefix)
    ? field.slice(comingDayPrefix.length)
    : field.startsWith(comingValuePrefix)
      ? field.slice(comingValuePrefix.length)
      : null;

// The fields a column's refusals name, so the column dialog shows each under its own: a name another
// column has, and a new list's name another list has.
export const columnNameField = "name";
export const newListNameField = "newList.name";

// A General list drafted with the column that draws on it, and its choices, in order, approved with
// the column; offered only on the plan's tables, whose editors don't make lists on Lists.
export const newListSchema = z.object({
  name: plainName(listLengths.name),
  choices: z
    .array(choiceRequestSchema.pick({ label: true, description: true }))
    .min(1)
    .max(mostChoicesAtOnce)
    .refine(
      (choices) =>
        new Set(choices.map(({ label }) => label.toLowerCase())).size ===
        choices.length,
      "A choice is in the list twice.",
    ),
});

export type NewList = z.infer<typeof newListSchema>;

// A choice column names its list, or a new one, and takes its visibility from it; every other column
// names its visibility and no list, and takes one value, but for a link column, which names the
// table it links to, and may take several records, and a files column, which always takes several.
// Longer than any built-in column's key or an added column's identifier.
const lookupShowsLength = 64;

export const fieldRequestSchema = z
  .object({
    name: plainName(personLengths.column),
    type: fieldTypeSchema.default("choice"),
    listId: z.uuid().optional(),
    newList: newListSchema.optional(),
    visibility: tierSchema.optional(),
    linkedTable: linkedTableSchema.optional(),
    multiple: z.boolean().default(false),
    required: z.boolean().default(false),
    unit: durationUnitSchema.optional(),
    calculation: calculationSchema.optional(),
    lookupVia: z.uuid().optional(),
    lookupShows: z.string().trim().min(1).max(lookupShowsLength).optional(),
    // Whether the column keeps its values over time, set only when it is added.
    dated: z.boolean().optional(),
  })
  .superRefine((request, context) => {
    const issue = (message: string) => {
      context.addIssue({ code: "custom", message });
    };
    if (request.type !== "record" && request.linkedTable !== undefined) {
      issue("Only a Record column links to a table.");
    }
    if (request.type === "choice") {
      if (request.listId === undefined && request.newList === undefined) {
        issue("Choose a list.");
      }
      if (request.listId !== undefined && request.newList !== undefined) {
        issue("Choose a list or a new one, not both.");
      }
    } else {
      const { column, value, several } = heldAlone[request.type];
      if (request.visibility === undefined) issue("Choose a visibility.");
      if (request.listId !== undefined || request.newList !== undefined) {
        issue(`${column} has no list.`);
      }
      if (request.type === "record" && request.linkedTable === undefined) {
        issue("Choose a table.");
      }
      if (request.multiple && several === undefined) {
        issue(`${column} holds one ${value}.`);
      }
      if (request.required && !canBeRequired(request.type)) {
        issue(`${column} can't be required.`);
      }
    }
    if (request.type === "duration" && request.unit === undefined) {
      issue("Choose a unit.");
    }
    if (request.type !== "duration" && request.unit !== undefined) {
      issue("Only a Duration column has a unit.");
    }
    if (request.type === "lookup") {
      if (request.lookupVia === undefined) issue("Choose a Record column.");
      if (request.lookupShows === undefined) issue("Choose a column to show.");
    } else if (
      request.lookupVia !== undefined ||
      request.lookupShows !== undefined
    ) {
      issue("Only a lookup column uses a Record column.");
    }
    if (request.dated === true && !canChangeOverTime(request.type)) {
      issue("This type can't change over time.");
    }
    if (!isCalculatedType(request.type)) {
      if (request.calculation !== undefined) {
        issue("Only a calculated column has a start.");
      }
    } else if (request.calculation === undefined) {
      issue("Choose a start.");
    } else {
      const problem = calculationProblem(request.type, request.calculation);
      if (problem !== undefined) issue(problem);
    }
  })
  .transform((request) => {
    if (request.type === "choice") return { ...request, visibility: undefined };
    return heldAlone[request.type].several === "always"
      ? { ...request, multiple: true }
      : request;
  });

export type FieldRequest = z.infer<typeof fieldRequestSchema>;

// The change set a change was saved in, which undoing it names; null when nothing changed.
export const changeSetIdSchema = z.uuid().nullable();

export const savedSchema = z.object({ changeSetId: changeSetIdSchema });

export type Saved = z.infer<typeof savedSchema>;
