// SPDX-License-Identifier: Apache-2.0

// Integration tests that a change to the plan leaves every record's live state as it was, so the
// records read before it, with their drafts read again, are the records read anew, for features
// with values in an added column.

import type { Feature } from "@fathom/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  readDraftsAgain,
  readRecordsState,
  recordKinds,
} from "./data/records.ts";
import { addingOne, unique } from "./test-app.ts";
import {
  change,
  closePlanColumnTests,
  liveColumn,
  liveFeature,
  planner,
  startPlanColumnTests,
  test,
} from "./test-plan-columns.ts";

beforeAll(startPlanColumnTests);
afterAll(closePlanColumnTests);

it.each([
  [
    "adding a feature with a value",
    (_: Feature, field: string, choice: string) =>
      test.request(
        planner.cookie,
        "POST",
        "/api/features",
        addingOne({
          name: unique("Fictional Feature"),
          values: { [field]: [choice] },
        }),
      ),
  ],
  [
    "changing a live feature's value",
    (feature: Feature, field: string, choice: string) =>
      change(feature, { values: { [field]: [choice] } }),
  ],
  [
    "removing a live feature",
    (feature: Feature) =>
      test.request(planner.cookie, "DELETE", `/api/features/${feature.id}`),
  ],
  [
    "renaming a live feature",
    (feature: Feature) =>
      change(feature, { name: unique("Fictional Renamed Feature") }),
  ],
])(
  "leaves the records as read before %s, with their drafts read again",
  async (_, save) => {
    // Given a live feature holding a choice in a live column, and every record as the planner saw
    // it then
    const { field, choices } = await liveColumn();
    const [first, second] = choices as [string, string];
    const feature = await liveFeature({ values: { [field.id]: [first] } });
    const before = await readRecordsState(test.connection, planner.id);

    // When the plan is changed
    const response = await save(feature, field.id, second);

    // Then those records, with their drafts and keys read again, are the records read anew
    expect(response.statusCode, response.body).toBeLessThan(300);
    const shown = { shown: true };
    expect(
      await readDraftsAgain(
        test.connection,
        planner.id,
        before,
        recordKinds,
        shown,
      ),
    ).toEqual(
      await readRecordsState(test.connection, planner.id, recordKinds, shown),
    );
  },
);
