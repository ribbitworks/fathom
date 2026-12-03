// SPDX-License-Identifier: Apache-2.0

// Unit tests for how a user's private changes are named to their role: whether it reads a change's
// kind, and for a column, the table it links to.

import { describe, expect, it } from "vitest";
import { type Actor } from "../access.ts";
import { readsChange, type Versions } from "./private-versions.ts";
import { privateChange } from "./test-private-changes.ts";

describe("whether a role reads a change's kind", () => {
  it("is never so for a kind Fathom no longer has", () => {
    const row = { ...privateChange({}, {}), recordType: "retired-kind" };

    expect(
      readsChange({} as Versions, row, {
        permissions: ["people:view"],
      } as unknown as Actor),
    ).toBe(false);
  });

  it("is not so for a column linking to a table the role doesn't see, though it sees the column's own", () => {
    // Given a live column on People linking to Features
    const columns = {
      fields: new Map([
        [
          "column-1",
          {
            name: "Fictional Link",
            tableName: "people",
            type: "record",
            linkedTable: "features",
          },
        ],
      ]),
      fieldDrafts: new Map(),
    };
    const versions = {
      mine: { columns },
      theirs: { columns },
    } as unknown as Versions;
    const row = {
      ...privateChange({}, {}),
      recordType: "field",
      recordId: "column-1",
    };
    const reading = (permissions: string[]) =>
      readsChange(versions, row, { permissions } as unknown as Actor);

    // Then a role seeing People alone doesn't read it, and one seeing Features too does
    expect(reading(["people:view"])).toBe(false);
    expect(reading(["people:view", "plan:view", "features:view"])).toBe(true);
  });
});
