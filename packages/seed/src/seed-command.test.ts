// SPDX-License-Identifier: Apache-2.0

// Tests for the seed command, each on a database of its own, and for how it describes a failure.

import {
  customers,
  drafts,
  listItems,
  lists,
  mentions,
  messages,
  people,
  privateChanges,
  privateSetOf,
  recordChanges,
  recordKeys,
  reportingLines,
  users,
} from "@fathom/db";
import { fictionalOrganization } from "@fathom/fixtures";
import {
  dayIn,
  defaultTimeZone,
  keysInText,
  noteProblem,
  type RecordKeyKind,
  recordKey,
} from "@fathom/shared";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { personaAccounts } from "./accounts.ts";
import { actorFor } from "@fathom/server/access";
import { createDataAccess } from "@fathom/server/data";
import { columnRejection, listRejection } from "./list-drafts.ts";
import {
  actorOf,
  draftedTeamName,
  rejection,
  reportingDrafts as seedReportingDrafts,
} from "./drafts.ts";
import { customerId, featureId } from "./projects.ts";
import { releaseId } from "./releases.ts";
import { describeFailure, seedCommand } from "./seed.ts";
import {
  organization,
  type SeedTestDatabase,
  startSeedTestDatabase,
  totalOf,
  wholeSeedWork,
} from "./test-seed-command.ts";

// Each test seeds a database of its own, held only by the test, since one that runs out of time
// goes on running, and would leave its data in another test's way.
const ownDatabaseTest = it.extend<{ own: SeedTestDatabase }>({
  // eslint-disable-next-line no-empty-pattern -- Vitest reads a fixture's needs from this pattern.
  own: async ({}, use) => {
    const own = await startSeedTestDatabase();
    await use(own);
    await own.remove();
  },
});

describe("the seed command", () => {
  ownDatabaseTest(
    "seeds, says when it already has, and unseeds",
    wholeSeedWork,
    async ({ own }) => {
      const { connection, command } = own;
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      // The drafts of the plan and feature teams, which plan-drafts.test.ts tries, are left out.
      const peopleAndLists = [
        "person",
        "planned-hire",
        "list",
        "list-item",
        "choice-order",
        "field",
      ];
      const ofPeopleAndLists = () =>
        connection
          .select()
          .from(drafts)
          .where(inArray(drafts.recordType, peopleAndLists));
      const made = await ofPeopleAndLists();
      // Of people, then of lists: a person moved to another manager, another planned to move from next
      // quarter, a team named, a site renamed and described by two people, a role retired, Roles on
      // the team renamed, Languages retired, the Sites, Levels, and Positions orders, and a Positions
      // description; the Skills list, its two
      // choices, and Harbourside added; and a person, an unused position, and the Certifications list
      // removed; then the Skills column added, and a person given Rust in it; and of planned hires,
      // one moved to an open state, one added, and one given no target date. The drafts the seed
      // rejects, of people, lists, choices, an order and a column, are back with their makers, so
      // aren't counted.
      expect(made.map(({ action }) => action).sort()).toEqual([
        ...Array<string>(13).fill("changed"),
        ...Array<string>(6).fill("created"),
        ...Array<string>(4).fill("deleted"),
      ]);
      expect(made.filter(({ state }) => state === "rejected")).toEqual([]);
      // The rejected drafts are back with their makers, with the reasons.
      const givenBack = await connection
        .select({ reason: privateChanges.reason })
        .from(privateChanges)
        .where(
          and(
            inArray(privateChanges.recordType, peopleAndLists),
            isNotNull(privateChanges.reason),
          ),
        );
      expect(givenBack.map(({ reason }) => reason).sort()).toEqual(
        [
          columnRejection,
          listRejection,
          listRejection,
          listRejection,
          listRejection,
          rejection,
          rejection,
          rejection,
        ].sort(),
      );
      // Left private: the first editor's change to a person and the Equipment list with its
      // choice, and the second editor's change to a published draft of a person, whose position the
      // first editor has since submitted another value for.
      const holders = async () =>
        (
          await connection
            .select({
              recordType: privateChanges.recordType,
              recordId: privateChanges.recordId,
              email: users.email,
            })
            .from(privateChanges)
            .innerJoin(users, eq(users.id, privateChanges.userId))
            .where(
              and(
                inArray(privateChanges.recordType, peopleAndLists),
                isNull(privateChanges.reason),
              ),
            )
        )
          .map(({ recordType, email }) => `${recordType} ${email}`)
          .sort();
      const seededPeople = fictionalOrganization({ size: 150 }).people;
      expect(await holders()).toEqual([
        "list engineering.operations.manager@fathom.test",
        "list-item engineering.operations.manager@fathom.test",
        "person engineering.operations.manager.2@fathom.test",
        "person engineering.operations.manager@fathom.test",
      ]);
      const heldPeople = await connection
        .select({ id: privateChanges.recordId })
        .from(privateChanges)
        .where(
          and(
            eq(privateChanges.recordType, "person"),
            isNull(privateChanges.reason),
          ),
        );
      expect(heldPeople.map(({ id }) => id).sort()).toEqual(
        [String(seededPeople[0]?.id), String(seededPeople[5]?.id)].sort(),
      );
      const clashing = await connection
        .select({ fields: drafts.fields })
        .from(drafts)
        .where(eq(drafts.recordId, String(seededPeople[0]?.id)));
      const [started] = await connection
        .select({ from: privateChanges.startedFrom })
        .from(privateChanges)
        .where(eq(privateChanges.recordId, String(seededPeople[0]?.id)));
      expect(clashing[0]?.fields).toHaveProperty("positionId");
      expect((started?.from as Record<string, unknown>)["positionId"]).not.toBe(
        (clashing[0]?.fields as Record<string, unknown>)["positionId"],
      );
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      expect(await totalOf(connection, people)).toBe(150);
      // The discussions, posted once, their messages mentioning three personas, the Engineering
      // Director three times, once read.
      const mentioned = await connection
        .select({ email: users.email, seenAt: mentions.seenAt })
        .from(mentions)
        .innerJoin(users, eq(users.id, mentions.userId));
      expect([
        await connection.$count(messages),
        mentioned
          .map(({ email, seenAt }) => `${email} ${seenAt ? "read" : "new"}`)
          .sort(),
      ]).toEqual([
        21,
        [
          "engineering.director@fathom.test new",
          "engineering.director@fathom.test new",
          "engineering.director@fathom.test read",
          "feature.lead@fathom.test new",
          "team.member@fathom.test new",
        ],
      ]);
      expect(await ofPeopleAndLists()).toHaveLength(23);
      const reportingDrafts = made.filter(
        ({ recordType, fields }) =>
          recordType === "person" &&
          ("managerId" in fields || "teamName" in fields),
      );
      expect(
        reportingDrafts.map(({ fields }) => fields.teamName ?? null),
      ).toEqual(expect.arrayContaining([draftedTeamName, null]));
      expect(reportingDrafts).toHaveLength(3);
      // The first planned move is approved, to the manager at the top from a later day; the second
      // waits.
      const { top, planned } = seedReportingDrafts(
        fictionalOrganization({ size: 150 }),
      );
      const [approvedPlan, waitingPlan] = planned;
      const approvedLines = await connection
        .select()
        .from(reportingLines)
        .where(eq(reportingLines.personId, approvedPlan.id));
      expect(
        approvedLines.some(
          ({ managerId, fromDate }) =>
            managerId === top.id && fromDate > dayIn(defaultTimeZone),
        ),
      ).toBe(true);
      expect(
        made.find(({ recordId }) => recordId === waitingPlan.id)?.fields,
      ).toMatchObject({ managerId: top.id });
      expect(await holders()).toHaveLength(4);
      // Seeding again after the Approver approves the waiting drafts nobody is changing, but the
      // person given a skill, which would approve the Skills list too, makes none again, and leaves
      // alone a draft made by hand of another seeded person, which removing the seed data discards,
      // since it removes that person.
      const waiting = (
        await connection
          .select({ id: drafts.recordId })
          .from(drafts)
          .where(
            and(eq(drafts.state, "waiting"), eq(drafts.recordType, "person")),
          )
      ).filter(
        ({ id }) =>
          id !== seededPeople[6]?.id &&
          !heldPeople.some((one) => one.id === id),
      );
      const [director] = await connection
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(eq(users.email, "engineering.director@fathom.test"));
      await createDataAccess(connection).drafts.approve(
        actorFor(
          director as { id: string; name: string; email: string },
          "engineering-director",
        ),
        {
          people: waiting.map(({ id }) => id),
          lists: [],
          choices: [],
          orders: [],
        },
      );
      const seeded = fictionalOrganization({ size: 150 });
      await connection.insert(drafts).values({
        recordType: "person",
        recordId: String(seeded.people[10]?.id),
        action: "changed",
        fields: { preferredName: "Fictional Hand Draft" },
      });
      await recordChanges(
        connection,
        director ? { userId: director.id, roleId: null } : null,
        [
          {
            recordType: "person",
            recordId: String(seeded.people[10]?.id),
            action: "changed",
            field: "preferredName",
            tier: "general",
            oldValue: seeded.people[10]?.preferredName,
            newValue: "Fictional Hand Draft",
            draft: true,
          },
        ],
      );
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      // The one being changed, the one given a skill, the one made by hand, the ten of lists, the
      // three of columns, and the two of planned hires; the rejected ones are back with their makers.
      expect(await ofPeopleAndLists()).toHaveLength(18);
      expect(await holders()).toHaveLength(4);
      const levels = fictionalOrganization({ size: 1 }).lists[1];
      await connection.insert(listItems).values({
        listId: String(levels?.id),
        label: "Fictional Hand Choice",
      });
      // A column drafted by hand on the list kept is not the seed's, so is left alone.
      const handColumn = {
        recordType: "field",
        recordId: "00000000-0000-4000-8000-0000000000c1",
        action: "created",
        fields: {
          tableName: "people",
          name: "Fictional Hand Column",
          listId: String(levels?.id),
          multiple: false,
          required: false,
        },
      };
      await connection.insert(drafts).values(handColumn);
      // A message written by hand in the seeded discussion is not the seed's, so is left alone.
      await connection.insert(messages).values({
        subjectKind: "feature",
        subjectId: featureId("offline-sync"),
        authorId: String(director?.id),
        body: "Fictional hand message",
      });
      // An unpublished change made by hand to a seeded person goes with the person.
      await connection.insert(privateChanges).values({
        recordType: "person",
        recordId: String(seeded.people[11]?.id),
        userId: String(director?.id),
        setId: await privateSetOf(connection, String(director?.id)),
        action: "changed",
        fields: { preferredName: "Fictional Hand Change" },
      });
      // The newcomer approved is no longer seed data, so is removed by hand first.
      await connection
        .delete(people)
        .where(eq(people.employeeId, String(seeded.newcomers[0]?.employeeId)));
      expect(await seedCommand(["unseed"], command.environment())).toBe(0);
      const addresses = personaAccounts.map(({ email }) => email);
      expect(log.mock.calls.map(([line]) => line as string)).toEqual([
        "Added the fictional people, with their lists, columns and feature teams, that were missing",
        "Added 12 fictional planned hires",
        "Added fictional schedules, with their cycles and releases",
        "Added fictional features",
        "Added fictional customers, proposals, and projects with their milestones",
        "Added fictional allocations",
        ...addresses.map((email) => `Account ready: ${email}`),
        "Added fictional files to a project",
        "Added a fictional Record column linking activities to customers",
        "Added fictional team size columns to proposals",
        "Added discussions written by the personas",
        "Added shared views kept on later days",
        "Added a private page with calculated columns",
        "Added drafts made by the personas",
        "Added drafts of planned hires made by the personas",
        "Added drafts of lists and columns made by the personas",
        "Added drafts of releases, projects, features, and feature teams made by the personas",
        "Added unpublished changes made by the personas",
        "The fictional data is already in the database",
        "The fictional data is already in the database",
        "Discarded 20 unpublished changes made by the personas",
        "Discarded 2 drafts of planned hires",
        "Discarded 3 drafts made by the personas",
        "Discarded 11 drafts of lists and columns made by the personas",
        "Discarded 13 drafts of releases, projects, features, and feature teams",
        "Removed the fictional data",
        "Kept: The Levels list, which has choices added by hand",
        ...addresses.map((email) => `Deactivated the account ${email}`),
      ]);
      expect(
        await connection
          .select({ recordId: drafts.recordId })
          .from(drafts)
          .where(eq(drafts.recordType, "field")),
      ).toEqual([{ recordId: handColumn.recordId }]);
      expect(await holders()).toEqual([]);
      expect(
        await connection.select({ body: messages.body }).from(messages),
      ).toEqual([{ body: "Fictional hand message" }]);
      await connection.delete(messages);
      await connection
        .delete(drafts)
        .where(eq(drafts.recordId, handColumn.recordId));
      // With nothing left to discard, unseeding again says nothing of drafts.
      log.mockClear();
      expect(await seedCommand(["unseed"], command.environment())).toBe(0);
      expect(log.mock.calls.map(([line]) => line as string)).not.toContainEqual(
        expect.stringMatching(/^Discarded/),
      );
    },
  );

  ownDatabaseTest(
    "makes the list drafts anew when the seed data is removed after its unpublished changes are published",
    wholeSeedWork,
    async ({ own }) => {
      const { connection, command } = own;
      // Given the seed data, with the changes it leaves unpublished published, its drafted list too
      vi.spyOn(console, "log").mockImplementation(() => undefined);
      const ofLists = () =>
        connection
          .select()
          .from(drafts)
          .where(
            inArray(drafts.recordType, [
              "list",
              "list-item",
              "choice-order",
              "field",
            ]),
          );
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      await createDataAccess(connection).unpublished.publish(
        await actorOf(connection, "engineering.operations.manager@fathom.test"),
      );

      // When the seed data is removed and added again
      expect(await seedCommand(["unseed"], command.environment())).toBe(0);
      const listDraftsAfterRemoving = await ofLists();
      expect(await seedCommand(["seed"], command.environment())).toBe(0);

      // Then removing it took back every list draft, and adding it made them all anew
      expect(listDraftsAfterRemoving).toHaveLength(0);
      expect(await ofLists()).toHaveLength(13);
    },
  );

  ownDatabaseTest(
    "seeds again after its drafted Skills and Equipment lists are approved and two lists it drafts change class, keeping each list once and both classes",
    wholeSeedWork,
    async ({ own }) => {
      const { connection, command } = own;
      // Given the seed data, with its drafts adding the Skills list and the Equipment list, once
      // published, approved, and Positions and Roles on the team, kept by a choice added by hand, moved
      // to Personal
      vi.spyOn(console, "log").mockImplementation(() => undefined);
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      await createDataAccess(connection).unpublished.publish(
        await actorOf(connection, "engineering.operations.manager@fathom.test"),
      );
      const listsNamed = async (name: string) =>
        connection.select().from(lists).where(eq(lists.name, name));
      const skills = () => listsNamed("Skills");
      const listDrafts = await connection
        .select()
        .from(drafts)
        .where(inArray(drafts.recordType, ["list", "list-item"]));
      const drafted = ["Skills", "Equipment"].map((name) =>
        String(
          listDrafts.find(
            ({ recordType, fields }) =>
              recordType === "list" && fields.name === name,
          )?.recordId,
        ),
      );
      await createDataAccess(connection).drafts.approve(
        await actorOf(connection, "engineering.director@fathom.test"),
        {
          people: [],
          lists: drafted,
          choices: listDrafts
            .filter(({ fields }) => drafted.includes(String(fields.listId)))
            .map(({ recordId }) => recordId),
          orders: [],
        },
      );
      expect(await skills()).toHaveLength(1);
      expect(await listsNamed("Equipment")).toHaveLength(1);
      const [positions] = await connection
        .select({ id: lists.id })
        .from(lists)
        .where(eq(lists.builtIn, "positions"));
      const teamRoles = String(
        organization.lists.find(({ name }) => name === "Roles on the team")?.id,
      );
      await connection
        .insert(listItems)
        .values({ listId: teamRoles, label: "Fictional Hand Role" });
      const classifier = await actorOf(
        connection,
        "engineering.operations.manager@fathom.test",
      );
      for (const id of [String(positions?.id), teamRoles]) {
        await createDataAccess(connection).moveListClass(
          classifier,
          id,
          "personal",
        );
      }

      // When the seed data is removed and added again
      expect(await seedCommand(["unseed"], command.environment())).toBe(0);
      const seededAgain = await seedCommand(["seed"], command.environment());

      // Then it is added again, with one of each list, and both moved lists keep their class
      expect(seededAgain).toBe(0);
      expect(await skills()).toHaveLength(1);
      expect(await listsNamed("Equipment")).toHaveLength(1);
      const moved = await connection
        .select({ visibility: lists.visibility })
        .from(lists)
        .where(inArray(lists.id, [String(positions?.id), teamRoles]));
      expect(moved.map(({ visibility }) => visibility)).toEqual([
        "personal",
        "personal",
      ]);
    },
  );

  ownDatabaseTest(
    "removes the seed data while filling a planned manager waits for approval",
    wholeSeedWork,
    async ({ own }) => {
      const { connection, command } = own;
      // Given a fill that drafts several planned hires together
      vi.spyOn(console, "log").mockImplementation(() => undefined);
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      const data = createDataAccess(connection);
      const editor = await actorOf(
        connection,
        "engineering.operations.manager@fathom.test",
      );
      const manager = organization.hires.find(({ isManager }) => isManager);
      const [open] = await connection
        .select({ id: listItems.id })
        .from(listItems)
        .innerJoin(lists, eq(lists.id, listItems.listId))
        .where(
          and(
            eq(lists.builtIn, "hiring-states"),
            eq(listItems.meaning, "open"),
          ),
        );
      await data.hires.update(editor, String(manager?.id), {
        stateId: String(open?.id),
      });
      await data.hires.fill(editor, String(manager?.id), {
        by: "new person",
        preferredName: "Fictional Fill Lead",
        employeeId: "H-4",
        startDate: null,
        values:
          organization.hires.find(({ name }) => name === "Backend engineer 2")
            ?.values ?? {},
        links: {},
        notes: {},
      });
      await data.unpublished.publish(editor);

      // When the seed data is removed
      const removed = await seedCommand(["unseed"], command.environment());

      // Then it finishes, leaving no draft of a planned hire
      expect(removed).toBe(0);
      expect(
        await connection
          .select()
          .from(drafts)
          .where(eq(drafts.recordType, "planned-hire")),
      ).toHaveLength(0);
    },
  );

  ownDatabaseTest(
    "stops before adding anything when sign-in settings or the accounts' password are missing or unusable",
    async ({ own }) => {
      const { connection, command } = own;
      const problems = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      writeFileSync(join(command.folder, "short"), "too-short\n");
      for (const changed of [
        { FATHOM_PUBLIC_URL: undefined },
        { FATHOM_SEED_PASSWORD_FILE: join(command.folder, "short") },
      ]) {
        expect(
          await seedCommand(["seed"], { ...command.environment(), ...changed }),
        ).toBe(1);
      }
      expect(await totalOf(connection, people)).toBe(0);
      expect(problems.mock.calls.map(([line]) => line as string)).toEqual([
        expect.stringMatching(/^error: Invalid server configuration: /),
        "error: The file FATHOM_SEED_PASSWORD_FILE names must hold a password of 12 to 128 characters",
      ]);
    },
  );

  ownDatabaseTest(
    "says what went wrong: a wrong command, missing settings, or data in the way",
    async ({ own }) => {
      const { connection, command } = own;
      const problems = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      vi.spyOn(console, "log").mockImplementation(() => undefined);
      expect(await seedCommand(["grow"], command.environment())).toBe(1);
      expect(await seedCommand(["seed"], {})).toBe(1);
      const withoutPassword = {
        ...command.environment(),
        FATHOM_SEED_PASSWORD_FILE: undefined,
      };
      expect(await seedCommand(["seed"], withoutPassword)).toBe(1);
      expect(await totalOf(connection, people)).toBe(0);
      await connection.insert(lists).values({ name: "Sites" });
      expect(await seedCommand(["seed"], command.environment())).toBe(1);
      expect(problems.mock.calls.map(([line]) => line as string)).toEqual([
        "error: Usage: seed.ts seed | unseed | accounts",
        expect.stringMatching(/^error: /),
        "error: FATHOM_SEED_PASSWORD_FILE is not set",
        "error: A list, column, schedule, feature, customer, project, proposal, or Employee ID in the fictional data is already used by something added by hand; rename that, then try again",
      ]);
    },
  );

  ownDatabaseTest(
    "adds only the personas' accounts when asked, with no fictional data",
    async ({ own }) => {
      const { connection, command } = own;
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      const before = await totalOf(connection, people);
      expect(await seedCommand(["accounts"], command.environment())).toBe(0);
      expect(log.mock.calls.map(([line]) => line as string)).toEqual(
        personaAccounts.map(({ email }) => `Account ready: ${email}`),
      );
      expect(await totalOf(connection, people)).toBe(before);
    },
  );

  ownDatabaseTest(
    "names a feature, a release and a planned hire by their keys in customers' notes",
    async ({ own }) => {
      const { connection, command } = own;
      vi.spyOn(console, "log").mockImplementation(() => undefined);
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      const keysIn = async (customer: string) => {
        const [found] = await connection
          .select({ note: customers.note })
          .from(customers)
          .where(eq(customers.id, customerId(customer)));
        const note = String(found?.note);
        expect(noteProblem(note)).toBeUndefined();
        return keysInText(note, "https://fathom.example.test").map(({ key }) =>
          recordKey(key),
        );
      };
      const keysOf = async (kind: RecordKeyKind, ids?: readonly string[]) =>
        (
          await connection
            .select()
            .from(recordKeys)
            .where(
              and(
                eq(recordKeys.kind, kind),
                ids === undefined
                  ? undefined
                  : inArray(recordKeys.recordId, [...ids]),
              ),
            )
        ).map(({ keyNumber }) => recordKey({ kind, keyNumber }));
      expect(await keysIn("harbour")).toEqual([
        ...(await keysOf("feature", [featureId("offline-sync")])),
        ...(await keysOf("release", [
          releaseId({ name: "Platform" }, "harbor-3"),
        ])),
      ]);
      const [hire] = await keysIn("clinics");
      expect(await keysOf("hire")).toContain(hire);
    },
  );
});

describe("describing a failure", () => {
  it("adds the reason a failed query gives", () => {
    expect(
      describeFailure(new Error("Failed query", { cause: new Error("Why") })),
    ).toBe("Failed query\nWhy");
  });

  it("gives the message alone when there is no cause", () => {
    expect(describeFailure(new Error("Something"))).toBe("Something");
    expect(describeFailure("Something else")).toBe("Something else");
  });
});
