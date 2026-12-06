// SPDX-License-Identifier: Apache-2.0

// The read of records that hold values, one or every one of a kind, as the page that shows them
// reads them, so that whatever follows a record, such as a link, shows no more than its page does.
// Part of the data access layer.

import { type Database, privatePages, privateRows } from "@fathom/db";
import type {
  Activity,
  FileRecordKind,
  Customer,
  Feature,
  Milestone,
  PageRecordKind,
  Person,
  PrivateRow,
  Project,
  Proposal,
  Release,
  ReleaseStream,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Actor } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import { seenPeople, seenPlan, seenStreams } from "./page-reads.ts";
import type { PlanRecords } from "./project-reads.ts";
import type { StreamRecords } from "./releases.ts";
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

export type ShownKind = FileRecordKind;

type ShownReader<Kind extends ShownKind> = (
  database: Database,
  actor: Actor,
  id: string,
) => Promise<ShownRows[Kind] | undefined>;

// The pages read for one request, each read once however many of its kinds are asked for.
export interface PageReads {
  plan?: Promise<PlanRecords>;
  streams?: Promise<StreamRecords>;
  people?: Promise<readonly Person[]>;
}

type PageReader<Kind extends PageRecordKind> = (
  database: Database,
  actor: Actor,
  reads: PageReads,
) => Promise<readonly ShownRows[Kind][]>;

// Whether text could be a record's ID, so anything else is answered as missing unread.
export const isId = (value: string): boolean =>
  z.uuid().safeParse(value).success;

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
  <Kind extends PageRecordKind>(
    rowsOf: (plan: PlanRecords) => readonly ShownRows[Kind][],
  ): PageReader<Kind> =>
  async (database, actor, reads) =>
    rowsOf(await (reads.plan ??= seenPlan(database, actor)));

const inStreams =
  <Kind extends PageRecordKind>(
    rowsOf: (streams: ReleaseStream[]) => readonly ShownRows[Kind][],
  ): PageReader<Kind> =>
  async (database, actor, reads) =>
    rowsOf((await (reads.streams ??= seenStreams(database, actor))).streams);

// People's rows hold planned hires beside people.
const onPeople =
  (hires: boolean) =>
  async (
    database: Database,
    actor: Actor,
    reads: PageReads,
  ): Promise<readonly Person[]> =>
    (
      await (reads.people ??= seenPeople(database, actor).then(
        ({ people }) => people,
      ))
    ).filter((row) => (row.kind === "planned-hire") === hires);

// How each kind's rows are read, which the compiler checks names every kind.
const pageReaders: { [Kind in PageRecordKind]: PageReader<Kind> } = {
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
};

// The rows of a kind as the reader's page shows them, or none where the reader may not open it.
export const shownRows = async <Kind extends PageRecordKind>(
  database: Database,
  actor: Actor,
  kind: Kind,
  reads: PageReads = {},
): Promise<readonly ShownRows[Kind][]> =>
  (await unlessRefused(async () =>
    // The kind is always one of the fixed kinds.
    // eslint-disable-next-line security/detect-object-injection
    pageReaders[kind](database, actor, reads),
  )) ?? [];

// The IDs of every record of a kind the reader's page shows, read once.
export const shownRecords = async (
  database: Database,
  actor: Actor,
  kind: PageRecordKind,
  reads: PageReads = {},
): Promise<ReadonlySet<string>> =>
  new Set((await shownRows(database, actor, kind, reads)).map((row) => row.id));

const onPage =
  <Kind extends PageRecordKind>(kind: Kind): ShownReader<Kind> =>
  async (database, actor, id) =>
    withId(await shownRows(database, actor, kind), id);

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

// How one record of each kind is read: a private page's row with its page alone.
const shownReaders: { [Kind in ShownKind]: ShownReader<Kind> } = {
  feature: onPage("feature"),
  activity: onPage("activity"),
  project: onPage("project"),
  proposal: onPage("proposal"),
  customer: onPage("customer"),
  milestone: onPage("milestone"),
  release: onPage("release"),
  schedule: onPage("schedule"),
  person: onPage("person"),
  hire: onPage("hire"),
  row: privateRow,
};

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
