// SPDX-License-Identifier: Apache-2.0

// Integration tests for a proposal's typed effort: kept in hours through drafting and approval,
// cleared back to none, and refused below none.

import { proposals } from "@fathom/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addProposal,
  approve,
  byName,
  closeProjectTests,
  readPlan,
  send,
  startProjectTests,
  test,
} from "./test-projects.ts";

beforeAll(startProjectTests);

afterAll(closeProjectTests);

async function storedHours(id: string) {
  const [stored] = await test.connection
    .select({ estimateHours: proposals.estimateHours })
    .from(proposals)
    .where(eq(proposals.id, id));
  return stored?.estimateHours;
}

describe("a proposal's typed effort", () => {
  it("is kept in hours, drafted and approved, and cleared to none", async () => {
    const proposal = await addProposal({ estimateHours: 2400 });
    expect(proposal.estimateHours).toBe(2400);

    await approve([{ type: "proposal", id: proposal.id }]);
    expect(await storedHours(proposal.id)).toBe(2400);
    expect(
      byName((await readPlan()).proposals, proposal.name).estimateHours,
    ).toBe(2400);

    const cleared = await send("PUT", `/api/proposals/${proposal.id}`, {
      name: proposal.name,
      estimateHours: null,
    });
    expect(cleared.statusCode).toBe(200);
    await approve([{ type: "proposal", id: proposal.id }]);
    expect(await storedHours(proposal.id)).toBeNull();
    expect(
      byName((await readPlan()).proposals, proposal.name).estimateHours,
    ).toBeNull();
  });

  it("is none when a proposal is added without one", async () => {
    expect((await addProposal()).estimateHours).toBeNull();
  });

  it("is refused below none", async () => {
    const response = await send("POST", "/api/proposals", {
      records: [{ name: "Fictional Proposal Below None", estimateHours: -1 }],
    });
    expect(response.statusCode).toBe(400);
  });
});
