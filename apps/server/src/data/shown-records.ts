// SPDX-License-Identifier: Apache-2.0

// The one read of a record that holds values, as the page that shows it reads it, so that whatever
// follows a record, such as a link, shows no more than its page does. Part of the data access layer.

import { type Database, privatePages, privateRows } from "@fathom/db";
import type {
  Activity,
  Customer,
  Feature,
  Milestone,
  Person,
  PrivateRow,
  Project,
  Proposal,
  Release,
  ReleaseStream,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import type { Actor } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import { seenPeople, seenPlan, seenStreams } from "./page-reads.ts";
import type { PlanRecords } from "./project-reads.ts";
import { mayRead, pageOut } from "./private-page-reads.ts";

// Each kind of record that holds values, with its row as its page shows it.
export interface ShownRows {
  feature: Feature;
  activity: Activity;
  project: Project;
  proposal: Proposal;
  customer: Customer;
  milestone: Milestone;
  release: Release;
  schedule: ReleaseStream;
  person: Person;
  hire: Person;
  row: PrivateRow;
}

export type ShownKind = keyof ShownRows;

type ShownReader<Kind extends ShownKind> = (
  database: Database,
  actor: Actor,
  id: string,
) => Promise<ShownRows[Kind] | undefined>;

// A page the reader may not open shows them nothing, as a record it leaves out does.
export async function unlessRefused<Read>(
  read: () => Promise<Read>,
): Promise<Read | undefined> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof ForbiddenError) return undefined;
    throw error;
  }
}

const withId = <Row extends { id: string }>(
  rows: readonly Row[],
  id: string,
): Row | undefined => rows.find((row) => row.id === id);

const inPlan =
  <Kind extends ShownKind>(
    rowsOf: (plan: PlanRecords) => readonly ShownRows[Kind][],
  ): ShownReader<Kind> =>
  async (database, actor, id) =>
    withId(rowsOf(await seenPlan(database, actor)), id);

const inStreams =
  <Kind extends ShownKind>(
    rowsOf: (streams: ReleaseStream[]) => readonly ShownRows[Kind][],
  ): ShownReader<Kind> =>
  async (database, actor, id) =>
    withId(rowsOf((await seenStreams(database, actor)).streams), id);

// People's rows hold planned hires beside people.
const onPeople =
  (hires: boolean) =>
  async (
    database: Database,
    actor: Actor,
    id: string,
  ): Promise<Person | undefined> => {
    const row = withId((await seenPeople(database, actor)).people, id);
    return row !== undefined && (row.kind === "planned-hire") === hires
      ? row
      : undefined;
  };

// A private page's row, found with its page in one query, so the page check alone decides before
// the page is read, and a row nobody made and one of another's page are answered alike.
const privateRow: ShownReader<"row"> = async (database, actor, id) =>
  database.transaction(
    async (transaction) => {
      const [found] = await transaction
        .select({ page: privatePages })
        .from(privateRows)
        .innerJoin(privatePages, eq(privatePages.id, privateRows.pageId))
        .where(eq(privateRows.id, id));
      if (found === undefined || !mayRead(actor, found.page)) return undefined;
      const { page } = await pageOut(transaction, actor, found.page);
      return withId(page.rows, id);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );

// How each kind's row is read, which the compiler checks names every kind.
const shownReaders: { [Kind in ShownKind]: ShownReader<Kind> } = {
  feature: inPlan((plan) => plan.features),
  activity: inPlan((plan) => plan.activities),
  project: inPlan((plan) => plan.projects),
  proposal: inPlan((plan) => plan.proposals),
  customer: inPlan((plan) => plan.customers),
  milestone: inPlan((plan) =>
    plan.projects.flatMap((project) => project.milestones),
  ),
  release: inStreams((streams) => streams.flatMap((stream) => stream.releases)),
  schedule: inStreams((streams) => streams),
  person: onPeople(false),
  hire: onPeople(true),
  row: privateRow,
};

// Whether a word names a kind of record that holds values, such as one in an address.
export const isShownKind = (kind: string): kind is ShownKind =>
  Object.hasOwn(shownReaders, kind);

// The record's row as the reader's page shows it, with its values and draft, or nothing where the
// page doesn't show it or the reader may not open the page.
export const shownRecord = async <Kind extends ShownKind>(
  database: Database,
  actor: Actor,
  kind: Kind,
  id: string,
): Promise<ShownRows[Kind] | undefined> =>
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  unlessRefused(async () => shownReaders[kind](database, actor, id));
