// SPDX-License-Identifier: Apache-2.0

// Tests for owners not yet started or who have left, against a PostgreSQL server of their own: offered,
// named and kept as People shows them to a role that doesn't see start and end dates.

import {
  drafts,
  fields,
  fieldValues,
  people,
  projects,
  proposals,
  recordChanges,
  valueField,
} from "@fathom/db";
import type { PlanChoices } from "@fathom/shared";
import { eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  added,
  addFeature,
  addPerson,
  addProject,
  addProposal,
  approve,
  approver,
  byName,
  closeProjectTests,
  planner,
  projectNamed,
  readPlan,
  send,
  startProjectTests,
  test,
  viewer,
} from "./test-projects.ts";
import { unique } from "./test-app.ts";

beforeAll(startProjectTests);
afterAll(closeProjectTests);

const ownersFor = async (who: { cookie: string }) => {
  const response = await test.request(
    who.cookie,
    "GET",
    "/api/projects/choices",
  );
  expect(response.statusCode).toBe(200);
  return response.json<PlanChoices>().owners.map(({ id }) => id);
};

// Someone not yet started, their name recorded as Fathom does on adding them, so the history can
// name them.
async function joining(): Promise<string> {
  const id = await addPerson();
  const [person] = await test.connection
    .update(people)
    .set({ startDate: "2999-01-01" })
    .where(eq(people.id, id))
    .returning({ name: people.preferredName });
  await recordChanges(test.connection, null, [
    {
      recordType: "person",
      recordId: id,
      action: "created",
      field: "preferredName",
      tier: "general",
      oldValue: null,
      newValue: String(person?.name),
    },
  ]);
  return id;
}

// A live project owned by someone not yet started.
async function ownedByJoining(): Promise<{ id: string; ownerId: string }> {
  const ownerId = await joining();
  const project = await addProject();
  await approve([{ type: "project", id: project.id }]);
  await test.connection
    .update(projects)
    .set({ ownerId })
    .where(eq(projects.id, project.id));
  return { id: project.id, ownerId };
}

describe("an owner not yet started", () => {
  it("is offered only to a role that sees start and end dates", async () => {
    const id = await joining();

    expect(await ownersFor(approver)).toContain(id);
    expect(await ownersFor(viewer)).not.toContain(id);
  });

  it("is named as no owner to a role that doesn't see start and end dates", async () => {
    const { id, ownerId } = await ownedByJoining();
    const ownerFor = async (cookie: string) =>
      (await readPlan(cookie)).projects.find((project) => project.id === id)
        ?.ownerId;

    expect(await ownerFor(approver.cookie)).toBe(ownerId);
    expect(await ownerFor(viewer.cookie)).toBeNull();
  });

  it("is kept when such a role saves the project naming no owner", async () => {
    const { id, ownerId } = await ownedByJoining();
    const project = await projectNamed(id);
    const saved = await send("PUT", `/api/projects/${id}`, {
      name: project.name,
      externalId: "P-9001",
      ownerId: null,
    });
    expect(saved.statusCode, saved.body).toBe(200);

    const drafted = (await readPlan(approver.cookie)).projects.find(
      (one) => one.id === id,
    );
    expect(drafted?.ownerId).toBe(ownerId);
  });

  it("is refused as a new owner from such a role, as no one in People", async () => {
    const hidden = await joining();
    const project = await addProject();
    const refused = await send("PUT", `/api/projects/${project.id}`, {
      name: project.name,
      ownerId: hidden,
    });
    expect(refused.statusCode).toBe(400);
  });

  it("is named nowhere in the change history to such a role", async () => {
    const hidden = await joining();
    const [person] = await test.connection
      .select({ name: people.preferredName })
      .from(people)
      .where(eq(people.id, hidden));
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    const response = await test.request(
      approver.cookie,
      "PUT",
      `/api/projects/${project.id}`,
      { name: project.name, ownerId: hidden },
      { publish: true },
    );
    expect(response.statusCode, response.body).toBe(200);
    const historyFor = async (cookie: string) =>
      (await test.request(cookie, "GET", "/api/changes")).body;

    expect(await historyFor(approver.cookie)).toContain(String(person?.name));
    expect(await historyFor(viewer.cookie)).not.toContain(String(person?.name));
  });

  it("is named as no owner of a proposal to such a role", async () => {
    const ownerId = await joining();
    const proposal = await addProposal();
    await approve([{ type: "proposal", id: proposal.id }]);
    await test.connection
      .update(proposals)
      .set({ ownerId })
      .where(eq(proposals.id, proposal.id));
    const ownerFor = async (cookie: string) =>
      (await readPlan(cookie)).proposals.find((one) => one.id === proposal.id)
        ?.ownerId;

    expect(await ownerFor(approver.cookie)).toBe(ownerId);
    expect(await ownerFor(viewer.cookie)).toBeNull();
  });

  // A live project with a published draft making someone not yet started its owner.
  async function draftedToJoining(): Promise<string> {
    const hidden = await joining();
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    const drafted = await test.request(
      approver.cookie,
      "PUT",
      `/api/projects/${project.id}`,
      { name: project.name, ownerId: hidden },
      { publish: true },
    );
    expect(drafted.statusCode, drafted.body).toBe(200);
    return project.id;
  }

  it("makes no draft to such a role of a draft that only gives them the project", async () => {
    const id = await draftedToJoining();
    const projectFor = async (cookie: string) =>
      (await readPlan(cookie)).projects.find((one) => one.id === id);

    expect((await projectFor(approver.cookie))?.draft?.changed).toContain(
      "ownerId",
    );
    const seen = await projectFor(viewer.cookie);
    expect(seen?.draft).toBeUndefined();
    expect(seen?.ownerId).toBeNull();
  });

  it("names to such a role no one who only gave them the project", async () => {
    // Given a draft giving them the project, then changing its name under another user
    const id = await draftedToJoining();
    const renamed = await send("PUT", `/api/projects/${id}`, {
      name: "Fictional Renamed Project",
      ownerId: null,
    });
    expect(renamed.statusCode, renamed.body).toBe(200);

    // When the role reads it, then only who renamed it is named
    const editorsFor = async (cookie: string) =>
      (await readPlan(cookie)).projects.find((one) => one.id === id)?.draft
        ?.editors;
    expect(await editorsFor(approver.cookie)).toHaveLength(2);
    expect(await editorsFor(viewer.cookie)).toHaveLength(1);
  });

  it("tells such a role nothing of who gave them the project, or when, beneath its own choice of owner", async () => {
    const id = await draftedToJoining();
    const { name } = await projectNamed(id);
    const chosen = await test.request(
      planner.cookie,
      "PUT",
      `/api/projects/${id}`,
      { name, ownerId: await addPerson() },
      { publish: false },
    );
    expect(chosen.statusCode, chosen.body).toBe(200);

    const draft = (await readPlan(planner.cookie)).projects.find(
      (one) => one.id === id,
    )?.draft;
    expect(draft?.editors).toHaveLength(1);
    expect(draft).not.toHaveProperty("shared");
  });

  it("can't be approved or rejected by such a role", async () => {
    const id = await draftedToJoining();
    const decider = await test.signedIn(["plan:view", "plan:approve"]);
    for (const asking of ["approval", "rejection"]) {
      const response = await test.request(
        decider.cookie,
        "POST",
        `/api/drafts/${asking}`,
        {
          records: [{ type: "project", id }],
          ...(asking === "rejection" ? { reason: "Fictional reason" } : {}),
        },
      );
      expect(response.statusCode, asking).toBe(403);
    }
  });

  it("marks a draft also renaming the project as one such a role can't approve", async () => {
    const id = await draftedToJoining();
    const drafted = (await readPlan(approver.cookie)).projects.find(
      (one) => one.id === id,
    );
    const renamed = await test.request(
      approver.cookie,
      "PUT",
      `/api/projects/${id}`,
      { name: unique("Fictional Renamed Project"), ownerId: drafted?.ownerId },
      { publish: true },
    );
    expect(renamed.statusCode, renamed.body).toBe(200);
    const decider = await test.signedIn(["plan:view", "plan:approve"]);

    const draft = (await readPlan(decider.cookie)).projects.find(
      (one) => one.id === id,
    )?.draft;
    expect(draft?.changed).toContain("name");
    expect(draft?.holdsUnseen).toBe(true);
  });

  it("marks a proposal's draft renaming it and giving it to them as one such a role can't approve", async () => {
    const hidden = await joining();
    const proposal = await addProposal();
    await approve([{ type: "proposal", id: proposal.id }]);
    const drafted = await test.request(
      approver.cookie,
      "PUT",
      `/api/proposals/${proposal.id}`,
      { name: unique("Fictional Renamed Proposal"), ownerId: hidden },
      { publish: true },
    );
    expect(drafted.statusCode, drafted.body).toBe(200);
    const decider = await test.signedIn(["plan:view", "plan:approve"]);

    const draft = (await readPlan(decider.cookie)).proposals.find(
      (one) => one.id === proposal.id,
    )?.draft;
    expect(draft?.changed).toContain("name");
    expect(draft?.holdsUnseen).toBe(true);
  });

  it("leaves a new project drafted with them readable to such a role, naming no owner", async () => {
    const hidden = await joining();
    const added = await test.request(
      approver.cookie,
      "POST",
      "/api/projects",
      { records: [{ name: "Fictional Future Project", ownerId: hidden }] },
      { publish: true },
    );
    expect(added.statusCode, added.body).toBe(201);

    const project = (await readPlan(viewer.cookie)).projects.find(
      ({ name }) => name === "Fictional Future Project",
    );
    expect(project?.ownerId).toBeNull();
  });

  it("is kept in another maker's draft when such a role saves the project as it is shown", async () => {
    const visible = await addPerson();
    const project = await addProject({ ownerId: visible });
    await approve([{ type: "project", id: project.id }]);
    const hidden = await joining();
    await test.request(
      approver.cookie,
      "PUT",
      `/api/projects/${project.id}`,
      { name: project.name, ownerId: hidden },
      { publish: true },
    );
    const shown = await projectNamed(project.id);
    expect(shown.ownerId).toBeNull();

    const saved = await send("PUT", `/api/projects/${project.id}`, {
      name: project.name,
      externalId: "P-9002",
      ownerId: shown.ownerId,
    });
    expect(saved.statusCode, saved.body).toBe(200);
    const drafted = (await readPlan(approver.cookie)).projects.find(
      ({ id }) => id === project.id,
    );
    expect(drafted?.ownerId).toBe(hidden);
  });

  // A live project with a published draft linking a new proposal owned by someone not yet started.
  async function linkingHiddenOwner(): Promise<string> {
    const hidden = await joining();
    const name = `Fictional Future Proposal ${hidden.slice(0, 8)}`;
    const proposal = await test.request(
      approver.cookie,
      "POST",
      "/api/proposals",
      { records: [{ name, ownerId: hidden }] },
      { publish: true },
    );
    expect(proposal.statusCode, proposal.body).toBe(201);
    const proposalId = String(
      (await readPlan(approver.cookie)).proposals.find(
        (one) => one.name === name,
      )?.id,
    );
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    const linked = await test.request(
      approver.cookie,
      "PUT",
      `/api/projects/${project.id}`,
      { name: project.name, proposalIds: [proposalId] },
      { publish: true },
    );
    expect(linked.statusCode, linked.body).toBe(200);
    return project.id;
  }

  const decide = async (asking: "approval" | "rejection", id: string) => {
    const decider = await test.signedIn(["plan:view", "plan:approve"]);
    return test.request(decider.cookie, "POST", `/api/drafts/${asking}`, {
      records: [{ type: "project", id }],
      ...(asking === "rejection" ? { reason: "Fictional reason" } : {}),
    });
  };

  it("can't be approved by such a role along with a draft that uses theirs", async () => {
    const id = await linkingHiddenOwner();
    expect((await decide("approval", id)).statusCode).toBe(403);
  });

  it("leaves such a role free to reject a draft that only uses theirs", async () => {
    const id = await linkingHiddenOwner();
    const response = await decide("rejection", id);
    expect(response.statusCode, response.body).toBe(200);
  });

  it("marks the new proposal, not the project's draft using it, for such a role", async () => {
    const id = await linkingHiddenOwner();
    const decider = await test.signedIn(["plan:view", "plan:approve"]);
    const plan = await readPlan(decider.cookie);
    const draft = plan.projects.find((one) => one.id === id)?.draft;
    const proposal = draft?.uses.find((used) => used.type === "proposal");

    expect(draft?.holdsUnseen).toBeUndefined();
    expect(
      plan.proposals.find((one) => one.id === proposal?.id)?.draft?.holdsUnseen,
    ).toBe(true);
  });

  it("leaves such a role free to clear an owner it sees", async () => {
    const visible = await addPerson();
    const project = await addProject({ ownerId: visible });
    const cleared = await send("PUT", `/api/projects/${project.id}`, {
      name: project.name,
      ownerId: null,
    });
    expect(cleared.statusCode, cleared.body).toBe(200);
    expect((await projectNamed(project.id)).ownerId).toBeNull();
  });
});

describe("an owner who has left", () => {
  // Each person's end date has passed, so only what names them puts them in the choices.
  async function leaver(): Promise<string> {
    const id = await addPerson();
    await test.connection
      .update(people)
      .set({ endDate: "2021-01-31" })
      .where(eq(people.id, id));
    return id;
  }

  // A column on Features, as an approval would leave it.
  async function featuresColumn(settings: object): Promise<string> {
    const id = randomUUID();
    await test.connection.insert(fields).values({
      id,
      tableName: "features",
      name: unique("Fictional Column"),
      visibility: "general",
      ...settings,
    });
    return id;
  }
  const linkingPeople = { type: "record", linkedTable: "people" };

  const draftOf = (
    recordType: string,
    recordId: string,
    changed: Record<string, unknown>,
  ) => ({ recordType, recordId, action: "changed" as const, fields: changed });

  it("is listed to a role that doesn't see start and end dates only while its plan names them", async () => {
    const [idle, ofProject, ofProposal, inProjectDraft, inProposalDraft] =
      await Promise.all([leaver(), leaver(), leaver(), leaver(), leaver()]);
    const [owned, drafted] = [await addProject(), await addProject()];
    const [bid, draftedBid] = [await addProposal(), await addProposal()];
    await approve([
      { type: "project", id: owned.id },
      { type: "project", id: drafted.id },
      { type: "proposal", id: bid.id },
      { type: "proposal", id: draftedBid.id },
    ]);
    await test.connection
      .update(projects)
      .set({ ownerId: ofProject })
      .where(eq(projects.id, owned.id));
    await test.connection
      .update(proposals)
      .set({ ownerId: ofProposal })
      .where(eq(proposals.id, bid.id));
    await test.connection
      .insert(drafts)
      .values([
        draftOf("project", drafted.id, { ownerId: inProjectDraft }),
        draftOf("proposal", draftedBid.id, { ownerId: inProposalDraft }),
      ]);
    const naming = [ofProject, ofProposal, inProjectDraft, inProposalDraft];

    expect(await ownersFor(approver)).toEqual(
      expect.arrayContaining([idle, ...naming]),
    );
    const listed = await ownersFor(viewer);
    expect(listed).toEqual(expect.arrayContaining(naming));
    expect(listed).not.toContain(idle);

    // A role that sees features but not the plan is sent no owner's name.
    const featuresOnly = await ownersFor(
      await test.signedIn(["features:view"]),
    );
    for (const id of [idle, ...naming]) expect(featuresOnly).not.toContain(id);
  });

  it("is listed for a user's own unpublished change, and not for anyone else's", async () => {
    const editing = async () => {
      const editor = await test.signedIn(["plan:view", "plan:edit"]);
      const ownerId = await addPerson();
      const project = await addProject();
      await approve([{ type: "project", id: project.id }]);
      const saved = await test.request(
        editor.cookie,
        "PUT",
        `/api/projects/${project.id}`,
        { name: project.name, ownerId },
        { publish: false },
      );
      expect(saved.statusCode, saved.body).toBe(200);
      return { editor, ownerId };
    };
    const [mine, theirs] = [await editing(), await editing()];
    await test.connection
      .update(people)
      .set({ endDate: "2021-01-31" })
      .where(inArray(people.id, [mine.ownerId, theirs.ownerId]));

    const listed = await ownersFor(mine.editor);
    expect(listed).toContain(mine.ownerId);
    expect(listed).not.toContain(theirs.ownerId);
  });

  it("is listed while a feature's or activity's Record column links to them, live or drafted, to a role that sees people", async () => {
    const [onFeature, onActivity, drafted, inNote] = await Promise.all([
      leaver(),
      leaver(),
      leaver(),
      leaver(),
    ]);
    const column = async (tableName: string) => {
      const id = randomUUID();
      await test.connection.insert(fields).values({
        id,
        tableName,
        name: unique("Fictional Reviewer"),
        type: "record",
        visibility: "general",
        linkedTable: "people",
      });
      return id;
    };
    const [feature, changed] = [await addFeature(), await addFeature()];
    await approve([
      { type: "feature", id: feature.id },
      { type: "feature", id: changed.id },
    ]);
    const project = await addProject();
    const name = unique("Fictional Activity");
    const activity = byName(
      (await added("activities", { name, projectId: project.id })).activities,
      name,
    );
    await approve([
      { type: "project", id: project.id },
      { type: "activity", id: activity.id },
    ]);
    const ofFeatures = await column("features");
    await test.connection.insert(fieldValues).values([
      {
        fieldId: ofFeatures,
        featureId: feature.id,
        linkedPersonId: onFeature,
      },
      {
        fieldId: await column("activities"),
        activityId: activity.id,
        linkedPersonId: onActivity,
      },
    ]);
    await test.connection.insert(drafts).values(
      draftOf("feature", changed.id, {
        [valueField(ofFeatures)]: { people: [drafted] },
        // An identifier typed in a note names nobody.
        note: `Ask ${inNote}`,
      }),
    );

    const listed = await ownersFor(
      await test.signedIn(["features:view", "people:view"]),
    );
    expect(listed).toEqual(
      expect.arrayContaining([onFeature, onActivity, drafted]),
    );
    expect(listed).not.toContain(inNote);
    const withoutPeople = await ownersFor(
      await test.signedIn(["features:view"]),
    );
    for (const id of [onFeature, onActivity, drafted])
      expect(withoutPeople).not.toContain(id);
  });

  it("can't be named by a role that doesn't see start and end dates, as an owner or in a Record column, as if they didn't exist", async () => {
    const [gone, current] = [await leaver(), await addPerson()];
    const columnName = unique("Fictional Mentor");
    const column = await featuresColumn({ ...linkingPeople, name: columnName });
    const owning = (ownerId: string) =>
      send("POST", "/api/projects", {
        records: [{ name: unique("Fictional Project"), ownerId }],
      });
    const linking = (person: string) =>
      send("POST", "/api/features", {
        records: [
          { name: unique("Fictional Feature"), linked: { [column]: [person] } },
        ],
      });

    for (const refused of [await owning(gone), await owning(randomUUID())]) {
      expect(refused.statusCode).toBe(400);
      expect(refused.body).toContain("Choose an owner from People.");
    }
    for (const refused of [await linking(gone), await linking(randomUUID())]) {
      expect(refused.statusCode).toBe(400);
      expect(refused.body).toContain(
        `${columnName} links to a record that no longer exists.`,
      );
    }
    expect((await owning(current)).statusCode).toBe(201);
    expect((await linking(current)).statusCode).toBe(201);
    expect(await ownersFor(planner)).not.toContain(gone);
  });

  it("gets the answer someone who doesn't exist gets, whatever else a request has wrong", async () => {
    const gone = await leaver();
    const column = await featuresColumn(linkingPeople);
    const textColumn = await featuresColumn({ type: "text" });
    const answer = async (person: string, body: object) => {
      const response = await send("POST", "/api/features", {
        records: [{ name: "Fictional Probe", ...body }],
      });
      return [response.statusCode, response.body.replaceAll(person, "")];
    };
    for (const bodyOf of [
      (person: string) => ({ linked: { [textColumn]: [person] } }),
      (person: string) => ({ linked: { [randomUUID()]: [person] } }),
      (person: string) => ({
        linked: { [column]: [person] },
        values: { [column]: [randomUUID()] },
      }),
    ]) {
      const nobody = randomUUID();
      const refused = await answer(gone, bodyOf(gone));
      expect(refused[0]).toBe(400);
      expect(refused).toEqual(await answer(nobody, bodyOf(nobody)));
    }
  });

  it("stays on a record that names them when a role that isn't told of them saves it", async () => {
    const gone = await leaver();
    const column = await featuresColumn(linkingPeople);
    const [feature, project, other] = [
      await addFeature(),
      await addProject(),
      await addProject(),
    ];
    await approve([
      { type: "feature", id: feature.id },
      { type: "project", id: project.id },
      { type: "project", id: other.id },
    ]);
    await test.connection
      .insert(fieldValues)
      .values({ fieldId: column, featureId: feature.id, linkedPersonId: gone });
    await test.connection
      .update(projects)
      .set({ ownerId: gone })
      .where(eq(projects.id, project.id));

    const saved = await send("PUT", `/api/features/${feature.id}`, {
      name: feature.name,
      description: "Fictional description",
      linked: { [column]: [gone] },
    });
    expect(saved.statusCode, saved.body).toBe(200);
    // Their plan names them already, so choosing them again tells the role nothing.
    const chosen = await send("PUT", `/api/projects/${other.id}`, {
      name: other.name,
      ownerId: gone,
    });
    expect(chosen.statusCode, chosen.body).toBe(200);
  });

  it("leaves a rejection naming them shown to a role that doesn't see start and end dates", async () => {
    // Given a project's draft giving it an owner, rejected
    const ownerId = await addPerson();
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    const drafted = await test.request(
      approver.cookie,
      "PUT",
      `/api/projects/${project.id}`,
      { name: project.name, ownerId },
      { publish: true },
    );
    expect(drafted.statusCode, drafted.body).toBe(200);
    const rejected = await test.request(
      approver.cookie,
      "POST",
      "/api/drafts/rejection",
      {
        records: [{ type: "project", id: project.id }],
        reason: "Fictional reason",
      },
    );
    expect(rejected.statusCode, rejected.body).toBe(200);
    const { changeSetId } = rejected.json<{ changeSetId: string }>();

    // When the owner leaves, and a General change to them is in the history the role reads too
    await test.connection
      .update(people)
      .set({ endDate: "2021-01-31" })
      .where(eq(people.id, ownerId));
    await recordChanges(test.connection, null, [
      {
        recordType: "person",
        recordId: ownerId,
        action: "changed",
        field: "preferredName",
        tier: "general",
        oldValue: null,
        newValue: "Fictional Leaver",
      },
    ]);

    // Then the rejection is still shown to a role that doesn't see start and end dates
    const { entries } = (
      await test.request(viewer.cookie, "GET", "/api/changes")
    ).json<{ entries: { id: string }[] }>();
    expect(entries.map(({ id }) => id)).toContain(changeSetId);
  });
});
