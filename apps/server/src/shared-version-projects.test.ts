// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a project sends beside the published draft it
// stands over.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  addProject,
  approve,
  closeProjectTests,
  projectNamed,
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
});
