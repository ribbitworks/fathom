// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a feature sends beside the published draft it
// stands over: that draft's action, state, values by column, makers, and reason once rejected.

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { rejectedInPlace, unique } from "./test-app.ts";
import {
  approver,
  closeFeatureTests,
  decide,
  featureRecords,
  liveFeature,
  planner,
  put,
  readPlan,
  startFeatureTests,
  test,
} from "./test-features.ts";

beforeAll(startFeatureTests);

afterAll(closeFeatureTests);

afterEach(async () => {
  for (const who of [planner, approver]) {
    await test.request(who.cookie, "POST", "/api/unpublished/discard");
  }
});

const sharedOf = async (id: string) =>
  (await readPlan()).features.find((feature) => feature.id === id)?.draft
    ?.shared;

describe("a private change to a feature over a published draft", () => {
  it("comes with that draft as everyone else sees it", async () => {
    // Given a live feature the approver renames, published
    const feature = await liveFeature();
    const published = unique("Fictional Published");
    const renamed = await put(feature.id, { name: published }, approver.cookie);
    expect(renamed.statusCode, renamed.body).toBe(200);

    // When the planner changes its name privately
    const mine = await test.request(
      planner.cookie,
      "PUT",
      `/api/features/${feature.id}`,
      { name: unique("Fictional Mine") },
      { publish: false },
    );
    expect(mine.statusCode, mine.body).toBe(200);

    // Then the planner's read sends the published rename beside it
    expect(await sharedOf(feature.id)).toEqual({
      action: "changed",
      state: "waiting",
      fields: expect.objectContaining({ name: published }) as unknown,
      changed: ["name"],
      changedBy: { name: expect.any(String) as unknown },
    });
  });

  it("names the reason of that draft rejected where it stands", async () => {
    // Given a live feature whose published rename is rejected where it stands
    const feature = await liveFeature();
    await put(
      feature.id,
      { name: unique("Fictional Published") },
      approver.cookie,
    );
    const reason = "Fictional reason for the rename";
    await rejectedInPlace(test, { type: "feature", id: feature.id }, reason);

    // When the planner changes it privately
    await test.request(
      planner.cookie,
      "PUT",
      `/api/features/${feature.id}`,
      { name: unique("Fictional Mine") },
      { publish: false },
    );

    // Then the rejected draft comes with its reason
    expect(await sharedOf(feature.id)).toMatchObject({
      state: "rejected",
      reason,
    });
  });

  it("comes as taking that draft back, once its maker discards it privately", async () => {
    // Given a live feature the approver renames, published
    const feature = await liveFeature();
    const published = unique("Fictional Published");
    await put(feature.id, { name: published }, approver.cookie);

    // When the approver discards the rename privately
    const discarded = await test.request(
      approver.cookie,
      "DELETE",
      `/api/records/feature/${feature.id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(200);

    // Then the approver reads a change holding nothing over the published rename
    const draft = (await readPlan(approver.cookie)).features.find(
      ({ id }) => id === feature.id,
    )?.draft;
    expect(draft).toMatchObject({
      action: "changed",
      changed: [],
      unpublished: true,
      takesBack: true,
      shared: {
        fields: expect.objectContaining({ name: published }) as unknown,
      },
    });
  });

  it("refuses discarding a feature with no draft, nor any change of the user's own", async () => {
    const feature = await liveFeature();
    const discarded = await test.request(
      approver.cookie,
      "DELETE",
      `/api/records/feature/${feature.id}/draft`,
      undefined,
      { publish: false },
    );
    expect(discarded.statusCode, discarded.body).toBe(404);
  });

  it("puts the published draft back once its maker discards their taking back of it", async () => {
    // Given a feature whose published rename the approver has taken back privately
    const feature = await liveFeature();
    const published = unique("Fictional Published");
    await put(feature.id, { name: published }, approver.cookie);
    const discard = () =>
      test.request(
        approver.cookie,
        "DELETE",
        `/api/records/feature/${feature.id}/draft`,
        undefined,
        { publish: false },
      );
    expect((await discard()).statusCode).toBe(200);

    // When the approver discards that again
    const again = await discard();

    // Then the published rename is back, with no change of their own
    expect(again.statusCode, again.body).toBe(200);
    const draft = (await readPlan(approver.cookie)).features.find(
      ({ id }) => id === feature.id,
    )?.draft;
    expect(draft).toMatchObject({ action: "changed", changed: ["name"] });
    expect(draft?.unpublished).toBeUndefined();
    expect(draft?.shared).toBeUndefined();
  });

  it("sends none once a rejection gives that draft back to its maker", async () => {
    // Given a live feature whose published rename is rejected, back with its maker
    const feature = await liveFeature();
    await put(
      feature.id,
      { name: unique("Fictional Published") },
      approver.cookie,
    );
    const rejected = await decide("rejection", {
      records: featureRecords(feature.id),
      reason: "Fictional reason for the rename",
    });
    expect(rejected.statusCode, rejected.body).toBe(200);

    // When the planner changes it privately
    await test.request(
      planner.cookie,
      "PUT",
      `/api/features/${feature.id}`,
      { name: unique("Fictional Mine") },
      { publish: false },
    );

    // Then nothing of the maker's rejected draft comes with it
    expect(await sharedOf(feature.id)).toBeUndefined();
  });
});
