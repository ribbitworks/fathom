// SPDX-License-Identifier: Apache-2.0

// Integration tests for publishing private changes to the plan's records: each is checked by its
// kind's own rules against the data as it is now, and refused with the reason a fresh change gets,
// naming the record.

import {
  featureTeams,
  fields,
  listItems,
  lists,
  people,
  projects,
  insertPeople,
} from "@fathom/db";
import { permissionSchema, startingRoles } from "@fathom/shared";
import { and, eq, ne } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { addingOne, testPosition, unique, publishKeeping } from "./test-app.ts";
import {
  approver,
  closeFeatureTests,
  featureLead,
  liveFeature,
  liveTeam,
  planner,
  type Saved,
  startFeatureTests,
  statusMeaning,
  test,
} from "./test-features.ts";

beforeAll(startFeatureTests);

afterAll(closeFeatureTests);

const publishing = (who = planner) =>
  test.request(who.cookie, "POST", "/api/unpublished/publish");

// Each test leaves no private change of its own for the next to meet.
afterEach(async () => {
  for (const who of [planner, approver, featureLead]) {
    await test.request(who.cookie, "POST", "/api/unpublished/discard");
  }
});

const changedPrivately = async (id: string, body: object, who = planner) => {
  const response = await test.request(
    who.cookie,
    "PUT",
    `/api/features/${id}`,
    body,
    { publish: false },
  );
  expect(response.statusCode, response.body).toBe(200);
};

// No route retires a built-in choice, removes a live feature team or someone in People without
// approvals that would end the private change, so the tests change storage.
describe("publishing a private change to a feature", () => {
  it("is refused for a status retired since, naming the feature", async () => {
    // Given a private change of a live feature's status, whose choice is retired since
    const feature = await liveFeature();
    const planned = await statusMeaning("planned");
    await changedPrivately(feature.id, {
      name: feature.name,
      statusId: planned,
    });
    await test.connection
      .update(listItems)
      .set({ retired: true })
      .where(eq(listItems.id, planned));

    // When the planner publishes
    const response = await publishing().finally(() =>
      test.connection
        .update(listItems)
        .set({ retired: false })
        .where(eq(listItems.id, planned)),
    );

    // Then it is refused with the reason a fresh change gets
    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      `The feature ${feature.name}: Choose a status that is offered`,
    );
  });

  it("is refused for a feature team removed since", async () => {
    const feature = await liveFeature();
    const team = await liveTeam();
    await changedPrivately(
      feature.id,
      {
        name: feature.name,
        featureTeamId: team,
      },
      featureLead,
    );
    await test.connection.delete(featureTeams).where(eq(featureTeams.id, team));

    const response = await publishing(featureLead);

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      `The feature ${feature.name}: Choose a feature team that has been approved`,
    );
  });

  it("is refused for a field the role may no longer change", async () => {
    // Given a Feature Lead's private feature team for a feature, and the role since without the
    // right to change feature teams
    const lead = await test.signedIn("feature-lead");
    const feature = await liveFeature();
    await changedPrivately(
      feature.id,
      { name: feature.name, featureTeamId: await liveTeam() },
      lead,
    );
    await test.holdOnly(
      lead.id,
      startingRoles["feature-lead"].permissions.filter(
        (permission) => permission !== "feature-teams:edit",
      ),
    );

    const response = await publishing(lead);

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      `The feature ${feature.name}: This role can't change a feature's feature team`,
    );
  });
});

describe("publishing a private change to an activity", () => {
  it("is refused for a feature team the role may no longer give, naming the activity", async () => {
    // Given a Feature Lead's private feature team for a live activity, and the role since without
    // the right to change feature teams
    const lead = await test.signedIn("feature-lead");
    const name = unique("Fictional Project");
    const project = await test.request(
      planner.cookie,
      "POST",
      "/api/projects",
      {
        records: [{ name }],
      },
    );
    const projectId = String(
      project.json<Saved>().plan.projects.find((one) => one.name === name)?.id,
    );
    await test.request(approver.cookie, "POST", "/api/drafts/approval", {
      records: [{ type: "project", id: projectId }],
    });
    const activityName = unique("Fictional Activity");
    const added = await test.request(
      planner.cookie,
      "POST",
      "/api/activities",
      {
        records: [{ name: activityName, projectId }],
      },
    );
    const activityId = String(
      added
        .json<Saved>()
        .plan.activities.find((one) => one.name === activityName)?.id,
    );
    await test.request(approver.cookie, "POST", "/api/drafts/approval", {
      records: [{ type: "activity", id: activityId }],
    });
    const teamed = await test.request(
      lead.cookie,
      "PUT",
      `/api/activities/${activityId}`,
      { name: activityName, projectId, featureTeamId: await liveTeam() },
      { publish: false },
    );
    expect(teamed.statusCode, teamed.body).toBe(200);
    await test.holdOnly(
      lead.id,
      startingRoles["feature-lead"].permissions.filter(
        (permission) => permission !== "feature-teams:edit",
      ),
    );

    const response = await publishing(lead);

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      `The activity ${activityName} of a project: This role can't change an activity's feature team`,
    );
    await test.request(lead.cookie, "POST", "/api/unpublished/discard");
  });
});

describe("a private new milestone", () => {
  it("is discarded once its project is removed", async () => {
    // Given a private new milestone, and the published removal of its project
    const projectId = randomUUID();
    await test.connection
      .insert(projects)
      .values({ id: projectId, name: unique("Fictional Project") });
    const added = await test.request(
      planner.cookie,
      "POST",
      "/api/milestones",
      addingOne({ projectId, name: "Fictional Kickoff", date: "2099-01-01" }),
      { publish: false },
    );
    expect(added.statusCode, added.body).toBe(201);
    const remover = await test.signedIn([...permissionSchema.options]);
    const removed = await test.request(
      remover.cookie,
      "DELETE",
      `/api/projects/${projectId}`,
    );
    expect(removed.statusCode, removed.body).toBe(200);

    // When the removal is approved
    const approval = await test.request(
      remover.cookie,
      "POST",
      "/api/drafts/approval",
      { records: [{ type: "project", id: projectId }] },
    );

    // Then the milestone is gone from its maker's unpublished changes
    expect(approval.statusCode, approval.body).toBe(200);
    const unpublished = await test.request(
      planner.cookie,
      "GET",
      "/api/unpublished",
    );
    expect(unpublished.json()).toMatchObject({ changes: [] });
  });
});

describe("publishing a private change to a feature's links", () => {
  it("is refused for a link to someone no longer in People, naming the feature", async () => {
    // Given a column on Features linking to People, and a private link from a live feature to
    // someone since gone from People
    const columnId = randomUUID();
    await test.connection.insert(fields).values({
      id: columnId,
      tableName: "features",
      name: unique("Fictional Contact"),
      type: "record",
      linkedTable: "people",
      visibility: "general",
    });
    const personId = randomUUID();
    await insertPeople(test.connection, [
      {
        id: personId,
        preferredName: unique("Fictional Contact"),
        employeeId: unique("LNK"),
        positionId: testPosition,
      },
    ]);
    const feature = await liveFeature();
    await changedPrivately(feature.id, {
      name: feature.name,
      linked: { [columnId]: [personId] },
    });
    await test.connection.delete(people).where(eq(people.id, personId));

    // When the change is published
    const response = await publishing();

    // Then it is refused, naming the feature
    await test.request(planner.cookie, "POST", "/api/unpublished/discard");
    await test.connection.delete(fields).where(eq(fields.id, columnId));
    expect(response.statusCode, response.body).toBe(409);
    const { error } = response.json<{ error: string }>();
    expect(error).toContain(`The feature ${feature.name}: `);
    expect(error).toContain("links to a record that no longer exists");
  });
});

describe("publishing a feature's value in a column removed since", () => {
  it("leaves the value out, so the draft can be approved", async () => {
    // Given a private change with a value in a column on Features, removed since
    const feature = await liveFeature();
    const listId = randomUUID();
    const choiceId = randomUUID();
    const columnId = randomUUID();
    await test.connection
      .insert(lists)
      .values({ id: listId, name: unique("Fictional List") });
    await test.connection
      .insert(listItems)
      .values({ id: choiceId, listId, label: "Fictional One", position: 1 });
    await test.connection.insert(fields).values({
      id: columnId,
      tableName: "features",
      name: unique("Fictional Column"),
      listId,
    });
    const name = unique("Fictional Renamed");
    await changedPrivately(feature.id, {
      name,
      values: { [columnId]: [choiceId] },
    });
    await test.connection.delete(fields).where(eq(fields.id, columnId));

    // When it is published
    const response = await publishing();

    // Then its draft is approved, with the rest of the change
    expect(response.statusCode, response.body).toBe(200);
    const approved = await test.request(
      approver.cookie,
      "POST",
      "/api/drafts/approval",
      { records: [{ type: "feature", id: feature.id }] },
    );
    expect(approved.statusCode, approved.body).toBe(200);
  });
});

describe("publishing a feature's private removal", () => {
  it("publishes with a change to another feature", async () => {
    const removed = await liveFeature();
    const renamed = await liveFeature();
    const removal = await test.request(
      planner.cookie,
      "DELETE",
      `/api/features/${removed.id}`,
      undefined,
      { publish: false },
    );
    expect(removal.statusCode, removal.body).toBe(200);
    await changedPrivately(renamed.id, { name: unique("Fictional Renamed") });

    const response = await publishing();

    expect(response.statusCode, response.body).toBe(200);
  });
});

describe("publishing a private proposal", () => {
  it("publishes a new one, its status from Proposals' list", async () => {
    const created = await test.request(
      planner.cookie,
      "POST",
      "/api/proposals",
      { records: [{ name: unique("Fictional Proposal") }] },
      { publish: false },
    );
    expect(created.statusCode, created.body).toBe(201);

    const response = await publishing();

    expect(response.statusCode, response.body).toBe(200);
  });
});

describe("publishing a private change to a project", () => {
  it("is refused for an owner no longer among People", async () => {
    // Given a project with an owner given privately, who has since left People
    const name = unique("Fictional Project");
    const created = await test.request(
      approver.cookie,
      "POST",
      "/api/projects",
      addingOne({ name }),
    );
    expect(created.statusCode, created.body).toBe(201);
    const project = created
      .json<{ plan: { projects: { id: string; name: string }[] } }>()
      .plan.projects.find((each) => each.name === name);
    const ownerId = randomUUID();
    await insertPeople(test.connection, [
      {
        id: ownerId,
        preferredName: unique("Fictional Owner"),
        employeeId: unique("OWN"),
        positionId: testPosition,
      },
    ]);
    const changed = await test.request(
      approver.cookie,
      "PUT",
      `/api/projects/${String(project?.id)}`,
      { name: project?.name, ownerId },
      { publish: false },
    );
    expect(changed.statusCode, changed.body).toBe(200);
    await test.connection.delete(people).where(eq(people.id, ownerId));

    const response = await publishing(approver);

    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ error: string }>().error).toBe(
      `The project ${String(project?.name)}: Choose an owner from People`,
    );
  });
});

describe("publishing a private change to a proposal", () => {
  it("is refused for a status retired since", async () => {
    // Given a proposal's status changed privately to another, which is retired since
    const name = unique("Fictional Proposal");
    const created = await test.request(
      approver.cookie,
      "POST",
      "/api/proposals",
      addingOne({ name }),
    );
    expect(created.statusCode, created.body).toBe(201);
    const proposal = created
      .json<{
        plan: { proposals: { id: string; name: string; statusId: string }[] };
      }>()
      .plan.proposals.find((each) => each.name === name);
    const [other] = await test.connection
      .select({ id: listItems.id })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(
        and(
          eq(lists.builtIn, "proposal-statuses"),
          ne(listItems.id, String(proposal?.statusId)),
        ),
      );
    const changed = await test.request(
      approver.cookie,
      "PUT",
      `/api/proposals/${String(proposal?.id)}`,
      { name, statusId: other?.id },
      { publish: false },
    );
    expect(changed.statusCode, changed.body).toBe(200);
    const retire = (retired: boolean) =>
      test.connection
        .update(listItems)
        .set({ retired })
        .where(eq(listItems.id, String(other?.id)));
    await retire(true);

    const response = await publishing(approver);

    await retire(false);
    expect(response.statusCode, response.body).toBe(409);
    expect(response.json<{ error: string }>().error).toMatch(
      /^The proposal .*: Choose a .* that is offered$/,
    );
  });
});

describe("publishing a change kept over someone else's removal", () => {
  it("checks it against the record as it is live, keeping a status since retired", async () => {
    // Given the planner's private rename of a feature, another planner's published removal of it,
    // and the feature's status retired since
    const feature = await liveFeature();
    await changedPrivately(feature.id, {
      name: unique("Fictional Renamed"),
      statusId: feature.statusId,
    });
    const other = await test.signedIn("product-manager");
    const removed = await test.request(
      other.cookie,
      "DELETE",
      `/api/features/${feature.id}`,
    );
    expect(removed.statusCode, removed.body).toBe(200);
    const retire = (retired: boolean) =>
      test.connection
        .update(listItems)
        .set({ retired })
        .where(eq(listItems.id, feature.statusId));
    await retire(true);

    try {
      // When the planner keeps their change over the removal
      const response = await publishKeeping(
        (body) =>
          test.request(
            planner.cookie,
            "POST",
            "/api/unpublished/publish",
            body,
          ),
        "mine",
      );

      // Then it publishes, since the feature keeps the status it already has
      expect(response.statusCode, response.body).toBe(200);
    } finally {
      await retire(false);
    }
  });
});
