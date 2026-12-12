// SPDX-License-Identifier: Apache-2.0

// Tests of who reads a record's discussion, against a migrated PostgreSQL server: each role's
// answer matches its page, with and without reading the pages.

import {
  createDatabase,
  customers,
  drafts,
  features,
  insertPeople,
  milestones,
  plannedHires,
  privateChanges,
  projects,
  proposals,
  releases,
} from "@fathom/db";
import {
  pageRecordKinds,
  type Permission,
  readsDiscussionsOf,
  startingRoles,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { actorWith, noAccount } from "./access.ts";
import { readDataClasses } from "./data/data-classes.ts";
import {
  discussionReader,
  requireDiscussion,
  type Subject,
} from "./data/discussion-access.ts";
import { readersOf } from "./data/mention-readers.ts";
import { shownRecords } from "./data/shown-records.ts";
import { builtInChoice, testPosition, unique } from "./test-app.ts";
import {
  caseOf,
  closeDiscussionTests,
  draftedCustomer,
  startDiscussionTests,
  test,
} from "./test-discussions.ts";

beforeAll(startDiscussionTests);

afterAll(closeDiscussionTests);

// Accounts that see the plan's features, and their discussions.
const featureReader = async () => test.signedIn("product-manager");

describe("who reads a record", () => {
  // Every starting role, and roles opening one page, both or none.
  const permissionSets: (readonly Permission[])[] = [
    ...Object.values(startingRoles).map(({ permissions }) => permissions),
    [],
    ["plan:view"],
    ["features:view"],
    ["plan:view", "features:view"],
    ["people:view"],
    ["configuration:view"],
  ];

  // Live records a page might be tempted to leave out: a customer drafted to be removed, a project
  // owned by someone who has left and a proposal by someone not yet started, both hidden from some
  // roles, and a cancelled feature. Those people too, planned hires filled by each and by someone
  // started, a feature's milestone, one drafted to move to a feature, and a drafted release.
  async function awkwardRecords(cookie: string): Promise<Subject[]> {
    const [leaver, starter] = [randomUUID(), randomUUID()];
    await insertPeople(test.connection, [
      {
        id: leaver,
        preferredName: unique("Fictional Leaver"),
        employeeId: unique("E-LEFT"),
        positionId: testPosition,
        startDate: "2019-01-01",
        endDate: "2020-01-01",
      },
      {
        id: starter,
        preferredName: unique("Fictional Starter"),
        employeeId: unique("E-SOON"),
        positionId: testPosition,
        startDate: "2099-01-01",
      },
    ]);
    const ids = {
      customer: randomUUID(),
      project: randomUUID(),
      proposal: randomUUID(),
      feature: randomUUID(),
    };
    await test.connection
      .insert(customers)
      .values({ id: ids.customer, name: unique("Fictional Customer") });
    const removing = await test.request(
      cookie,
      "DELETE",
      `/api/customers/${ids.customer}`,
      undefined,
      { publish: false },
    );
    expect(removing.statusCode).toBe(200);
    await test.connection.insert(projects).values({
      id: ids.project,
      name: unique("Fictional Project"),
      ownerId: leaver,
    });
    await test.connection.insert(proposals).values({
      id: ids.proposal,
      name: unique("Fictional Proposal"),
      ownerId: starter,
      statusId: await builtInChoice(test.connection, "proposal-statuses"),
    });
    await test.connection.insert(features).values({
      id: ids.feature,
      name: unique("Fictional Feature"),
      statusId: await builtInChoice(
        test.connection,
        "feature-statuses",
        "cancelled",
      ),
    });
    const stateId = await builtInChoice(
      test.connection,
      "hiring-states",
      "open",
    );
    const hires = [leaver, starter, caseOf("person").id].map((filledBy) => ({
      id: randomUUID(),
      name: unique("Fictional Hire"),
      requisition: unique("REQ-FILLED"),
      positionId: testPosition,
      stateId,
      filledBy,
    }));
    await test.connection.insert(plannedHires).values(hires);
    const [ofFeature, moving] = [randomUUID(), randomUUID()];
    await test.connection.insert(milestones).values([
      {
        id: ofFeature,
        featureId: ids.feature,
        name: unique("Fictional Milestone"),
        date: "2027-03-01",
      },
      {
        id: moving,
        projectId: ids.project,
        name: unique("Fictional Milestone"),
        date: "2027-03-01",
      },
    ]);
    const release = randomUUID();
    await test.connection.insert(releases).values({
      id: release,
      streamId: caseOf("schedule").id,
      name: unique("Fictional Release"),
      firstCycle: "2027-01-01",
      lastCycle: "2027-01-01",
    });
    await test.connection.insert(drafts).values([
      {
        recordType: "milestone",
        recordId: moving,
        action: "changed",
        fields: { projectId: null, featureId: ids.feature },
      },
      {
        recordType: "release",
        recordId: release,
        action: "changed",
        fields: { name: unique("Fictional Release") },
      },
    ]);
    return [
      ...Object.entries(ids).map(([kind, id]) => ({
        kind: kind as Subject["kind"],
        id,
      })),
      { kind: "person", id: leaver },
      { kind: "person", id: starter },
      ...hires.map(({ id }) => ({ kind: "hire" as const, id })),
      { kind: "milestone", id: ofFeature },
      { kind: "milestone", id: moving },
      { kind: "release", id: release },
    ];
  }

  it("answers each role as its page does, for live, awkward, missing, draft-only and malformed records", async () => {
    // Given each kind's live record, awkward live records, one missing, as a deleted one is,
    // and a customer only drafted
    const writer = await featureReader();
    const drafted = await draftedCustomer(writer.cookie);
    const subjects: Subject[] = [
      ...pageRecordKinds.flatMap((kind) => [
        { kind, id: caseOf(kind).id },
        { kind, id: randomUUID() },
      ]),
      ...(await awkwardRecords(writer.cookie)),
      { kind: "customer", id: drafted.id },
      { kind: "feature", id: "fictional-not-an-id" },
    ];
    const dataClasses = await readDataClasses(test.connection);

    // Then each role reads it exactly where its page shows it, each role's pages read once
    const pagesOf = permissionSets.map((permissions) => ({
      actor: actorWith(noAccount, permissions, null, dataClasses),
      reads: {},
    }));
    for (const subject of subjects) {
      // Asked about no account, so only the roles below are read.
      const readers = await readersOf(test.connection, subject, []);
      for (const { actor, reads } of pagesOf) {
        const shown =
          readsDiscussionsOf(actor, subject.kind) &&
          (await shownRecords(test.connection, actor, subject.kind, reads)).has(
            subject.id,
          );
        expect([
          subject,
          actor.permissions,
          await readers.readByRole(actor),
        ]).toEqual([subject, actor.permissions, shown]);
      }
    }
  });

  it("lets an account into a discussion exactly where its page shows the record, its own changes included", async () => {
    // Given a writer who has moved a milestone to a feature in a change of their own, not yet
    // published, so their page no longer shows it under its project
    const writer = await featureReader();
    const project = caseOf("project").id;
    const milestone = randomUUID();
    await test.connection.insert(milestones).values({
      id: milestone,
      projectId: project,
      name: unique("Fictional Milestone"),
      date: "2027-03-01",
    });
    const removing = await test.request(
      writer.cookie,
      "DELETE",
      `/api/projects/${project}/milestones/${milestone}`,
      undefined,
      { publish: false },
    );
    expect(removing.statusCode).toBe(200);
    await test.connection
      .update(privateChanges)
      .set({
        action: "changed",
        fields: { projectId: null, featureId: caseOf("feature").id },
      })
      .where(
        and(
          eq(privateChanges.recordType, "milestone"),
          eq(privateChanges.recordId, milestone),
        ),
      );
    const dataClasses = await readDataClasses(test.connection);
    const user = { id: writer.id, name: "", email: "" };
    const subjects: Subject[] = [
      ...pageRecordKinds.map((kind) => ({ kind, id: caseOf(kind).id })),
      { kind: "milestone", id: milestone },
    ];

    // Then each permission set held by the writer is let in exactly where its page shows the record,
    // asked about one record or all together
    for (const permissions of permissionSets) {
      const actor = actorWith(user, permissions, null, dataClasses);
      const reads = {};
      const shownSubjects: Subject[] = [];
      for (const subject of subjects) {
        const shown =
          readsDiscussionsOf(actor, subject.kind) &&
          (await shownRecords(test.connection, actor, subject.kind, reads)).has(
            subject.id,
          );
        const allowed = await requireDiscussion(
          test.connection,
          actor,
          subject,
        ).then(
          () => true,
          () => false,
        );
        expect([subject, permissions, allowed]).toEqual([
          subject,
          permissions,
          shown,
        ]);
        if (shown) shownSubjects.push(subject);
      }
      const read = await discussionReader(test.connection, actor)(subjects);
      expect([
        permissions,
        subjects.filter((subject) => read.has(subject)),
      ]).toEqual([permissions, shownSubjects]);
    }
  });

  // A live record's readers come from one look for it, the roles and their permissions, and the
  // classes: no role's page is read.
  const queriesWithoutPages = 5;

  it("offers a live record's readers, of each kind, without reading any role's page", async () => {
    for (const kind of pageRecordKinds) {
      // Given a database counting its queries
      const queries: string[] = [];
      const counted = createDatabase(test.connection.$client, {
        logQuery: (query) => {
          queries.push(query);
        },
      });

      // When a live record's readers are asked for
      await readersOf(counted, { kind, id: caseOf(kind).id });

      // Then a few queries answer
      expect([kind, queries.length <= queriesWithoutPages]).toEqual([
        kind,
        true,
      ]);
    }
  });

  // A look for each kind's records, and for people the day it is.
  const queriesBesideEachKind = 1;

  it("answers whether a role reads live records' discussions, one of each kind, without reading their pages", async () => {
    // Given a role and one live record of each kind
    const actor = actorWith(
      noAccount,
      startingRoles["engineering-director"].permissions,
      null,
      await readDataClasses(test.connection),
    );
    const subjects: Subject[] = pageRecordKinds.map((kind) => ({
      kind,
      id: caseOf(kind).id,
    }));
    const shown = [];
    for (const subject of subjects) {
      if (
        readsDiscussionsOf(actor, subject.kind) &&
        (await shownRecords(test.connection, actor, subject.kind)).has(
          subject.id,
        )
      ) {
        shown.push(subject);
      }
    }
    const queries: string[] = [];
    const counted = createDatabase(test.connection.$client, {
      logQuery: (query) => {
        queries.push(query);
      },
    });

    // When the change history's reader is asked about them together
    const read = await discussionReader(counted, actor)(subjects);

    // Then it answers as their pages do, with a look for each kind
    expect(subjects.filter((subject) => read.has(subject))).toEqual(shown);
    expect(queries.length).toBeLessThanOrEqual(
      pageRecordKinds.length + queriesBesideEachKind,
    );
  });
});
