// SPDX-License-Identifier: Apache-2.0

// Integration tests for an activity's start: kept as a month through drafting and approval, and
// refused as anything else.

import { activities } from "@fathom/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unique } from "./test-app.ts";
import {
  added,
  addProject,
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

describe("an activity's start", () => {
  it("is kept as a month, drafted and approved", async () => {
    const project = await addProject();
    await approve([{ type: "project", id: project.id }]);
    const name = unique("Fictional Activity");
    const activity = byName(
      (
        await added("activities", {
          name,
          projectId: project.id,
          startMonth: "2027-04",
        })
      ).activities,
      name,
    );
    expect(activity.startMonth).toBe("2027-04");

    await approve([{ type: "activity", id: activity.id }]);

    const [stored] = await test.connection
      .select({ startMonth: activities.startMonth })
      .from(activities)
      .where(eq(activities.id, activity.id));
    expect(stored?.startMonth).toBe("2027-04");
    expect(byName((await readPlan()).activities, name).startMonth).toBe(
      "2027-04",
    );
  });

  it("refuses anything but a month", async () => {
    const project = await addProject();
    const response = await send("POST", "/api/activities", {
      records: [
        {
          name: unique("Fictional Activity"),
          projectId: project.id,
          startMonth: "2027-04-01",
        },
      ],
    });
    expect(response.statusCode).toBe(400);
  });
});
