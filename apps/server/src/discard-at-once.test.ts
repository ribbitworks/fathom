// SPDX-License-Identifier: Apache-2.0

// Integration tests for discarding a published draft: it goes for everyone at once, with nothing
// left for its maker to submit, and another maker's part back as theirs.

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { builtInChoice, unique } from "./test-app.ts";
import {
  approver,
  closeFeatureTests,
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

const draftOf = async (id: string, cookie: string) =>
  (await readPlan(cookie)).features.find((feature) => feature.id === id)?.draft;

// The approver discards the feature's draft, submitting nothing.
async function discardDraft(id: string) {
  const discarded = await test.request(
    approver.cookie,
    "DELETE",
    `/api/records/feature/${id}/draft`,
    undefined,
    { publish: false },
  );
  expect(discarded.statusCode, discarded.body).toBe(200);
}

// Neither the planner nor the approver reads a draft of the feature, and the approver has no
// change left to submit.
async function expectNothingLeft(id: string) {
  expect(await draftOf(id, planner.cookie)).toBeUndefined();
  expect(await draftOf(id, approver.cookie)).toBeUndefined();
  await expectNothingToSubmit();
}

async function expectNothingToSubmit() {
  const left = await test.request(approver.cookie, "GET", "/api/unpublished");
  expect(left.json<{ changes: unknown[] }>().changes).toEqual([]);
}

describe("discarding a published draft", () => {
  it("takes it away for everyone at once, leaving its maker nothing to submit", async () => {
    // Given a live feature the approver renames, published
    const feature = await liveFeature();
    await put(
      feature.id,
      { name: unique("Fictional Published") },
      approver.cookie,
    );

    // When the approver discards the rename, submitting nothing
    await discardDraft(feature.id);

    // Then neither the planner nor the approver reads a draft, and the approver has no change left
    await expectNothingLeft(feature.id);
  });

  it("takes it away with its maker's private change over it", async () => {
    // Given a live feature the approver renames, published, then changes again privately
    const feature = await liveFeature();
    await put(
      feature.id,
      { name: unique("Fictional Published") },
      approver.cookie,
    );
    const changed = await test.request(
      approver.cookie,
      "PUT",
      `/api/features/${feature.id}`,
      { name: unique("Fictional Private") },
      { publish: false },
    );
    expect(changed.statusCode, changed.body).toBe(200);

    // When the approver discards the draft
    await discardDraft(feature.id);

    // Then neither reads a draft, and the approver has nothing left to submit
    await expectNothingLeft(feature.id);
  });

  it("gives another maker their part back as their own private change", async () => {
    // Given a live feature the planner gives a risk and the approver renames, each published
    const feature = await liveFeature();
    const riskId = await builtInChoice(test.connection, "feature-risks");
    const described = await put(feature.id, { name: feature.name, riskId });
    expect(described.statusCode, described.body).toBe(200);
    const renamed = await put(
      feature.id,
      { name: unique("Fictional Published"), riskId },
      approver.cookie,
    );
    expect(renamed.statusCode, renamed.body).toBe(200);

    // When the approver discards the draft
    await discardDraft(feature.id);

    // Then the planner has their risk back, privately, with the live name
    const planners = (await readPlan(planner.cookie)).features.find(
      (each) => each.id === feature.id,
    );
    expect(planners).toMatchObject({
      name: feature.name,
      riskId,
      draft: { unpublished: true },
    });

    // And the approver reads no draft, with nothing left to submit
    expect(await draftOf(feature.id, approver.cookie)).toBeUndefined();
    await expectNothingToSubmit();
  });

  it("puts it back where its maker's private change takes it back", async () => {
    // Given a live feature the approver renames, published, then privately names back
    const feature = await liveFeature();
    const published = unique("Fictional Published");
    await put(feature.id, { name: published }, approver.cookie);
    const takenBack = await test.request(
      approver.cookie,
      "PUT",
      `/api/features/${feature.id}`,
      { name: feature.name },
      { publish: false },
    );
    expect(takenBack.statusCode, takenBack.body).toBe(200);

    // When the approver discards the draft
    await discardDraft(feature.id);

    // Then the planner still reads the published rename, and the approver has nothing left
    const shown = (await readPlan(planner.cookie)).features.find(
      (each) => each.id === feature.id,
    );
    expect(shown?.name).toBe(published);
    await expectNothingToSubmit();
  });
});
