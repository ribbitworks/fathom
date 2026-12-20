// SPDX-License-Identifier: Apache-2.0

// Tests for customers, and projects with their milestones, against a PostgreSQL server of their own:
// reading them, who may change them, and what they keep and link to.

import { milestones, projects } from "@fathom/db";
import { noteLength } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  missingRecord as missing,
  unique,
  errorOf,
  ok,
  sender,
} from "./test-app.ts";
import {
  test,
  approver,
  viewer,
  readPlan,
  send,
  added,
  byName,
  addCustomer,
  addProject,
  addProposal,
  addFeature,
  addMilestone,
  approve,
  reject,
  projectNamed,
  addPerson,
  startProjectTests,
  closeProjectTests,
} from "./test-projects.ts";

beforeAll(startProjectTests);

afterAll(closeProjectTests);

describe("reading", () => {
  it("shows the plan's records, and whether the reader may change them", async () => {
    const customer = await addCustomer();
    const plan = await readPlan(viewer.cookie);
    expect(plan.canEdit).toBe(false);
    expect(plan.customers.some(({ id }) => id === customer.id)).toBe(true);
    expect((await readPlan()).canEdit).toBe(true);
  });

  it("sends features only to those who see them, and the plan's other records only to those who see the plan", async () => {
    const project = await addProject();
    const customer = await addCustomer();
    const feature = await addFeature();
    const featuresOnly = await test.signedIn(["features:view"]);
    const planOnly = await test.signedIn(["plan:view"]);
    const ids = (records: readonly { id: string }[]) =>
      records.map(({ id }) => id);

    const features = await readPlan(featuresOnly.cookie);
    expect(ids(features.features)).toContain(feature.id);
    expect(features.featureColumns).toEqual((await readPlan()).featureColumns);
    expect(ids(features.projects)).not.toContain(project.id);
    expect(ids(features.customers)).not.toContain(customer.id);
    expect(features.proposals).toEqual([]);

    const plan = await readPlan(planOnly.cookie);
    expect(ids(plan.projects)).toContain(project.id);
    expect(ids(plan.customers)).toContain(customer.id);
    expect(ids(plan.features)).not.toContain(feature.id);
    expect(plan.featureColumns).toEqual({ fields: [], order: [], lists: [] });
  });

  it("lists live records by name, then those drafted to be added", async () => {
    const later = await addCustomer(unique("Fictional Zed"));
    const earlier = await addCustomer(unique("Fictional Abe"));
    await approve([
      { type: "customer", id: later.id },
      { type: "customer", id: earlier.id },
    ]);
    const drafted = await addCustomer(unique("Fictional Aaron"));
    const order = (await readPlan()).customers.map(({ id }) => id);
    expect(order.indexOf(earlier.id)).toBeLessThan(order.indexOf(later.id));
    expect(order.indexOf(later.id)).toBeLessThan(order.indexOf(drafted.id));
  });
});

describe("customers", () => {
  it("are drafted, changed, and approved", async () => {
    const customer = await addCustomer();
    expect(customer.draft?.action).toBe("created");
    const renamed = unique("Fictional Renamed Customer");
    const response = await send("PUT", `/api/customers/${customer.id}`, {
      name: renamed,
    });
    expect(response.statusCode).toBe(200);
    await approve([{ type: "customer", id: customer.id }]);
    const live = byName((await readPlan()).customers, renamed);
    expect(live.draft).toBeUndefined();
  });

  it("keep a description and a note as given", async () => {
    const name = unique("Fictional Described Customer");
    const { customers } = await added("customers", {
      name,
      description: "Island ferry line",
      note: "**Pilot** at the north quay first.",
    });

    const customer = byName(customers, name);
    expect([customer.description, customer.note]).toEqual([
      "Island ferry line",
      "**Pilot** at the north quay first.",
    ]);
  });

  it("keep a blank note as none", async () => {
    const customer = await addCustomer();

    await send("PUT", `/api/customers/${customer.id}`, {
      name: customer.name,
      note: " ",
    });

    expect(byName((await readPlan()).customers, customer.name).note).toBeNull();
  });

  it("refuses a customer's note a note may not hold", async () => {
    const response = await send("POST", "/api/customers", {
      records: [
        {
          name: unique("Fictional Customer"),
          note: "a".repeat(noteLength + 1),
        },
      ],
    });
    expect(response.statusCode).toBe(400);
  });

  it("refuses a name taken, ignoring letter case", async () => {
    const customer = await addCustomer();
    const response = await send("POST", "/api/customers", {
      records: [
        {
          name: customer.name.toUpperCase(),
        },
      ],
    });
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe("Another customer has that name.");
  });

  it("refuses changing one that does not exist", async () => {
    const response = await send("PUT", `/api/customers/${missing}`, {
      name: unique("Fictional Nobody"),
    });
    expect(response.statusCode).toBe(404);
  });

  it("are removed as a draft that cannot be changed, only discarded", async () => {
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    const removed = await send("DELETE", `/api/customers/${customer.id}`);
    expect(removed.statusCode).toBe(200);
    const changed = await send("PUT", `/api/customers/${customer.id}`, {
      name: unique("Fictional Changed"),
    });
    expect(changed.statusCode).toBe(409);
    const discarded = await send(
      "DELETE",
      `/api/records/customer/${customer.id}/draft`,
    );
    expect(discarded.statusCode).toBe(200);
    await send("DELETE", `/api/customers/${customer.id}`);
    await approve([{ type: "customer", id: customer.id }]);
    expect(
      (await readPlan()).customers.some(({ id }) => id === customer.id),
    ).toBe(false);
  });

  it("removing one only drafted to be added discards its draft", async () => {
    const customer = await addCustomer();
    const response = await send("DELETE", `/api/customers/${customer.id}`);
    expect(response.statusCode).toBe(200);
    expect(
      (await readPlan()).customers.some(({ id }) => id === customer.id),
    ).toBe(false);
  });

  it("cannot be removed while a project uses it", async () => {
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    const project = await addProject({ customerIds: [customer.id] });
    const response = await send("DELETE", `/api/customers/${customer.id}`);
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      `This is used by the project ${project.name}; change that first.`,
    );
  });

  it("cannot be removed while a project whose removal was rejected uses it", async () => {
    // Given a project naming the customer, whose removal an Approver rejected
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    const project = await addProject({ customerIds: [customer.id] });
    await approve([{ type: "project", id: project.id }]);
    await send("DELETE", `/api/projects/${project.id}`);
    await reject([{ type: "project", id: project.id }]);

    // When the customer is removed
    const response = await send("DELETE", `/api/customers/${customer.id}`);

    // Then it is refused, naming the project and what to do with it
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      `This is used by the project ${project.name}, whose removal was rejected; send that draft again or discard it first.`,
    );
  });

  it("names no feature using it to a role that can't see features", async () => {
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    const feature = await send("POST", "/api/features", {
      records: [
        {
          name: unique("Fictional Feature"),
          customerIds: [customer.id],
        },
      ],
    });
    expect(feature.statusCode).toBe(201);
    const editor = await test.signedIn(["plan:edit"]);
    const response = await test.request(
      editor.cookie,
      "DELETE",
      `/api/customers/${customer.id}`,
    );
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "This is used by a feature; change that first.",
    );
  });

  it("cannot be approved removed while a project still uses it", async () => {
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    await send("DELETE", `/api/customers/${customer.id}`);
    // Saved before the removal was drafted would be refused, so the project links to it live.
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    await test.connection
      .update(projects)
      .set({ customerIds: [customer.id] })
      .where(eq(projects.id, project.id));
    const response = await test.request(
      approver.cookie,
      "POST",
      "/api/drafts/approval",
      { records: [{ type: "customer", id: customer.id }] },
    );
    expect(response.statusCode).toBe(409);
  });
});

describe("projects", () => {
  it("cannot be approved removed while a live milestone not removed with it still links", async () => {
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    await send("DELETE", `/api/projects/${project.id}`);
    // Added after the removal was drafted, so the removal does not take it, and the database's own
    // link would refuse deleting the project if the rule were judged after the deletes.
    await test.connection.insert(milestones).values({
      projectId: project.id,
      name: "Fictional Late Milestone",
      date: "2030-01-01",
    });
    const response = await test.request(
      approver.cookie,
      "POST",
      "/api/drafts/approval",
      { records: [{ type: "project", id: project.id }] },
    );
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toContain("Fictional Late Milestone");
  });

  it("use the drafts of customers and proposals only drafted to be added, approved with them", async () => {
    const customer = await addCustomer();
    const proposal = await addProposal();
    const project = await addProject({
      customerIds: [customer.id, customer.id],
      proposalIds: [proposal.id],
    });
    expect(project.customerIds).toEqual([customer.id]);
    expect(project.draft?.uses).toEqual(
      expect.arrayContaining([
        { type: "customer", id: customer.id },
        { type: "proposal", id: proposal.id },
      ]),
    );
    await approve([{ type: "project", id: project.id }]);
    const plan = await readPlan();
    expect(byName(plan.customers, customer.name).draft).toBeUndefined();
    expect(byName(plan.proposals, proposal.name).draft).toBeUndefined();
  });

  it("refuse a customer that does not exist", async () => {
    const response = await send("POST", "/api/projects", {
      records: [
        {
          name: unique("Fictional Project"),
          customerIds: [missing],
        },
      ],
    });
    expect(response.statusCode).toBe(404);
  });

  it("refuse a customer drafted to be removed", async () => {
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    await send("DELETE", `/api/customers/${customer.id}`);
    const response = await send("POST", "/api/projects", {
      records: [
        {
          name: unique("Fictional Project"),
          customerIds: [customer.id],
        },
      ],
    });
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      `This links to the customer ${customer.name}, which is drafted to be removed. Discard that draft first.`,
    );
  });

  it("take a customer whose removal was rejected, as it stays", async () => {
    // Given a customer whose removal an Approver rejected
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    await send("DELETE", `/api/customers/${customer.id}`);
    await reject([{ type: "customer", id: customer.id }]);

    // When a project naming it is added
    const response = await send("POST", "/api/projects", {
      records: [
        { name: unique("Fictional Project"), customerIds: [customer.id] },
      ],
    });

    // Then it is saved
    expect(response.statusCode).toBe(201);
  });

  it("take a customer whose removal was rejected while another holds unpublished changes", async () => {
    // Given a customer whose removal an Approver rejected, and another editor's unpublished change
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    await send("DELETE", `/api/customers/${customer.id}`);
    await reject([{ type: "customer", id: customer.id }]);
    const other = await test.signedIn(["plan:edit"]);
    const held = await test.request(
      other.cookie,
      "POST",
      "/api/customers",
      { records: [{ name: unique("Fictional Customer") }] },
      { publish: false },
    );
    expect(held.statusCode).toBe(201);

    // When a project naming the customer is added
    const response = await send("POST", "/api/projects", {
      records: [
        { name: unique("Fictional Project"), customerIds: [customer.id] },
      ],
    });

    // Then it is saved, as the other's changes leave the customer in place too
    expect(response.statusCode).toBe(201);
    await test.request(other.cookie, "POST", "/api/unpublished/discard");
  });

  it("keep their names and Project IDs unique, ignoring letter case, but share having none", async () => {
    const externalId = unique("P");
    const project = await addProject({ externalId });
    expect(project.externalId).toBe(externalId);
    const sameId = await send("POST", "/api/projects", {
      records: [
        {
          name: unique("Fictional Project"),
          externalId: externalId.toLowerCase(),
        },
      ],
    });
    expect(errorOf(sameId)).toBe("Another project has that Project ID.");
    const sameName = await send("POST", "/api/projects", {
      records: [
        {
          name: project.name.toLowerCase(),
        },
      ],
    });
    expect(errorOf(sameName)).toBe("Another project has that name.");
    await addProject({ externalId: "" });
    expect((await addProject()).externalId).toBeNull();
  });

  it("are owned by one of People", async () => {
    const ownerId = await addPerson();
    const project = await addProject({ ownerId });
    expect(project.ownerId).toBe(ownerId);
    const response = await send("PUT", `/api/projects/${project.id}`, {
      name: project.name,
      ownerId: missing,
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe("Choose an owner from People.");
  });

  it("refuse changing one that does not exist", async () => {
    const response = await send("PUT", `/api/projects/${missing}`, {
      name: unique("Fictional Nobody"),
    });
    expect(response.statusCode).toBe(404);
  });

  it("can't be removed while a milestone whose removal was rejected stays", async () => {
    // Given a project with a milestone whose removal an Approver rejected
    const project = await addProject();
    await addMilestone(project.id, { date: "2027-01-04" });
    const drafted = await projectNamed(project.id);
    const milestone = drafted.milestones[0] as { id: string };
    await approve([
      { type: "project", id: project.id },
      { type: "milestone", id: milestone.id },
    ]);
    await send(
      "DELETE",
      `/api/projects/${project.id}/milestones/${milestone.id}`,
    );
    await reject([{ type: "milestone", id: milestone.id }]);

    // When the project is removed
    const response = await send("DELETE", `/api/projects/${project.id}`);

    // Then it is refused, as the Approver kept the milestone
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toContain("whose removal was rejected");
  });

  it("are removed with their milestones, approved and discarded together", async () => {
    const project = await addProject();
    await addMilestone(project.id, { date: "2027-01-04" });
    await addMilestone(project.id, { date: "2027-02-01" });
    const drafted = await projectNamed(project.id);
    await approve([
      { type: "project", id: project.id },
      ...drafted.milestones.map(({ id }) => ({ type: "milestone", id })),
    ]);
    // A milestone only drafted to be added goes with the project's removal, as does one already
    // drafted to be removed.
    await addMilestone(project.id, { date: "2027-03-01" });
    await send(
      "DELETE",
      `/api/projects/${project.id}/milestones/${String(drafted.milestones[1]?.id)}`,
    );
    expect(
      (await send("DELETE", `/api/projects/${project.id}`)).statusCode,
    ).toBe(200);
    const removing = await projectNamed(project.id);
    expect(removing.draft?.action).toBe("deleted");
    expect(removing.milestones).toHaveLength(2);
    expect(removing.draft?.uses).toHaveLength(2);
    for (const milestone of removing.milestones) {
      expect(milestone.draft?.uses).toEqual([
        { type: "project", id: project.id },
      ]);
    }
    const discarded = await send(
      "DELETE",
      `/api/records/milestone/${String(removing.milestones[0]?.id)}/draft`,
    );
    expect(discarded.statusCode).toBe(200);
    const restored = await projectNamed(project.id);
    expect(restored.draft).toBeUndefined();
    expect(restored.milestones.every(({ draft }) => draft === undefined)).toBe(
      true,
    );
    await send("DELETE", `/api/projects/${project.id}`);
    await approve([{ type: "project", id: project.id }]);
    expect(await projectNamed(project.id)).toBeUndefined();
  });

  it("stay private with their milestones while another's waiting draft holds one, counting both as waiting", async () => {
    // Given a live project whose milestone another account's submitted draft renames
    const project = await addProject();
    await addMilestone(project.id, { date: "2027-01-04" });
    const id = String((await projectNamed(project.id)).milestones[0]?.id);
    await approve([
      { type: "project", id: project.id },
      { type: "milestone", id },
    ]);
    const other = await test.signedIn("product-manager");
    await ok(
      await sender(() => test)(
        other,
        "PUT",
        `/api/projects/${project.id}/milestones/${id}`,
        { name: unique("Fictional Milestone"), date: "2027-01-04" },
      ),
    );

    // And the project privately removed, with its milestone
    await ok(
      await send("DELETE", `/api/projects/${project.id}`, undefined, {
        publish: false,
      }),
    );

    // When the removal is submitted
    const chosen = {
      drafts: { records: [{ type: "project", id: project.id }] },
    };
    const response = await send("POST", "/api/unpublished/publish", chosen);

    // Then nothing is submitted, and the project waits with the milestone it goes with
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ total: 0, left: 0, waiting: 2 });
    await ok(await send("POST", "/api/unpublished/discard", chosen));
    await approve([{ type: "milestone", id }]);
  });

  it("only drafted to be added are discarded with their milestones", async () => {
    const project = await addProject();
    await addMilestone(project.id, { date: "2027-01-04" });
    const response = await send("DELETE", `/api/projects/${project.id}`);
    expect(response.statusCode).toBe(200);
    expect(await projectNamed(project.id)).toBeUndefined();
  });
});

describe("milestones", () => {
  it("give their project its dates, with the live dates beside while drafts change them", async () => {
    const project = await addProject();
    expect(project.dates).toEqual({
      first: null,
      last: null,
      nextDelivery: null,
    });
    await addMilestone(project.id, {
      date: "2001-01-01",
      customerDelivery: true,
    });
    await addMilestone(project.id, {
      date: "2999-06-01",
      customerDelivery: true,
    });
    await addMilestone(project.id, { name: "Fictional B", date: "2999-12-01" });
    await addMilestone(project.id, { name: "Fictional A", date: "2999-12-01" });
    const drafted = await projectNamed(project.id);
    expect(drafted.dates).toEqual({
      first: "2001-01-01",
      last: "2999-12-01",
      nextDelivery: "2999-06-01",
    });
    expect(drafted.liveDates).toEqual({
      first: null,
      last: null,
      nextDelivery: null,
    });
    expect(drafted.milestones.map(({ date }) => date)).toEqual([
      "2001-01-01",
      "2999-06-01",
      "2999-12-01",
      "2999-12-01",
    ]);
    expect(drafted.milestones.at(-1)?.name).toBe("Fictional B");
    await approve([
      { type: "project", id: project.id },
      ...drafted.milestones.map(({ id }) => ({ type: "milestone", id })),
    ]);
    const live = await projectNamed(project.id);
    expect(live.liveDates).toBeUndefined();
    for (const { id } of live.milestones.slice(-2)) {
      await send("DELETE", `/api/projects/${project.id}/milestones/${id}`);
    }
    expect((await projectNamed(project.id)).dates.last).toBe("2999-06-01");
  });

  it("are changed within their project only", async () => {
    const project = await addProject();
    const other = await addProject();
    await addMilestone(project.id, { date: "2027-01-04" });
    const [milestone] = (await projectNamed(project.id)).milestones;
    const body = { name: "Fictional Moved", date: "2027-05-03" };
    const elsewhere = await send(
      "PUT",
      `/api/projects/${other.id}/milestones/${String(milestone?.id)}`,
      body,
    );
    expect(elsewhere.statusCode).toBe(404);
    const changed = await send(
      "PUT",
      `/api/projects/${project.id}/milestones/${String(milestone?.id)}`,
      { ...body, customerDelivery: true },
    );
    expect(changed.statusCode).toBe(200);
    expect((await projectNamed(project.id)).milestones[0]).toMatchObject({
      name: "Fictional Moved",
      date: "2027-05-03",
      customerDelivery: true,
    });
    const removedElsewhere = await send(
      "DELETE",
      `/api/projects/${other.id}/milestones/${String(milestone?.id)}`,
    );
    expect(removedElsewhere.statusCode).toBe(404);
  });

  it("refuse a project that does not exist", async () => {
    const response = await send("POST", "/api/milestones", {
      records: [
        { projectId: missing, name: "Fictional Orphan", date: "2027-01-04" },
      ],
    });
    expect(response.statusCode).toBe(404);
  });

  it("are removed alone as a draft", async () => {
    const project = await addProject();
    await addMilestone(project.id, { date: "2027-01-04" });
    const drafted = await projectNamed(project.id);
    await approve([
      { type: "project", id: project.id },
      { type: "milestone", id: String(drafted.milestones[0]?.id) },
    ]);
    const id = String(drafted.milestones[0]?.id);
    const response = await send(
      "DELETE",
      `/api/projects/${project.id}/milestones/${id}`,
    );
    expect(response.statusCode).toBe(200);
    expect((await projectNamed(project.id)).milestones[0]?.draft).toMatchObject(
      { action: "deleted", uses: [] },
    );
  });
});
