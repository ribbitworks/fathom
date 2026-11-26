// SPDX-License-Identifier: Apache-2.0

// Integration tests for a feature's customers against a PostgreSQL server: who may give a feature
// customers, and the choices they come from.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { customersNeedPlan } from "./data/feature-field-editors.ts";
import { errorOf, unique } from "./test-app.ts";
import {
  test,
  planner,
  approver,
  featureLead,
  readPlan,
  post,
  put,
  liveFeature,
  shown,
  type Saved,
  closeFeatureTests,
  startFeatureTests,
} from "./test-features.ts";

beforeAll(startFeatureTests);
afterAll(closeFeatureTests);

describe("a feature's customers", () => {
  // A customer approved and live, to name on features.
  async function liveCustomer(): Promise<string> {
    const created = await test.request(
      planner.cookie,
      "POST",
      "/api/customers",
      { records: [{ name: unique("Fictional Customer") }] },
    );
    const { id } = created.json<Saved>().plan.customers.at(-1) as {
      id: string;
    };
    await test.request(approver.cookie, "POST", "/api/drafts/approval", {
      records: [{ type: "customer", id }],
    });
    return id;
  }

  it("are given only by a role that edits the plan, so a new feature with them is refused to the Feature Lead", async () => {
    const name = unique("Fictional Feature");
    const response = await post(
      { name, customerIds: [await liveCustomer()] },
      featureLead.cookie,
    );
    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(customersNeedPlan);
    expect((await readPlan()).features.map((one) => one.name)).not.toContain(
      name,
    );
  });

  it("are changed only by a role that edits the plan, leaving the feature as it was", async () => {
    const [first, second] = [await liveCustomer(), await liveCustomer()];
    const feature = await liveFeature({ customerIds: [first, second] });

    const changed = await put(
      feature.id,
      { name: feature.name, customerIds: [first] },
      featureLead.cookie,
    );

    expect(changed.statusCode).toBe(403);
    expect(errorOf(changed)).toBe(customersNeedPlan);
    const after = await shown(feature.id);
    // A feature keeps its customers sorted, as any set of records picked.
    expect(after.customerIds).toEqual([first, second].sort());
    expect(after.draft).toBeUndefined();
  });

  it("are kept when the Feature Lead changes the rest of a feature", async () => {
    const [first, second] = [await liveCustomer(), await liveCustomer()];
    const feature = await liveFeature({ customerIds: [first, second] });

    const renamed = await put(
      feature.id,
      { name: unique("Fictional Renamed"), customerIds: [second, first] },
      featureLead.cookie,
    );

    expect(renamed.statusCode, renamed.body).toBe(200);
    expect((await shown(feature.id)).customerIds).toEqual(
      [first, second].sort(),
    );
  });

  it("are kept as a planner's draft gives them when the Feature Lead renames the feature", async () => {
    const feature = await liveFeature();
    const customer = await liveCustomer();
    await put(feature.id, { name: feature.name, customerIds: [customer] });

    const renamed = await put(
      feature.id,
      { name: unique("Fictional Renamed"), customerIds: [customer] },
      featureLead.cookie,
    );

    expect(renamed.statusCode, renamed.body).toBe(200);
    expect((await shown(feature.id)).customerIds).toEqual([customer]);
  });

  it("drafted by a planner are discarded only by a role that edits the plan", async () => {
    const feature = await liveFeature();
    const customer = await liveCustomer();
    await put(feature.id, { name: feature.name, customerIds: [customer] });
    // The Feature Lead changes the draft too, so may discard it but for its customers
    await put(
      feature.id,
      { name: unique("Fictional Renamed"), customerIds: [customer] },
      featureLead.cookie,
    );
    const discard = (cookie: string) =>
      test.request(
        cookie,
        "DELETE",
        `/api/records/feature/${feature.id}/draft`,
      );

    const refused = await discard(featureLead.cookie);
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused)).toBe(customersNeedPlan);
    expect((await shown(feature.id)).customerIds).toEqual([customer]);

    expect((await discard(planner.cookie)).statusCode).toBe(200);
    expect((await shown(feature.id)).customerIds).toEqual([]);
  });

  it("rejected are resubmitted only while their maker edits the plan", async () => {
    // Given a planner's change of a feature's customers, rejected
    const maker = await test.signedIn("product-manager");
    const feature = await liveFeature();
    const customer = await liveCustomer();
    await put(
      feature.id,
      { name: feature.name, customerIds: [customer] },
      maker.cookie,
    );
    await test.request(approver.cookie, "POST", "/api/drafts/rejection", {
      records: [{ type: "feature", id: feature.id }],
      reason: "Fictional reason",
    });
    const resubmit = () =>
      test.request(
        maker.cookie,
        "DELETE",
        `/api/records/feature/${feature.id}/draft/rejection`,
      );

    // When its maker edits features but no longer the plan, then once they do again
    await test.holdOnly(maker.id, ["plan:view", "features:edit"]);
    const refused = await resubmit();
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused)).toBe(customersNeedPlan);
    await test.holdOnly(maker.id, ["plan:edit", "features:edit"]);
    expect((await resubmit()).statusCode).toBe(200);
  });

  it("are changed by the Product Manager", async () => {
    const feature = await liveFeature();
    const customer = await liveCustomer();
    expect(
      (
        await put(feature.id, {
          name: feature.name,
          customerIds: [customer],
        })
      ).statusCode,
    ).toBe(200);
    expect((await shown(feature.id)).customerIds).toEqual([customer]);
  });
});
