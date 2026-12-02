// SPDX-License-Identifier: Apache-2.0

// What differs between the tables that keep saved views: who opens the table's page, and so sees
// and saves its views; the classes of its columns; and the groupings that need data
// of a class beyond their column. Every table must be described, which the compiler checks.

import type { Reader } from "@fathom/db";
import {
  capacityModeNeeds,
  type ClassifiedView,
  type ColumnTable,
  type PageNeeds,
  pageNeeds,
  type ViewTable,
} from "@fathom/shared";
import { columnsWithAdded } from "./added-columns.ts";
import { type ClassedColumn, columnClasses, readColumns } from "./values.ts";
import {
  addedFields,
  columnTier,
  draftedField,
  readColumnsState,
} from "./column-state.ts";
import type { Recorded } from "./draft-records.ts";

// The People columns a viewer sees only in drafts, their own unpublished ones included, by key.
async function draftedColumns(
  reader: Reader,
  viewer: string,
): Promise<[string, ClassedColumn][]> {
  const state = await readColumnsState(reader, viewer);
  return addedFields(state).map((id) => {
    // A column drafted to be added is always as its draft makes it.
    const field = draftedField(state, id) as Recorded;
    return [
      id,
      {
        name: String(field.name),
        tier: columnTier(state, field),
        table: "people",
        linkedTable: (field.linkedTable as string | null | undefined) ?? null,
      },
    ];
  });
}

// A table's columns as its views are checked against: those of each class, by key, and whether a
// key not among them is a General column of the table's own, as on tables whose columns are all
// General, which their pages check. A table any of whose columns may be given a class beyond
// General lists every column instead, so a view on one is checked, and a table whose columns may
// link to another table lists its added columns, with the table each links to. Columns published
// as drafted to be added are listed too, since a view may already use them.
export interface ViewColumns {
  classed: ReadonlyMap<string, ClassedColumn>;
  open: boolean;
}

export interface ViewTableRules {
  opens: PageNeeds;
  // With the columns the viewer sees in drafts too.
  columns(reader: Reader, viewer: string): Promise<ViewColumns>;
  // Groupings whose headings show data of a class beyond their column, with how they are named.
  groupingNeeds?: ReadonlyMap<string, { view: ClassifiedView; name: string }>;
}

const allGeneral = () =>
  Promise.resolve<ViewColumns>({ classed: new Map(), open: true });

const byManager = new Map([
  ["manager", { view: "groupingByManager" as const, name: "Manager" }],
]);

const generalTable = (opens: PageNeeds): ViewTableRules => ({
  opens,
  columns: allGeneral,
});

// A table of the plan whose added columns are General, but may link to People, which some of its
// readers don't see.
const linkingTable = (
  opens: PageNeeds,
  table: Exclude<ColumnTable, "people">,
): ViewTableRules => ({
  opens,
  columns: async (reader) => ({
    classed: new Map(
      (await columnsWithAdded(reader, undefined, false, table)).map(
        (column) => [
          column.id,
          {
            name: column.name,
            tier: column.tier,
            table,
            linkedTable: column.linkedTable,
          },
        ],
      ),
    ),
    open: true,
  }),
});

export const viewTables: Record<ViewTable, ViewTableRules> = {
  people: {
    opens: pageNeeds.people,
    columns: async (reader, viewer) => ({
      classed: new Map([
        ...columnClasses(await readColumns(reader)),
        ...(await draftedColumns(reader, viewer)),
      ]),
      open: false,
    }),
  },
  features: linkingTable(pageNeeds.features, "features"),
  activities: linkingTable(pageNeeds.activities, "activities"),
  projects: generalTable(pageNeeds.projects),
  proposals: generalTable(pageNeeds.projects),
  customers: generalTable(pageNeeds.projects),
  milestones: generalTable(pageNeeds.projects),
  releases: generalTable(pageNeeds.releases),
  cycles: generalTable(pageNeeds.releases),
  "release-streams": generalTable(pageNeeds.releases),
  lists: generalTable(pageNeeds.lists),
  // Capacity's tabs, each a table of its own but Settings, which keeps no view.
  "feature-assignments": {
    ...generalTable([capacityModeNeeds["feature-teams"]]),
    groupingNeeds: byManager,
  },
  capacity: {
    ...generalTable([capacityModeNeeds.allocations]),
    groupingNeeds: byManager,
  },
  "org-chart": generalTable(pageNeeds["org-chart"]),
  accounts: generalTable(pageNeeds.accounts),
  roles: generalTable(pageNeeds.roles),
  "data-classes": generalTable(pageNeeds["data-classes"]),
  drafts: generalTable(pageNeeds.drafts),
};
