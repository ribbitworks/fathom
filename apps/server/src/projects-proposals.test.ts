// SPDX-License-Identifier: Apache-2.0

// Tests for proposals, against a PostgreSQL server of their own: what they keep and link to.

import { listItems, lists } from "@fathom/db";
import { and, asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testPosition, unique, errorOf } from "./test-app.ts";
import {
  test,
  type Saved,
  send,
  byName,
  addCustomer,
  addProject,
  addProposal,
  approve,
  statuses,
  startProjectTests,
  closeProjectTests,
} from "./test-projects.ts";

beforeAll(startProjectTests);

afterAll(closeProjectTests);

describe("proposals", () => {
  it("start in the first status offered, and keep theirs when a change does not name one", async () => {
    const found = await statuses();
    const proposal = await addProposal();
    expect(proposal.statusId).toBe(found.get("Open"));
    const response = await send("PUT", `/api/proposals/${proposal.id}`, {
      name: proposal.name,
    });
    expect(response.statusCode).toBe(200);
    const kept = byName(response.json<Saved>().plan.proposals, proposal.name);
    expect(kept.statusId).toBe(found.get("Open"));
  });

  it("move to any status from any other", async () => {
    const found = await statuses();
    const proposal = await addProposal({ statusId: found.get("Lost") });
    for (const label of ["Won", "Open", "Withdrawn"]) {
      const response = await send("PUT", `/api/proposals/${proposal.id}`, {
        name: proposal.name,
        statusId: found.get(label),
      });
      expect(response.statusCode).toBe(200);
    }
  });

  it("refuse a status that is not one of proposals'", async () => {
    const response = await send("POST", "/api/proposals", {
      records: [
        {
          name: unique("Fictional Proposal"),
          statusId: testPosition,
        },
      ],
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe("Choose a status from its list.");
  });

  it("refuse adding one when no status is offered", async () => {
    await test.connection
      .update(listItems)
      .set({ retired: true })
      .where(eq(listItems.id, String((await statuses()).get("Open"))));
    const rest = [...(await statuses()).values()];
    for (const id of rest) {
      await test.connection
        .update(listItems)
        .set({ retired: true })
        .where(eq(listItems.id, id));
    }
    const response = await send("POST", "/api/proposals", {
      records: [
        {
          name: unique("Fictional Proposal"),
        },
      ],
    });
    for (const id of rest) {
      await test.connection
        .update(listItems)
        .set({ retired: false })
        .where(eq(listItems.id, id));
    }
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "Proposal statuses needs a choice. Add one first.",
    );
  });

  it("keep a web link in the form it is kept, and refuse one Fathom does not accept", async () => {
    const proposal = await addProposal({ link: "example.com/bid" });
    expect(proposal.link).toBe("https://example.com/bid");
    const response = await send("POST", "/api/proposals", {
      records: [
        {
          name: unique("Fictional Proposal"),
          link: "javascript:alert(1)",
        },
      ],
    });
    expect(response.statusCode).toBe(400);
  });

  it("keep their names and Proposal IDs unique, ignoring letter case", async () => {
    const externalId = unique("PR");
    const proposal = await addProposal({ externalId });
    const sameName = await send("POST", "/api/proposals", {
      records: [
        {
          name: proposal.name.toUpperCase(),
        },
      ],
    });
    expect(errorOf(sameName)).toBe("Another proposal has that name.");
    const response = await send("POST", "/api/proposals", {
      records: [
        {
          name: unique("Fictional Proposal"),
          externalId: externalId.toUpperCase(),
        },
      ],
    });
    expect(errorOf(response)).toBe("Another proposal has that Proposal ID.");
  });

  it("cannot be removed while a project links to them", async () => {
    const proposal = await addProposal();
    await approve([{ type: "proposal", id: proposal.id }]);
    const project = await addProject({ proposalIds: [proposal.id] });
    const response = await send("DELETE", `/api/proposals/${proposal.id}`);
    expect(errorOf(response)).toBe(
      `This is used by the project ${project.name}; change that first.`,
    );
  });

  it("keep the customers they use from being removed", async () => {
    const customer = await addCustomer();
    await approve([{ type: "customer", id: customer.id }]);
    const proposal = await addProposal({ customerIds: [customer.id] });
    const response = await send("DELETE", `/api/customers/${customer.id}`);
    expect(errorOf(response)).toBe(
      `This is used by the proposal ${proposal.name}; change that first.`,
    );
  });

  it("keep their status from being removed from the list, live or in a draft", async () => {
    const list = await test.connection
      .select({ id: lists.id })
      .from(lists)
      .where(eq(lists.builtIn, "proposal-statuses"));
    const listId = String(list[0]?.id);
    const configurer = await test.signedIn("workforce-administrator");
    const choice = await test.request(
      configurer.cookie,
      "POST",
      `/api/lists/${listId}/choices`,
      { choices: [{ label: unique("Fictional Status") }] },
    );
    expect(choice.statusCode).toBe(201);
    await test.approveLists();
    const [added] = await test.connection
      .select({ id: listItems.id })
      .from(listItems)
      .where(and(eq(listItems.listId, listId), eq(listItems.retired, false)))
      .orderBy(asc(listItems.position))
      .then((rows) => rows.slice(-1));
    const proposal = await addProposal({ statusId: added?.id });
    const drafted = await test.request(
      configurer.cookie,
      "DELETE",
      `/api/lists/${listId}/choices/${String(added?.id)}`,
    );
    expect(drafted.statusCode).toBe(409);
    await approve([{ type: "proposal", id: proposal.id }]);
    const live = await test.request(
      configurer.cookie,
      "DELETE",
      `/api/lists/${listId}/choices/${String(added?.id)}`,
    );
    expect(live.statusCode).toBe(409);
  });
});
