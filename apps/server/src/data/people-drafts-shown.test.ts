// SPDX-License-Identifier: Apache-2.0

// Unit tests for who a person's draft credits each field to, for the reader's version of it and the
// submitted one beneath their private change.

import { expect, it } from "vitest";
import type { Maker } from "./draft-makers.ts";
import { withLineEditors } from "./people-drafts-shown.ts";

const maker = {
  fieldEditors: new Map([["positionId", "Fictional Reader"]]),
  sharedFieldEditors: new Map([["managerId", "Fictional Submitter"]]),
} as unknown as Maker;

it("credits Next change in each draft to whoever changed what moves it there", () => {
  const credited = withLineEditors(maker, {
    own: "positionId",
    beneath: "managerId",
  });

  expect(credited?.fieldEditors.get("nextChange")).toBe("Fictional Reader");
  expect(credited?.sharedFieldEditors?.get("nextChange")).toBe(
    "Fictional Submitter",
  );
});

it("credits Next change to nobody where no maker of what moves it is known", () => {
  const credited = withLineEditors(maker, {
    own: "endDate",
    beneath: undefined,
  });

  expect(credited?.fieldEditors.get("nextChange")).toBeNull();
  expect(credited?.sharedFieldEditors?.has("nextChange")).toBe(false);
});
