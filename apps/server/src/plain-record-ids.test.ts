// SPDX-License-Identifier: Apache-2.0

// Integration tests against a PostgreSQL server of a record's ID and description as plain text:
// refused with a hidden character when given or changed.

import { plainTextNeeded } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addingOne, errorOf, turned, unique } from "./test-app.ts";
import {
  addCustomer,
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

describe("a project's Project ID", () => {
  it("is refused with a hidden character when the project is added", async () => {
    const externalId = turned(unique("P"));

    const response = await send(
      "POST",
      "/api/projects",
      addingOne({ name: unique("Fictional Project"), externalId }),
    );

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(plainTextNeeded);
    expect(
      (await readPlan()).projects.map((one) => one.externalId),
    ).not.toContain(externalId);
  });

  it("is refused under the ID when changed to one with a hidden character", async () => {
    const project = await addProject({ externalId: unique("P") });
    await approve([{ type: "project", id: project.id }]);

    const response = await send("PUT", `/api/projects/${project.id}`, {
      name: project.name,
      externalId: turned(String(project.externalId)),
    });

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(plainTextNeeded);
    expect(response.json<{ field?: string }>().field).toBe("externalId");
    expect((await projectNamed(project.id)).draft).toBeUndefined();
  });
});

describe("a proposal's Proposal ID", () => {
  it("is refused with a hidden character when the proposal is added", async () => {
    const response = await send(
      "POST",
      "/api/proposals",
      addingOne({
        name: unique("Fictional Proposal"),
        externalId: turned(unique("Q")),
      }),
    );

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(plainTextNeeded);
  });
});

describe("a customer's description", () => {
  it("is refused with a hidden character when changed", async () => {
    const customer = await addCustomer();

    const response = await send("PUT", `/api/customers/${customer.id}`, {
      name: customer.name,
      description: turned("Fictional details"),
    });

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(plainTextNeeded);
    expect(response.json<{ field?: string }>().field).toBe("description");
  });
});
