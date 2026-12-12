// SPDX-License-Identifier: Apache-2.0

// Tests for why a column can't be removed: the left-most calculated column or lookup following it,
// live or as its draft makes it, named as the server's refusal names it.

import type { Field } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { removalBlockedBy } from "./column-followers.ts";

const field = (id: string, name: string, more: Partial<Field> = {}) =>
  ({
    id,
    name,
    type: "date",
    calculation: null,
    lookupVia: null,
    lookupShows: null,
    ...more,
  }) as Field;
const raised = field("f1", "Raised");
const chaseBy = field("f2", "Chase by", {
  type: "calculated_date",
  calculation: {
    start: { column: raised.id },
    add: { length: { amount: 10, unit: "wd" } },
  },
});

describe("why a column can't be removed", () => {
  it("is none while nothing follows it", () => {
    expect(removalBlockedBy([raised, field("f3", "Due")], raised)).toBe(
      undefined,
    );
  });

  it("names a calculated column working out from it", () => {
    expect(removalBlockedBy([raised, chaseBy], raised)).toBe(
      "Chase by works out from Raised",
    );
  });

  it("names a lookup following it", () => {
    // Given a lookup through a Record column
    const site = field("f4", "Site", { type: "record" });
    const desk = field("f5", "Desk", { type: "lookup", lookupVia: site.id });

    // When removing the Record column is asked about, then the lookup is named
    expect(removalBlockedBy([site, desk], site)).toBe("Desk follows Site");
  });

  it("names a column following it live, though its draft no longer does", () => {
    // Given Chase by drafted to start from Today instead
    const drafted = {
      ...chaseBy,
      calculation: {
        start: { today: true },
        add: { length: { amount: 10, unit: "wd" } },
      },
      draft: { live: { calculation: chaseBy.calculation } },
    } as Field;

    // When removing Raised is asked about, then Chase by is still named
    expect(removalBlockedBy([raised, drafted], raised)).toBe(
      "Chase by works out from Raised",
    );
  });

  it("names the left-most of several by the table's order", () => {
    // Given two columns working out from Raised, the second left-most, and the first not in the
    // table's order, as a column added since stands last
    const remindOn = { ...chaseBy, id: "f6", name: "Remind on" };

    // When removing Raised is asked about, then the left-most is named
    expect(
      removalBlockedBy([raised, chaseBy, remindOn], raised, [
        raised.id,
        remindOn.id,
      ]),
    ).toBe("Remind on works out from Raised");
  });
});
