// SPDX-License-Identifier: Apache-2.0

// Integration tests for a feature's own colour against a PostgreSQL server: who may choose it, that
// it is saved at once rather than drafted, and that one given on adding a feature is kept once the
// feature is approved.

import { features } from "@fathom/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { colourNeedsTeamEditors } from "./data/feature-field-editors.ts";
import { errorOf, missingRecord, unique } from "./test-app.ts";
import {
  approved,
  closeFeatureTests,
  draftFeature,
  featureLead,
  liveFeature,
  liveTeam,
  planner,
  post,
  put,
  readPlan,
  shown,
  startFeatureTests,
  test,
} from "./test-features.ts";

beforeAll(startFeatureTests);
afterAll(closeFeatureTests);

const colour = (id: string, value: unknown, cookie = featureLead.cookie) =>
  test.request(cookie, "PUT", `/api/features/${id}/colour`, { colour: value });

describe("a feature's colour", () => {
  it("is offered to those who change feature teams, not to others who edit features", async () => {
    expect((await readPlan(featureLead.cookie)).canColourFeatures).toBe(true);
    expect((await readPlan(planner.cookie)).canColourFeatures).toBe(false);
  });

  it("is not offered to one who changes feature teams but doesn't see features", async () => {
    const unseeing = await test.signedIn("feature-lead");
    await test.holdOnly(unseeing.id, [
      "plan:view",
      "people:view",
      "feature-teams:edit",
    ]);
    expect((await readPlan(unseeing.cookie)).canColourFeatures).toBe(false);
  });

  it("is set and taken away at once, with no draft, showing none of its team's", async () => {
    const feature = await liveFeature();
    await test.connection
      .update(features)
      .set({ featureTeamId: await liveTeam("teal") })
      .where(eq(features.id, feature.id));
    expect((await shown(feature.id)).colour).toBeNull();

    expect((await colour(feature.id, "grape")).statusCode).toBe(204);
    const coloured = await shown(feature.id);
    expect([coloured.colour, coloured.draft]).toEqual(["grape", undefined]);

    expect((await colour(feature.id, null)).statusCode).toBe(204);
    expect((await shown(feature.id)).colour).toBeNull();
  });

  it("is refused to a role that edits features but not feature teams", async () => {
    const feature = await liveFeature();
    expect((await colour(feature.id, "grape", planner.cookie)).statusCode).toBe(
      403,
    );
    expect((await shown(feature.id)).colour).toBeNull();
  });

  it.each([
    ["one the palette lacks", "sea", 400],
    ["one of no feature", "grape", 404],
  ])("refuses %s", async (_, value, status) => {
    const id = status === 404 ? missingRecord : (await liveFeature()).id;
    expect((await colour(id, value)).statusCode).toBe(status);
  });

  it("is refused while the feature is only drafted, saying why", async () => {
    const feature = await draftFeature();
    const response = await colour(feature.id, "grape");
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe(
      "Only an approved feature can have a colour.",
    );
  });

  it("stays as it is when the feature is changed and the change approved", async () => {
    const feature = await liveFeature();
    await colour(feature.id, "lime");
    const renamed = unique("Fictional Renamed");
    expect(
      (await put(feature.id, { name: renamed }, featureLead.cookie)).statusCode,
    ).toBe(200);
    await approved(feature.id);
    expect(await shown(feature.id)).toMatchObject({
      name: renamed,
      colour: "lime",
    });
  });
});

describe("a colour given on adding a feature", () => {
  it("is kept by its draft, through a change to it, and given once it is approved", async () => {
    const feature = await draftFeature(
      { colour: "orange" },
      featureLead.cookie,
    );
    expect(feature.colour).toBe("orange");

    const renamed = unique("Fictional Renamed");
    const changed = await put(
      feature.id,
      { name: renamed, colour: "teal" },
      featureLead.cookie,
    );
    expect(changed.statusCode).toBe(200);
    expect((await shown(feature.id)).colour).toBe("orange");

    await approved(feature.id);
    const live = await shown(feature.id);
    expect([live.name, live.colour, live.draft]).toEqual([
      renamed,
      "orange",
      undefined,
    ]);
  });

  it("is refused to a role that edits features but not feature teams", async () => {
    const response = await post({
      name: unique("Fictional Feature"),
      colour: "orange",
    });
    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(colourNeedsTeamEditors);
  });
});
