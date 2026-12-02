// SPDX-License-Identifier: Apache-2.0

// Integration tests for the columns added to Proposals, against a PostgreSQL server of their own:
// proposals' values, drafted, approved and read with the plan, and the column rules that count
// proposals.

import {
  changes,
  drafts,
  fields,
  fieldValues,
  privateChanges,
} from "@fathom/db";
import {
  type AddedPlan,
  type Field,
  type ProjectPlan,
  type Proposal,
  proposalColumnKeys,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addList,
  closePlanColumnTests,
  planApprover as approver,
  planner,
  startPlanColumnTests,
  test,
} from "./test-plan-columns.ts";
import { errorOf, unique } from "./test-app.ts";

beforeAll(startPlanColumnTests);

afterAll(closePlanColumnTests);

const runbook = { address: "https://example.com/runbook", text: "" };

const approve = async (body: object) => {
  const response = await test.request(
    approver.cookie,
    "POST",
    "/api/drafts/approval",
    body,
  );
  expect(response.statusCode, response.body).toBe(200);
};

async function addColumn(body: object): Promise<Field> {
  const response = await test.request(
    planner.cookie,
    "POST",
    "/api/proposals/columns",
    { name: unique("Fictional Column"), ...body },
  );
  expect(response.statusCode, response.body).toBe(201);
  return response.json<{ field: Field }>().field;
}

async function liveColumn(body: object = {}): Promise<Field> {
  const field = await addColumn(body);
  await approve({ columns: [field.id] });
  return field;
}

const linkColumn = () => liveColumn({ type: "link", visibility: "general" });

async function readPlan(cookie = planner.cookie): Promise<ProjectPlan> {
  const response = await test.request(cookie, "GET", "/api/projects");
  expect(response.statusCode, response.body).toBe(200);
  return response.json<ProjectPlan>();
}

async function draftProposal(body: object = {}): Promise<Proposal> {
  const response = await test.request(
    planner.cookie,
    "POST",
    "/api/proposals",
    { records: [{ name: unique("Fictional Proposal"), ...body }] },
  );
  expect(response.statusCode, response.body).toBe(201);
  const { plan, ids } = response.json<AddedPlan>();
  return plan.proposals.find(({ id }) => id === ids[0]) as Proposal;
}

async function liveProposal(body: object = {}): Promise<Proposal> {
  const proposal = await draftProposal(body);
  await approve({ records: [{ type: "proposal", id: proposal.id }] });
  return proposal;
}

const heldBy = (proposalId: string) =>
  test.connection
    .select({ fieldId: fieldValues.fieldId })
    .from(fieldValues)
    .where(eq(fieldValues.proposalId, proposalId));

describe("a proposal's values in the columns added to Proposals", () => {
  it("are drafted with the proposal, read with Proposals' columns, and kept once approved", async () => {
    // Given a live column on Proposals
    const field = await linkColumn();

    // When a proposal is drafted with a value in it, and approved
    const proposal = await draftProposal({ links: { [field.id]: runbook } });
    await approve({ records: [{ type: "proposal", id: proposal.id }] });

    // Then the draft held the value, the plan names the column after the built-in ones, and the
    // value is kept as the proposal's
    expect(proposal.links[field.id]).toEqual(runbook);
    const { proposalColumns } = await readPlan();
    expect(proposalColumns.fields.map(({ id }) => id)).toContain(field.id);
    expect(proposalColumns.order.slice(0, proposalColumnKeys.length)).toEqual(
      proposalColumnKeys,
    );
    expect(await heldBy(proposal.id)).toEqual([{ fieldId: field.id }]);
  });

  it("show a changed value as the draft's, with the live one beside, keeping those not named", async () => {
    const field = await linkColumn();
    const other = await linkColumn();
    const proposal = await liveProposal({
      links: { [field.id]: runbook, [other.id]: runbook },
    });
    const changed = { address: "https://example.com/changed", text: "" };

    const response = await test.request(
      planner.cookie,
      "PUT",
      `/api/proposals/${proposal.id}`,
      {
        name: proposal.name,
        statusId: proposal.statusId,
        links: { [field.id]: changed },
      },
    );

    expect(response.statusCode, response.body).toBe(200);
    const shown = response
      .json<{ plan: ProjectPlan }>()
      .plan.proposals.find(({ id }) => id === proposal.id);
    expect(shown?.links).toEqual({ [field.id]: changed, [other.id]: runbook });
    expect(shown?.draft?.changed).toEqual([field.id]);
    expect(shown?.draft?.live.links).toEqual({ [field.id]: runbook });
  });

  it("are recorded as removed from each proposal when their column is removed", async () => {
    const field = await linkColumn();
    const proposal = await liveProposal({ links: { [field.id]: runbook } });

    const removed = await test.request(
      planner.cookie,
      "DELETE",
      `/api/proposals/columns/${field.id}`,
    );
    expect(removed.statusCode, removed.body).toBe(200);
    await approve({ columns: [field.id] });

    expect(await heldBy(proposal.id)).toEqual([]);
    const recorded = await test.connection
      .select({ action: changes.action })
      .from(changes)
      .where(
        and(
          eq(changes.recordId, proposal.id),
          eq(changes.field, `value:${field.id}`),
          eq(changes.draft, false),
        ),
      );
    expect(recorded.map(({ action }) => action)).toContain("changed");
  });
});

describe("a proposal given a value in a column only drafted to be added", () => {
  it("is approved with the column by an approver with Approve Plan alone", async () => {
    // Given a column drafted to be added to Proposals, and a proposal given a value in it
    const field = await addColumn({ type: "link", visibility: "general" });
    const proposal = await draftProposal({ links: { [field.id]: runbook } });
    const planApprover = await test.signedIn([
      "plan:approve",
      "plan:view",
      "people:view",
    ]);

    // When the proposal alone is approved
    const approved = await test.request(
      planApprover.cookie,
      "POST",
      "/api/drafts/approval",
      { records: [{ type: "proposal", id: proposal.id }] },
    );

    // Then the column is approved with it, holding the proposal's value
    expect(approved.statusCode, approved.body).toBe(200);
    const [live] = await test.connection
      .select({ id: fields.id })
      .from(fields)
      .where(eq(fields.id, field.id));
    expect(live).toEqual({ id: field.id });
    expect(await heldBy(proposal.id)).toEqual([{ fieldId: field.id }]);
  });
});

describe("reading Proposals' columns", () => {
  it("sends them only to those who see the plan", async () => {
    const field = await linkColumn();
    const featuresOnly = await test.signedIn(["features:view"]);
    const planOnly = await test.signedIn(["plan:view"]);

    expect(
      (await readPlan(planOnly.cookie)).proposalColumns.fields.map(
        ({ id }) => id,
      ),
    ).toContain(field.id);
    expect((await readPlan(featuresOnly.cookie)).proposalColumns).toEqual({
      fields: [],
      order: [],
      lists: [],
    });
  });

  it("finds a column on Proposals by its link", async () => {
    const field = await addColumn({ type: "link", visibility: "general" });

    const found = await test.request(
      planner.cookie,
      "GET",
      `/api/go/column/${String(field.keyNumber)}`,
    );

    expect(found.json()).toEqual({
      result: "found",
      kind: "column",
      id: field.id,
      table: "proposals",
    });
  });
});

describe("a column proposals hold values in", () => {
  it("cannot be required while proposals have no value in it", async () => {
    // Given a live proposal, and no drafts of proposals, which are refused first
    await liveProposal();
    for (const table of [drafts, privateChanges]) {
      await test.connection
        .delete(table)
        .where(eq(table.recordType, "proposal"));
    }

    const response = await test.request(
      planner.cookie,
      "POST",
      "/api/proposals/columns",
      {
        name: unique("Fictional Runbook"),
        type: "link",
        visibility: "general",
        required: true,
      },
    );

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toMatch(
      /proposals? ha(s|ve) no .+, so it cannot be required yet$/u,
    );
  });

  it("cannot link to a table", async () => {
    for (const linkedTable of ["people", "features"]) {
      const response = await test.request(
        planner.cookie,
        "POST",
        "/api/proposals/columns",
        {
          name: unique("Fictional Account Lead"),
          type: "record",
          visibility: "general",
          linkedTable,
        },
      );

      expect(errorOf(response)).toBe("Proposals columns can't link to records");
    }
  });

  it("cannot take one choice while a proposal has several", async () => {
    const { listId, choices } = await addList();
    const field = await liveColumn({ listId, multiple: true });
    await liveProposal({ values: { [field.id]: choices } });

    const response = await test.request(
      planner.cookie,
      "PUT",
      `/api/proposals/columns/${field.id}`,
      { name: field.name, listId, multiple: false },
    );

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      `1 proposal has several choices for ${field.name}, so it cannot take only one yet`,
    );
  });
});
