// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a project sends beside the published draft it
// stands over.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  addCustomer,
  addMilestone,
  addProject,
  approve,
  closeProjectTests,
  projectNamed,
  readPlan,
  send,
  startProjectTests,
} from "./test-projects.ts";

beforeAll(startProjectTests);

afterAll(closeProjectTests);

describe("a private change to a project over a published draft", () => {
  it("comes as taking that draft back, once its maker discards it privately", async () => {
    // Given a live project the planner renames, published
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    const published = unique("Fictional Published");
    const renamed = await send("PUT", `/api/projects/${project.id}`, {
      name: published,
    });
    expect(renamed.statusCode, renamed.body).toBe(200);

    // When the planner discards the rename privately
    const discarded = await send(
      "DELETE",
      `/api/records/project/${project.id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the planner reads a change holding nothing over the published rename
    expect((await projectNamed(project.id)).draft).toMatchObject({
      action: "changed",
      changed: [],
      unpublished: true,
      takesBack: true,
      shared: {
        fields: expect.objectContaining({ name: published }) as unknown,
      },
    });
    await send("POST", "/api/unpublished/discard");
  });

  it("comes as taking a waiting new record back, once its maker discards it privately", async () => {
    // Given a customer the planner adds, published and waiting
    const customer = await addCustomer();

    // When the planner discards it privately
    const discarded = await send(
      "DELETE",
      `/api/records/customer/${customer.id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the planner still reads it, as taking back the published addition
    const read = (await readPlan()).customers.find(
      ({ id }) => id === customer.id,
    );
    expect(read).toMatchObject({
      name: customer.name,
      draft: {
        action: "changed",
        changed: [],
        unpublished: true,
        takesBack: true,
        shared: {
          action: "created",
          fields: expect.objectContaining({ name: customer.name }) as unknown,
        },
      },
    });
    await send("POST", "/api/unpublished/discard");
  });

  it("leaves a waiting new milestone out of its project's dates, once its maker discards it privately", async () => {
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

    // When the planner discards it privately
    const discarded = await send(
      "DELETE",
      `/api/records/milestone/${String(milestone?.id)}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the milestone still shows, but the project's dates are as without it
    const shown = await projectNamed(project.id);
    expect(shown.milestones.map(({ id }) => id)).toContain(milestone?.id);
    expect(shown.dates).toEqual(before);
    await send("POST", "/api/unpublished/discard");
  });
});
