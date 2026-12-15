// SPDX-License-Identifier: Apache-2.0

// Tests for the seed's drafts of the plan and feature teams, against a migrated PostgreSQL server:
// what each persona drafts, publishes, holds, and rejects, that seeding again makes none of them
// again, and that removing the seed data discards them, leaving drafts of other records alone.

import {
  type Database,
  drafts,
  features,
  privateChanges,
  users,
} from "@fathom/db";
import { addToMonth } from "@fathom/shared";
import { fictionalOrganization } from "@fathom/fixtures";
import { createDataAccess } from "@fathom/server/data";
import { eq, inArray } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { actorOf, rejection } from "./drafts.ts";
import {
  addedCustomer,
  addedFeature,
  addedMilestone,
  addedRelease,
  draftedFeatureTeamName,
  unpublishedFeatureTeamName,
  unpublishedStreamName,
  seededDraftTypes,
  seedPlanDrafts,
  seedUnpublishedPlan,
  unseedPlanDrafts,
} from "./plan-drafts.ts";
import { present } from "./seeded-planning.ts";
import { developmentSize, seedCommand } from "./seed.ts";
import {
  type SeedTestDatabase,
  startSeedTestDatabase,
  type TestSeedCommand,
  wholeSeedWork,
} from "./test-seed-command.ts";

let database: SeedTestDatabase;
let connection: Database;
let command: TestSeedCommand;

beforeAll(async () => {
  database = await startSeedTestDatabase();
  ({ connection, command } = database);
});

afterAll(async () => {
  await database.remove();
});

const planDrafts = () =>
  connection
    .select({
      recordType: drafts.recordType,
      recordId: drafts.recordId,
      action: drafts.action,
      state: drafts.state,
      reason: drafts.reason,
      fields: drafts.fields,
    })
    .from(drafts)
    .where(inArray(drafts.recordType, [...seededDraftTypes]));

const holders = async () =>
  (
    await connection
      .select({
        recordType: privateChanges.recordType,
        email: users.email,
        reason: privateChanges.reason,
      })
      .from(privateChanges)
      .innerJoin(users, eq(users.id, privateChanges.userId))
      .where(inArray(privateChanges.recordType, [...seededDraftTypes]))
  )
    .map(({ recordType, email, reason }) =>
      [recordType, email, ...(reason === null ? [] : [reason])].join(" "),
    )
    .sort();

describe("the seed's drafts of the plan and feature teams", () => {
  // Drafts of records the seed never made, which the data access layer would refuse, so they are
  // written directly.
  const handDrafts = [
    {
      recordType: "customer",
      recordId: "00000000-0000-4000-8000-0000000000d1",
      action: "changed",
      fields: { name: "Fictional Hand Customer" },
    },
    {
      recordType: "customer",
      recordId: "00000000-0000-4000-8000-0000000000d2",
      action: "created",
      fields: { name: "Fictional Hand Added" },
    },
  ];

  // Starts each test without the seed data or the drafts made by hand, even when the test before
  // stopped part way.
  beforeEach(async () => {
    await connection.delete(drafts).where(
      inArray(
        drafts.recordId,
        handDrafts.map(({ recordId }) => recordId),
      ),
    );
    await command.startClean();
  });

  it("make nothing while the records they change are not there", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const organization = fictionalOrganization({ size: developmentSize });
    expect(await seedPlanDrafts(connection, organization)).toBe(false);
    expect(await seedUnpublishedPlan(connection, organization)).toBe(false);
    expect(await unseedPlanDrafts(connection, organization)).toBe(0);
  });

  it("are drafted, left unpublished, and rejected once, and discarded leaving drafts made by hand", async () => {
    // Given the seed data, with its drafts
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(await seedCommand(["seed"], command.environment())).toBe(0);

    // Then each persona's drafts wait or are rejected, and some changes are left unpublished
    const made = await planDrafts();
    expect(
      made.map(({ recordType, action, state }) =>
        [recordType, action, state].join(" "),
      ),
    ).toEqual(
      expect.arrayContaining([
        "release created waiting",
        "release changed waiting",
        "release-stream changed waiting",
        "milestone created waiting",
        "milestone changed waiting",
        "proposal changed waiting",
        "customer created waiting",
        "feature changed waiting",
        "feature created waiting",
        "feature-team changed waiting",
      ]),
    );
    expect(made).toHaveLength(13);
    expect(made.filter(({ state }) => state === "rejected")).toEqual([]);
    expect(
      made
        .filter(({ action }) => action === "created")
        .map(({ fields }) => fields.name)
        .sort(),
    ).toEqual(
      [addedCustomer, addedFeature, addedMilestone, addedRelease].sort(),
    );
    expect(
      made.find(({ recordType }) => recordType === "release-stream")?.fields,
    ).toMatchObject({ retired: true });
    const movedFeature = made.find(
      ({ recordType, action }) =>
        recordType === "feature" && action === "changed",
    );
    const [liveFeature] = await connection
      .select({ neededBy: features.neededBy })
      .from(features)
      .where(eq(features.id, String(movedFeature?.recordId)));
    expect(movedFeature?.fields.neededBy).toBe(
      addToMonth(String(liveFeature?.neededBy), 1),
    );
    expect(
      made
        .filter(({ recordType }) => recordType === "feature-team")
        .map(({ fields }) => fields.name),
    ).toContain(draftedFeatureTeamName);
    // The rejected release and project are back with the Product Manager, with the reason.
    expect(await holders()).toEqual(
      [
        "feature project.manager@fathom.test",
        "feature-team engineering.manager@fathom.test",
        "feature-team engineering.operations.manager.2@fathom.test",
        `project product.manager@fathom.test ${rejection}`,
        `release product.manager@fathom.test ${rejection}`,
        "release-stream engineering.operations.manager.2@fathom.test",
      ].sort(),
    );
    const data = createDataAccess(connection);
    const approver = await actorOf(
      connection,
      "engineering.director@fathom.test",
    );
    const { streams } = await data.releases.read(approver);
    expect(streams.map(({ name }) => name)).toEqual([
      "Platform",
      "Patches",
      "Field Apps",
    ]);
    const theirs = await data.releases.read(
      await actorOf(connection, "engineering.operations.manager.2@fathom.test"),
    );
    expect(theirs.streams[0]?.name).toBe(unpublishedStreamName);
    const { teams } = await data.featureTeams.read(
      await actorOf(connection, "engineering.operations.manager.2@fathom.test"),
    );
    expect(teams.map(({ name }) => name)).toContain(unpublishedFeatureTeamName);

    // When the seed data is added again
    const organization = fictionalOrganization({ size: developmentSize });

    // Then nothing more is drafted
    expect(await seedPlanDrafts(connection, organization)).toBe(false);
    expect(await seedUnpublishedPlan(connection, organization)).toBe(false);
    expect(await planDrafts()).toHaveLength(13);

    // When a draft of another record is made by hand, and the seed's are discarded
    await connection.insert(drafts).values(handDrafts);
    await data.unpublished.discard(
      await actorOf(connection, "project.manager@fathom.test"),
    );
    await data.unpublished.discard(
      await actorOf(connection, "engineering.operations.manager.2@fathom.test"),
    );
    expect(await unseedPlanDrafts(connection, organization)).toBe(13);

    // Then only the drafts made by hand are left
    expect((await planDrafts()).map(({ recordId }) => recordId).sort()).toEqual(
      handDrafts.map(({ recordId }) => recordId),
    );
  });

  it(
    "are discarded when the seed data is removed, unpublished changes included",
    wholeSeedWork,
    async () => {
      // Given the seed data, with its drafts
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
      expect(await seedCommand(["seed"], command.environment())).toBe(0);
      expect(await planDrafts()).toHaveLength(13);
      log.mockClear();

      // When the seed data is removed
      expect(await seedCommand(["unseed"], command.environment())).toBe(0);

      // Then it says what it discarded, and leaves no draft or unpublished change of the plan
      expect(log.mock.calls.map(([line]) => line as string)).toContain(
        "Discarded 13 drafts of releases, projects, features, and feature teams",
      );
      expect(await planDrafts()).toEqual([]);
      expect(await holders()).toEqual([]);
    },
  );
});

describe("a seeded record the drafts need", () => {
  it("is given back when the seed data has it", () => {
    expect(present("Fictional value", "fictional record")).toBe(
      "Fictional value",
    );
  });

  it("stops the seed, naming what is missing, when it has not", () => {
    expect(() => {
      present(undefined, "fictional record");
    }).toThrow("The seed data has no fictional record");
  });
});
