// SPDX-License-Identifier: Apache-2.0

// The view each account last showed on each page with a Views menu: the pages, the tables each
// shows, and the schemas of a last view as it is sent and received.

import { z } from "zod";
import type { GuardedPage } from "./page-access.ts";
import {
  type FixedViewTable,
  isFixedTable,
  planModeSchema,
  privateTableSchema,
  tableModeSchema,
  type ViewTable,
  viewTableSchema,
} from "./view-tables.ts";
import { strictDefinitionSchema } from "./views.ts";

export const fixedViewPageSchema = z.enum([
  "people",
  "features",
  "activities",
  "projects",
  "releases",
  "lists",
  "capacity",
  "org-chart",
  "accounts",
  "roles",
  "data-classes",
  "drafts",
]);

type FixedViewPage = z.infer<typeof fixedViewPageSchema>;

// A private page is named as its table is.
export const viewPageSchema = z.union([
  fixedViewPageSchema,
  privateTableSchema,
]);

export type ViewPage = z.infer<typeof viewPageSchema>;

// Every page with a Views menu is a page whose access is checked.
fixedViewPageSchema.options satisfies readonly GuardedPage[];

// The page each table is shown on; each tab of Projects, Releases and Capacity is a table of its own.
const fixedPages: Record<FixedViewTable, FixedViewPage> = {
  people: "people",
  features: "features",
  activities: "activities",
  projects: "projects",
  proposals: "projects",
  customers: "projects",
  milestones: "projects",
  releases: "releases",
  cycles: "releases",
  "release-streams": "releases",
  lists: "lists",
  "feature-assignments": "capacity",
  capacity: "capacity",
  "org-chart": "org-chart",
  accounts: "accounts",
  roles: "roles",
  "data-classes": "data-classes",
  drafts: "drafts",
};

export const viewPageOf = (table: ViewTable): ViewPage =>
  // The table is always one of the fixed tables.
  // eslint-disable-next-line security/detect-object-injection
  isFixedTable(table) ? fixedPages[table] : table;

// The table a page shows first, before a tab is chosen.
const firstTables: Record<FixedViewPage, FixedViewTable> = {
  people: "people",
  features: "features",
  activities: "activities",
  projects: "projects",
  releases: "releases",
  lists: "lists",
  capacity: "feature-assignments",
  "org-chart": "org-chart",
  accounts: "accounts",
  roles: "roles",
  "data-classes": "data-classes",
  drafts: "drafts",
};

const isFixedPage = (page: ViewPage): page is FixedViewPage =>
  fixedViewPageSchema.safeParse(page).success;

export const firstTableOf = (page: ViewPage): ViewTable =>
  // The page is always one of the fixed pages.
  // eslint-disable-next-line security/detect-object-injection
  isFixedPage(page) ? firstTables[page] : page;

// The modes a page shows its table in.
const lastViewModes: Partial<Record<FixedViewPage, z.ZodType<string>>> = {
  people: tableModeSchema,
  features: planModeSchema,
  activities: tableModeSchema,
  projects: tableModeSchema,
  accounts: tableModeSchema,
};

// The mode given, where the page has it. A private page shows a timeline while it has a Date column.
export const lastViewModeOf = (
  page: ViewPage,
  mode: string | null | undefined,
): string | undefined =>
  // The page is always one of the fixed pages.
  // eslint-disable-next-line security/detect-object-injection
  (isFixedPage(page) ? lastViewModes[page] : tableModeSchema)?.safeParse(mode)
    .data;

// The longest mode any page has, checked against the page's own modes by the server.
const modeLength = 20;

// The last view as the page sends it, which must fit as a whole.
export const lastViewRequestSchema = z.object({
  table: viewTableSchema,
  definition: strictDefinitionSchema,
  view: z.uuid().optional(),
  mode: z.string().max(modeLength).optional(),
});

export type LastViewRequest = z.infer<typeof lastViewRequestSchema>;

// The last view as the page receives it, without what the reader's role can no longer see.
export const lastViewSchema = z.object({
  table: viewTableSchema,
  definition: strictDefinitionSchema,
  view: z.uuid().optional(),
  mode: z.string().optional(),
});

export type LastView = z.infer<typeof lastViewSchema>;

// Each page's last view, for the pages whose last view the reader is sent.
export const lastViewsSchema = z.partialRecord(viewPageSchema, lastViewSchema);

export type LastViews = Partial<Record<ViewPage, LastView>>;
