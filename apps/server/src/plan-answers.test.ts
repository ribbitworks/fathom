// SPDX-License-Identifier: Apache-2.0

// Integration tests for the plan that removing a record, or discarding or resubmitting its draft,
// answers with, as the editor may read it; and a unit test for a plan that can't be read.

import type { PlanAnswer, ProjectPlan } from "@fathom/shared";
import type { FastifyRequest } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { planAnswers } from "./routes/plan-answers.ts";
import {
  rejectedInPlace,
  startTestApp,
  type TestApp,
  unique,
} from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const planOf = async (cookie: string, url: string): Promise<ProjectPlan> => {
  // Left unpublished, as the editor's page shows it.
  const response = await test.request(cookie, "DELETE", url, undefined, {
    publish: false,
  });
  expect(response.statusCode, response.body).toBeLessThan(300);
  return response.json<{ plan: ProjectPlan }>().plan;
};

const added = async (
  cookie: string,
  path: string,
  more: object = {},
): Promise<string> => {
  const response = await test.request(cookie, "POST", `/api/${path}`, {
    records: [{ name: unique("Fictional Record"), ...more }],
  });
  expect(response.statusCode, response.body).toBe(201);
  return String(response.json<{ ids: string[] }>().ids[0]);
};

const decide = async (id: string, how: "approval" | "rejection") => {
  const approver = await test.signedIn([
    "plan:view",
    "plan:approve",
    "features:view",
  ]);
  const response = await test.request(
    approver.cookie,
    "POST",
    `/api/drafts/${how}`,
    {
      records: [{ type: "customer", id }],
      ...(how === "rejection" ? { reason: "Fictional reason" } : {}),
    },
  );
  expect(response.statusCode, response.body).toBe(200);
};

describe("the plan a change to a record's draft answers with", () => {
  it.each([
    [
      "removing a live customer",
      "approval",
      (id: string) => `/api/customers/${id}`,
    ],
    [
      "discarding a customer's draft",
      undefined,
      (id: string) => `/api/records/customer/${id}/draft`,
    ],
    [
      "resubmitting a customer's rejected draft",
      "rejection",
      (id: string) => `/api/records/customer/${id}/draft/rejection`,
    ],
  ] as const)(
    "is what the same editor then reads, for %s",
    async (_name, decision, urlOf) => {
      const editor = await test.signedIn("product-manager");
      const id = await added(editor.cookie, "customers");
      if (decision === "rejection") {
        await rejectedInPlace(
          test,
          { type: "customer", id },
          "Fictional reason",
        );
      } else if (decision !== undefined) {
        await decide(id, decision);
      }

      const answered = await planOf(editor.cookie, urlOf(id));

      const read = await test.request(editor.cookie, "GET", "/api/projects");
      expect(answered).toEqual(read.json());
    },
  );

  it.each([
    [
      ["plan:view", "plan:edit"],
      "customers",
      "customer",
      "features",
      (plan: ProjectPlan) => plan.features,
    ],
    [
      ["features:view", "features:edit"],
      "features",
      "feature",
      "customers",
      (plan: ProjectPlan) => plan.customers,
    ],
  ] as const)(
    "leaves out records a role with only %j doesn't see",
    async (permissions, path, type, hidden, hiddenIn) => {
      const planner = await test.signedIn("product-manager");
      const unseen = await added(planner.cookie, hidden);
      const editor = await test.signedIn(permissions);
      for (const url of [
        `/api/${path}/${await added(editor.cookie, path)}`,
        `/api/records/${type}/${await added(editor.cookie, path)}/draft`,
      ]) {
        const plan = await planOf(editor.cookie, url);
        expect(hiddenIn(plan).map(({ id }) => id)).not.toContain(unseen);
      }
    },
  );
});

describe("removing what belongs to a project", () => {
  it.each([
    [
      "milestone",
      "milestones",
      { date: "2027-03-31" },
      (projectId: string, id: string) =>
        `/api/projects/${projectId}/milestones/${id}`,
    ],
    [
      "activity",
      "activities",
      {},
      (_projectId: string, id: string) => `/api/activities/${id}`,
    ],
  ] as const)(
    "answers with the plan the same editor then reads, for a %s",
    async (_type, path, more, urlOf) => {
      const editor = await test.signedIn("product-manager");
      const projectId = await added(editor.cookie, "projects");
      const id = await added(editor.cookie, path, { projectId, ...more });

      const answered = await planOf(editor.cookie, urlOf(projectId, id));

      const read = await test.request(editor.cookie, "GET", "/api/projects");
      expect(answered).toEqual(read.json());
    },
  );
});

describe("discarding a draft the plan doesn't hold", () => {
  it("answers with its change set alone", async () => {
    // Given a schedule only drafted to be added
    const configurer = await test.signedIn("workforce-administrator");
    const made = await test.request(
      configurer.cookie,
      "POST",
      "/api/release-streams",
      { name: unique("Fictional Schedule") },
    );
    expect(made.statusCode, made.body).toBe(201);
    const { stream } = made.json<{ stream: { id: string } }>();

    const response = await test.request(
      configurer.cookie,
      "DELETE",
      `/api/records/release-stream/${stream.id}/draft`,
    );

    expect(response.statusCode, response.body).toBe(200);
    expect(Object.keys(response.json<PlanAnswer>())).toEqual(["changeSetId"]);
  });
});

describe("a plan that can't be read after a change is saved", () => {
  it("leaves the plan out of the answer, so the change isn't reported as failed", async () => {
    const error = vi.fn();
    const failure = new Error("Fictional failure");
    const answer: PlanAnswer = await planAnswers({
      read: () => Promise.reject(failure),
    })({ log: { error } } as unknown as FastifyRequest, "set-1");

    expect(answer).toEqual({ changeSetId: "set-1" });
    expect(error).toHaveBeenCalledWith(
      { err: failure },
      "Data not read after a change",
    );
  });
});
