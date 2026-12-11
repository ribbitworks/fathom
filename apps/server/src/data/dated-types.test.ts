// SPDX-License-Identifier: Apache-2.0

// Tests that the database lets a column change over time for the same types the shared rule offers.

import { datedTypes } from "@fathom/db";
import { canChangeOverTimeOn, fieldTypeSchema } from "@fathom/shared";
import { describe, expect, it } from "vitest";

describe("the types a column changing over time may have", () => {
  it("are the same in the database's check and the shared rule", () => {
    expect(
      fieldTypeSchema.options
        .filter((type) => canChangeOverTimeOn("people", type))
        .toSorted(),
    ).toEqual([...datedTypes].toSorted());
  });
});
