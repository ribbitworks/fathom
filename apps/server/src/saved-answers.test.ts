// SPDX-License-Identifier: Apache-2.0

// Tests what a saved change to a person answers with when the rows it touched can't be read.

import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { expect, it, vi } from "vitest";
import type { PeopleAccess } from "./data/people-access.ts";
import { peopleRoutes } from "./routes/people.ts";

const changeSetId = "80000000-0000-4000-8000-000000000001";

it("answers with its change set alone, so the saved change isn't reported as failed", async () => {
  // Given a save that works, and a read after it that fails
  const people = {
    update: vi.fn().mockResolvedValue(changeSetId),
    savedRows: vi.fn().mockRejectedValue(new Error("Fictional failure")),
  } as unknown as PeopleAccess;
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest("actor");
  await app.register(peopleRoutes(people));

  const response = await app.inject({
    method: "PATCH",
    url: "/api/people/90000000-0000-4000-8000-000000000001",
    payload: { preferredName: "Fictional Name" },
  });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json()).toEqual({ changeSetId });
  await app.close();
});
