// SPDX-License-Identifier: Apache-2.0

// Integration tests against a PostgreSQL server of a record's name as plain text: refused with a
// hidden character when given or changed, and kept as it is when only another detail changes.

import { features } from "@fathom/db";
import { plainTextNeeded } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, unique } from "./test-app.ts";
import {
  closeFeatureTests,
  liveFeature,
  post,
  put,
  readPlan,
  shown,
  startFeatureTests,
  test,
} from "./test-features.ts";

beforeAll(startFeatureTests);
afterAll(closeFeatureTests);

const turned = (name: string) => `${name} \u202Ereversed`;

describe("a record's name", () => {
  it("is refused with a hidden character when the record is added", async () => {
    const name = turned(unique("Fictional Feature"));

    const response = await post({ name });

    expect(response.statusCode).toBe(400);
    expect((await readPlan()).features.map((one) => one.name)).not.toContain(
      name,
    );
  });

  it("is refused under the name when changed to one with a hidden character", async () => {
    const feature = await liveFeature({ name: unique("Fictional Feature") });

    const response = await put(feature.id, { name: turned(feature.name) });

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(plainTextNeeded);
    expect((await shown(feature.id)).draft).toBeUndefined();
  });

  it("is kept when saved with a hidden character before, while another detail changes", async () => {
    const feature = await liveFeature({ name: unique("Fictional Feature") });
    const kept = turned(feature.name);
    await test.connection
      .update(features)
      .set({ name: kept })
      .where(eq(features.id, feature.id));

    const response = await put(feature.id, {
      name: kept,
      description: "Fictional details",
    });

    expect(response.statusCode).toBe(200);
    expect((await shown(feature.id)).description).toBe("Fictional details");
  });
});
