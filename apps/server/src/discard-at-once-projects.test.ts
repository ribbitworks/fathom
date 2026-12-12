// SPDX-License-Identifier: Apache-2.0

// Integration tests for discarding a published draft of the plan's records, which takes effect for
// everyone at once.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  addCustomer,
  addMilestone,
  addProject,
  approve,
  closeProjectTests,
  planner,
  projectNamed,
  readPlan,
  send,
  startProjectTests,
  test,
} from "./test-projects.ts";

beforeAll(startProjectTests);

afterAll(closeProjectTests);

const unpublishedCount = async () =>
  (await test.request(planner.cookie, "GET", "/api/unpublished")).json<{
    changes: unknown[];
  }>().changes.length;

describe("a project's published draft its maker discards", () => {
  it("goes for everyone at once", async () => {
    // Given a live project the planner renames, published
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    const renamed = await send("PUT", `/api/projects/${project.id}`, {
      name: unique("Fictional Published"),
    });
    expect(renamed.statusCode, renamed.body).toBe(200);

    // When the planner discards the rename
    const discarded = await send(
      "DELETE",
      `/api/records/project/${project.id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the project is as it is live, with nothing left to submit
    const shown = await projectNamed(project.id);
    expect(shown.name).toBe(project.name);
    expect(shown.draft).toBeUndefined();
    expect(await unpublishedCount()).toBe(0);
  });

  it("takes a waiting new record away at once", async () => {
    // Given a customer the planner adds, published and waiting
    const customer = await addCustomer();

    // When the planner discards it
    const discarded = await send(
      "DELETE",
      `/api/records/customer/${customer.id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then nobody reads it, and nothing is left to submit
    const read = (await readPlan()).customers.find(
      ({ id }) => id === customer.id,
    );
    expect(read).toBeUndefined();
    expect(await unpublishedCount()).toBe(0);
  });

  it("takes a waiting new milestone out of its project's dates at once", async () => {
    // Given a project with no milestones, and a milestone the planner adds to it, published
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    const before = (await projectNamed(project.id)).dates;
    await addMilestone(project.id, { date: "2027-09-01" });
    const plan = await readPlan();
    const milestone = plan.projects
      .find(({ id }) => id === project.id)
      ?.milestones.at(0);
    expect(milestone).toBeDefined();
    expect((await projectNamed(project.id)).dates).not.toEqual(before);

    // When the planner discards it
    const discarded = await send(
      "DELETE",
      `/api/records/milestone/${String(milestone?.id)}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the milestone is gone, and the project's dates are as without it
    const shown = await projectNamed(project.id);
    expect(shown.milestones.map(({ id }) => id)).not.toContain(milestone?.id);
    expect(shown.dates).toEqual(before);
  });
});
