// SPDX-License-Identifier: Apache-2.0

// Customers, projects with their milestones, and proposals, as records of the plan.

import { type ActivityRequest, activitySchema } from "./activities.ts";
import { z } from "zod";
import { daySchema } from "./days.ts";
import { effortHoursSchema } from "./effort.ts";
import {
  featureLengths,
  type FeatureRequest,
  featureSchema,
  valuedRecordShape,
} from "./features.ts";
import { plannedColumnValues } from "./column-values.ts";
import { listSchema, meaningSchema } from "./lists.ts";
import {
  draftsAtOnce,
  type RecordType,
  type Removable,
  withoutRemovals,
} from "./drafts.ts";
import { addressProblem, linkLengths, webAddress } from "./links.ts";
import { paletteColourSchema } from "./palette.ts";
import { teamSizeSettingsSchema } from "./planning-settings.ts";
import { unseenKeyKinds } from "./record-keys.ts";
import type { PlanTable, RecordTable } from "./column-tables.ts";
import { changeSetIdSchema, fieldSchema } from "./people.ts";
import {
  optionalText,
  picked,
  pickedIfNamed,
  recordName,
  recordNameLength,
} from "./record-fields.ts";

export const projectLengths = {
  name: recordNameLength,
  externalId: 40,
  removalReason: 200,
  // A customer's description is as long as a feature's, written the same way.
  customerDescription: featureLengths.description,
} as const;

// How drafts and decisions name each kind of record, in the server and the browser alike.
export const planIdNames = {
  project: "Project ID",
  proposal: "Proposal ID",
} as const;

// The plan's kinds of record whose columns those are.
export const planColumnKinds = [
  "customer",
  "project",
  "proposal",
  "milestone",
  "feature",
] as const;

// What a reader who doesn't see a project is told one is.
export const unseenProject = unseenKeyKinds.project;

export const projectSubjects = {
  customer: (customer: string) => `the customer ${customer}`,
  project: (project: string) => `the project ${project}`,
  milestone: (milestone: string, project: string) =>
    `the milestone ${milestone} of ${project}`,
  proposal: (proposal: string) => `the proposal ${proposal}`,
  feature: (feature: string) => `the feature ${feature}`,
  activity: (activity: string, owner: string) =>
    `the activity ${activity} of ${owner}`,
};

// What an activity is of in a decision, alike for every reader: its release, named by the caller, or
// only "a project", since the project's name is kept from readers who don't see projects.
export const activityOwnerSubject = (
  {
    projectId,
    releaseId,
  }: { projectId: string | null; releaseId: string | null },
  releaseCalled: (releaseId: string) => string,
): string =>
  projectId === null ? releaseCalled(String(releaseId)) : unseenProject;

// The first and last days of a project's milestones, and the day of its next customer delivery
// from today, each null when it has no such milestone.
export const projectDatesSchema = z.object({
  first: z.string().nullable(),
  last: z.string().nullable(),
  nextDelivery: z.string().nullable(),
});

export type ProjectDates = z.infer<typeof projectDatesSchema>;

export interface MilestoneDay {
  date: string;
  customerDelivery: boolean;
}

// The fields of a milestone a project's dates are worked out from.
export const milestoneDayFields: readonly (keyof MilestoneDay)[] = [
  "date",
  "customerDelivery",
];

// A project's dates, from its milestones, as of today.
export function projectDates(
  milestones: readonly MilestoneDay[],
  today: string,
): ProjectDates {
  const days = milestones.map(({ date }) => date).sort();
  const deliveries = milestones
    .filter(({ customerDelivery, date }) => customerDelivery && date >= today)
    .map(({ date }) => date)
    .sort();
  return {
    first: days.at(0) ?? null,
    last: days.at(-1) ?? null,
    nextDelivery: deliveries.at(0) ?? null,
  };
}

export const sameDates = (first: ProjectDates, second: ProjectDates) =>
  first.first === second.first &&
  first.last === second.last &&
  first.nextDelivery === second.nextDelivery;

// The keys of a customer's own fields, in the order its table shows them.
export const customerColumnKeys = ["name", "description", "note"] as const;

export const customerSchema = z.object({
  ...valuedRecordShape,
  name: z.string(),
  description: z.string().nullable(),
  note: z.string().nullable(),
});

export type Customer = z.infer<typeof customerSchema>;

// The keys of a milestone's own fields, in the order its table shows them.
export const milestoneColumnKeys = [
  "name",
  "projectId",
  "date",
  "customerDelivery",
] as const;

export const milestoneSchema = z.object({
  ...valuedRecordShape,
  projectId: z.string(),
  name: z.string(),
  date: z.string(),
  customerDelivery: z.boolean(),
});

export type Milestone = z.infer<typeof milestoneSchema>;

// The keys of a project's own fields, in the order its table shows them.
export const projectColumnKeys = [
  "name",
  "externalId",
  "ownerId",
  "customerIds",
  "proposalIds",
  "featureIds",
] as const;

// A project as its draft makes it, with its milestones, by day, each as its draft makes it, and its
// dates from them; where drafts of its milestones change its dates, its live dates beside.
export const projectSchema = z.object({
  ...valuedRecordShape,
  name: z.string(),
  // The Project ID, or null when it has none.
  externalId: z.string().nullable(),
  // The person who owns it, or null.
  ownerId: z.string().nullable(),
  customerIds: z.array(z.string()),
  proposalIds: z.array(z.string()),
  // The features it needs: its scope.
  featureIds: z.array(z.string()),
  milestones: z.array(milestoneSchema),
  dates: projectDatesSchema,
  liveDates: projectDatesSchema.optional(),
});

export type Project = z.infer<typeof projectSchema>;

// The keys of a proposal's own fields, in the order its table shows them.
export const proposalColumnKeys = [
  "name",
  "externalId",
  "link",
  "ownerId",
  "customerIds",
  "statusId",
  "featureIds",
  "estimateHours",
] as const;

export const proposalSchema = z.object({
  ...valuedRecordShape,
  name: z.string(),
  // The Proposal ID, or null when it has none.
  externalId: z.string().nullable(),
  // A web address, or null.
  link: z.string().nullable(),
  ownerId: z.string().nullable(),
  customerIds: z.array(z.string()),
  // A choice in the built-in proposal statuses list.
  statusId: z.string(),
  // The features it proposes.
  featureIds: z.array(z.string()),
  // The effort typed for it, in hours, or null for its features' total.
  estimateHours: z.number().nullable(),
  // The reason given for removing each feature from it, by feature, while that feature is not in it.
  removalReasons: z.record(z.string(), z.string()),
});

export type Proposal = z.infer<typeof proposalSchema>;

// The columns added to a table of the plan, the order of its columns, and the lists those columns
// draw on, which everyone who sees the table is sent, though they may not see Lists.
export const planColumnsSchema = z.object({
  fields: z.array(fieldSchema),
  order: z.array(z.string()),
  lists: z.array(listSchema),
});

export type PlanColumns = z.infer<typeof planColumnsSchema>;

// Every customer, project, proposal, feature and activity, the live ones by name, then those
// drafted to be added, in the order drafted, with the columns added to their tables and whether the
// user may change them: features and activities apart from the rest, since Edit Features is a
// permission of its own.
export const projectPlanSchema = z.object({
  customers: z.array(customerSchema),
  customerColumns: planColumnsSchema,
  projects: z.array(projectSchema),
  projectColumns: planColumnsSchema,
  milestoneColumns: planColumnsSchema,
  proposals: z.array(proposalSchema),
  proposalColumns: planColumnsSchema,
  features: z.array(featureSchema),
  featureColumns: planColumnsSchema,
  activities: z.array(activitySchema),
  activityColumns: planColumnsSchema,
  canEdit: z.boolean(),
  canEditFeatures: z.boolean(),
  canColourFeatures: z.boolean(),
});

export type ProjectPlan = z.infer<typeof projectPlanSchema>;

// Where the plan holds the columns added to each of its tables.
export const planColumnsOf = {
  features: "featureColumns",
  activities: "activityColumns",
  proposals: "proposalColumns",
  projects: "projectColumns",
  customers: "customerColumns",
  milestones: "milestoneColumns",
} as const satisfies Record<PlanTable, keyof ProjectPlan>;

// The kind of record each table other than People holds, which alone holds its added columns' values.
export const tableRecordKinds = {
  features: "feature",
  activities: "activity",
  proposals: "proposal",
  projects: "project",
  customers: "customer",
  milestones: "milestone",
  releases: "release",
  schedules: "release-stream",
} as const satisfies Record<RecordTable, RecordType>;

// The part of the plan holding the columns added to its tables.
export type PlanColumnsHeld = Pick<
  ProjectPlan,
  (typeof planColumnsOf)[PlanTable]
>;

const planColumnsKey = (table: PlanTable) =>
  // The table is typed as one of the fixed tables, so the key is always the plan's own.
  // eslint-disable-next-line security/detect-object-injection
  planColumnsOf[table];

// The columns added to one of the plan's tables.
export const planColumnsIn = (
  plan: PlanColumnsHeld,
  table: PlanTable,
): PlanColumns => plan[planColumnsKey(table)];

// The plan with the columns added to one of its tables replaced.
export const withPlanColumnsIn = <Plan extends PlanColumnsHeld>(
  plan: Plan,
  table: PlanTable,
  columns: PlanColumns,
): Plan => ({ ...plan, [planColumnsKey(table)]: columns });

// What a record of the plan can be given: people as owners, by name alone, those who have left
// retired, the proposal and feature statuses, in their lists' order, the feature statuses with their
// meanings, and the feature teams, so those who see the plan can choose them without seeing People,
// Lists, or the org chart.
const planChoiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  retired: z.boolean(),
});

export type PlanChoice = z.infer<typeof planChoiceSchema>;

export const planChoicesSchema = z.object({
  owners: z.array(planChoiceSchema),
  statuses: z.array(planChoiceSchema),
  featureStatuses: z.array(planChoiceSchema.extend({ meaning: meaningSchema })),
  priorities: z.array(planChoiceSchema),
  // Each size with its weight, how many of the list's S it is.
  sizes: z.array(planChoiceSchema.extend({ weight: z.number().nullable() })),
  risks: z.array(planChoiceSchema),
  featureTeams: z.array(
    planChoiceSchema.extend({ colour: paletteColourSchema.nullable() }),
  ),
  // What a team size is worked out from, sent only to a reader who sees the planning settings, since
  // a team size tells the hours and focus.
  teamSize: teamSizeSettingsSchema.optional(),
});

export type PlanChoices = z.infer<typeof planChoicesSchema>;

const externalId = optionalText(projectLengths.externalId);

// The reason for removing a feature from a proposal, given once a draft removes it, or null for none.
const removalReason = z
  .string()
  .trim()
  .max(projectLengths.removalReason)
  .nullable()
  .default(null)
  .transform((value) => (value === "" ? null : value));

// The note is checked by the server.
export const customerRequestSchema = z.object({
  name: recordName,
  description: optionalText(projectLengths.customerDescription),
  note: z.string().nullable().default(null),
  ...plannedColumnValues,
});

export type CustomerRequest = z.infer<typeof customerRequestSchema>;

export const projectRequestSchema = z.object({
  name: recordName,
  externalId,
  ownerId: z.uuid().nullable().default(null),
  customerIds: picked,
  proposalIds: picked,
  featureIds: picked,
  ...plannedColumnValues,
});

export type ProjectRequest = z.infer<typeof projectRequestSchema>;

export const milestoneRequestSchema = z.object({
  name: recordName,
  date: daySchema,
  customerDelivery: z.boolean().default(false),
  ...plannedColumnValues,
});

export type MilestoneRequest = z.infer<typeof milestoneRequestSchema>;

// A milestone added, with the project it is added to.
export const milestoneAddingSchema = milestoneRequestSchema.extend({
  projectId: z.uuid(),
});

export type MilestoneAdding = z.infer<typeof milestoneAddingSchema>;

// Records of one kind added at once, such as rows pasted into a table, saved all together or none.
export const addedRecordsSchema = <Request extends z.ZodType>(
  request: Request,
) => z.object({ records: z.array(request).min(1).max(draftsAtOnce) });

// What adding each kind of the plan's records asks for, one request a record.
export interface PlanAddingRequests {
  customer: CustomerRequest;
  project: ProjectRequest;
  proposal: ProposalRequest;
  feature: FeatureRequest;
  milestone: MilestoneAdding;
  activity: ActivityRequest;
}

// A change's answer, with the plan as the editor now sees it.
export const savedPlanSchema = z.object({
  plan: projectPlanSchema,
  changeSetId: changeSetIdSchema,
});

export type SavedPlan = z.infer<typeof savedPlanSchema>;

// What adding records answers, with the new records' identifiers in the order asked.
export const addedPlanSchema = savedPlanSchema.extend({
  ids: z.array(z.uuid()),
});

export type AddedPlan = z.infer<typeof addedPlanSchema>;

// A change's answer, without the plan where the change isn't to its records or it couldn't be read.
export const planAnswerSchema = savedPlanSchema.partial({ plan: true });

export type PlanAnswer = z.infer<typeof planAnswerSchema>;

// A web address, kept in the form webAddress gives it back, or null when empty.
const webLink = z
  .string()
  .trim()
  .nullable()
  .default(null)
  .transform((value, context) => {
    if (value === null || value === "") return null;
    const kept = webAddress(value);
    if (kept === null || kept.length > linkLengths.address) {
      context.addIssue({ code: "custom", message: addressProblem });
      return z.NEVER;
    }
    return kept;
  });

// A proposal added without a status starts in the first status offered.
export const proposalRequestSchema = z.object({
  name: recordName,
  externalId,
  link: webLink,
  ownerId: z.uuid().nullable().default(null),
  customerIds: picked,
  statusId: z.uuid().optional(),
  featureIds: picked,
  estimateHours: effortHoursSchema.nullable().default(null),
  ...plannedColumnValues,
});

export type ProposalRequest = z.infer<typeof proposalRequestSchema>;

// The projects that need a feature and the proposals that propose it, changed from the feature's
// side: each project or proposal it is added to or taken from gets a draft, and a kind not named
// is left as it is.
export const featureProjectsRequestSchema = z.object({
  projectIds: pickedIfNamed,
  proposalIds: pickedIfNamed,
});

export type FeatureProjectsRequest = z.infer<
  typeof featureProjectsRequestSchema
>;

// The reason for removing a feature from a proposal, changed while the removal is a draft.
export const removalReasonRequestSchema = z.object({ removalReason });

export type RemovalReasonRequest = z.infer<typeof removalReasonRequestSchema>;

// The reasons a proposal keeps, by feature, from a value as stored, or none for anything else.
export const removalReasonsIn = (value: unknown): Record<string, string> =>
  z.record(z.string(), z.string()).catch({}).parse(value);

// The reasons a proposal keeps once it proposes the features given rather than those it had: a
// feature removed now starts with no reason, given afterwards, and a feature it proposes keeps none.
export function removalReasonsAfter(
  reasons: Readonly<Record<string, string>>,
  had: readonly string[],
  featureIds: readonly string[],
): Record<string, string> {
  const taken = had.filter((id) => !featureIds.includes(id));
  return Object.fromEntries(
    Object.entries(reasons).filter(
      ([id]) => !taken.includes(id) && !featureIds.includes(id),
    ),
  );
}

// The reasons a proposal keeps once the reason for removing one feature from it is changed.
export function withRemovalReason(
  reasons: Readonly<Record<string, string>>,
  featureId: string,
  reason: string | null,
): Record<string, string> {
  const others = Object.entries(reasons).filter(([id]) => id !== featureId);
  return Object.fromEntries(
    reason === null ? others : [...others, [featureId, reason]],
  );
}

// A feature a project or proposal was given or had removed, as approved, newest first, named as
// the history last named it.
export const scopeChangeSchema = z.object({
  featureId: z.string(),
  name: z.string().nullable(),
  added: z.boolean(),
  at: z.iso.datetime({ offset: true }),
  // The reason given for removing it from a proposal, or null.
  reason: z.string().nullable(),
});

export type ScopeChange = z.infer<typeof scopeChangeSchema>;

// When a feature was last drafted to be given to or removed from the record, by a draft others see
// or the reader's own private change, which dates the row of a draft still waiting.
const scopeDraftedSchema = z.object({
  featureId: z.string(),
  added: z.boolean(),
  at: z.iso.datetime({ offset: true }),
});

export const scopeHistorySchema = z.object({
  changes: z.array(scopeChangeSchema),
  drafted: z.array(scopeDraftedSchema).default([]),
});

export type ScopeHistory = z.infer<typeof scopeHistorySchema>;

export type ScopeDrafted = ScopeHistory["drafted"][number];

// The kinds of record that name features, each by the request's field of its records.
export const featureNamerKeys = {
  project: "projectIds",
  proposal: "proposalIds",
} as const satisfies Record<string, keyof FeatureProjectsRequest>;

// The records among those given that name one record through one of their link columns, each a
// list of identifiers, such as the projects naming a customer through their Customers, in the order
// given. The records are taken as given, so drafts link and unlink as the records given show them.
export const namedBy = <
  Link extends string,
  Rec extends Readonly<Record<Link, readonly string[]>>,
>(
  records: readonly Rec[],
  link: Link,
  id: string,
): Rec[] =>
  records.filter((record) =>
    // The link is always one of the record's own fields.
    // eslint-disable-next-line security/detect-object-injection
    record[link].includes(id),
  );

// A project or proposal, as it names customers and features.
interface CustomerNamer {
  customerIds: readonly string[];
  featureIds: readonly string[];
}

// A feature, as it names customers itself.
interface CustomerFeature {
  id: string;
  customerIds: readonly string[];
}

// What links customers to the rest of the plan.
export interface CustomerLinks<
  Project extends CustomerNamer = CustomerNamer,
  Proposal extends CustomerNamer = CustomerNamer,
  Feature extends CustomerFeature = CustomerFeature,
> {
  projects: readonly Project[];
  proposals: readonly Proposal[];
  features: readonly Feature[];
}

// The records naming a customer: its projects, its proposals and the features naming it directly.
export const customerNamers = <
  Project extends CustomerNamer,
  Proposal extends CustomerNamer,
  Feature extends CustomerFeature,
>(
  { projects, proposals, features }: CustomerLinks<Project, Proposal, Feature>,
  customerId: string,
) => ({
  projects: namedBy(projects, "customerIds", customerId),
  proposals: namedBy(proposals, "customerIds", customerId),
  features: namedBy(features, "customerIds", customerId),
});

// Every feature a customer is getting or asking for, in the order given: those naming it, those its
// projects need and those its proposals propose, each once.
export function customerFeatures<Feature extends CustomerFeature>(
  links: CustomerLinks<CustomerNamer, CustomerNamer, Feature>,
  customerId: string,
): Feature[] {
  const { projects, proposals, features } = customerNamers(links, customerId);
  const ids = new Set([
    ...features.map(({ id }) => id),
    ...[...projects, ...proposals].flatMap(({ featureIds }) => featureIds),
  ]);
  return links.features.filter(({ id }) => ids.has(id));
}

// One kind of record that names others, and the ids each record of it names.
interface Naming<Namer> {
  records: readonly Namer[];
  names: (namer: Namer) => readonly (string | null)[];
}

// The records naming a record, kind by kind in the order given, as the server refuses its removal
// while any does. Records drafted to be removed name it no more, unless the removal was rejected.
function keptBy<Namer extends Removable>(
  id: string,
  namings: readonly Naming<Namer>[],
): Namer[] {
  return namings.flatMap(({ records, names }) =>
    withoutRemovals(records).filter((record) => names(record).includes(id)),
  );
}

// What keeps a customer from being removed: its projects, then its proposals, then the features
// naming it directly.
export function customerKeptBy<
  Project extends CustomerNamer & Removable,
  Proposal extends CustomerNamer & Removable,
  Feature extends CustomerFeature & Removable,
>(
  { projects, proposals, features }: CustomerLinks<Project, Proposal, Feature>,
  customerId: string,
): (Project | Proposal | Feature)[] {
  return keptBy<Project | Proposal | Feature>(customerId, [
    { records: projects, names: ({ customerIds }) => customerIds },
    { records: proposals, names: ({ customerIds }) => customerIds },
    { records: features, names: ({ customerIds }) => customerIds },
  ]);
}

// What keeps a proposal from being removed: the projects it became, or that name it.
export const proposalKeptBy = <
  Project extends { proposalIds: readonly string[] } & Removable,
>(
  { projects }: { projects: readonly Project[] },
  proposalId: string,
): Project[] =>
  keptBy(proposalId, [
    { records: projects, names: ({ proposalIds }) => proposalIds },
  ]);

// What keeps a feature from being removed: the projects needing it, then the proposals proposing
// it.
export const featureKeptBy = <
  Project extends { featureIds: readonly string[] } & Removable,
  Proposal extends { featureIds: readonly string[] } & Removable,
>(
  {
    projects,
    proposals,
  }: { projects: readonly Project[]; proposals: readonly Proposal[] },
  featureId: string,
): (Project | Proposal)[] =>
  keptBy<Project | Proposal>(featureId, [
    { records: projects, names: ({ featureIds }) => featureIds },
    { records: proposals, names: ({ featureIds }) => featureIds },
  ]);

// What keeps a project from being removed: the activities naming it. Its milestones are its own,
// and go with it.
export const projectKeptBy = <
  Activity extends { projectId: string | null } & Removable,
>(
  { activities }: { activities: readonly Activity[] },
  projectId: string,
): Activity[] =>
  keptBy(projectId, [
    { records: activities, names: ({ projectId: named }) => [named] },
  ]);

// What keeps a release from being removed: the activities naming it.
export const releaseKeptBy = <
  Activity extends { releaseId: string | null } & Removable,
>(
  { activities }: { activities: readonly Activity[] },
  releaseId: string,
): Activity[] =>
  keptBy(releaseId, [
    { records: activities, names: ({ releaseId: named }) => [named] },
  ]);
