// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a private change keeps once columns it has values in are removed.

import { describe, expect, it } from "vitest";
import { withoutValuesIn } from "./private-removed-columns.ts";
import {
  leeds,
  lisbon,
  live,
  privateChange,
  published,
} from "./test-private-changes.ts";

const removed = new Set(["band"]);
const band = "value:band";
const seen = { live, published: undefined };

describe("a private change with a value in a column removed since", () => {
  it("keeps its other fields", () => {
    const row = privateChange(
      { site: lisbon, [band]: ["b1"] },
      { site: leeds, [band]: null },
    );

    expect(withoutValuesIn(removed, row, seen)).toMatchObject({
      publishing: { fields: { site: lisbon }, startedFrom: { site: leeds } },
      givenUp: new Set([band]),
      whole: false,
    });
  });

  it("gives up the value's day with it", () => {
    const day = "valueFrom:band";
    const row = privateChange(
      { site: lisbon, [band]: ["b1"], [day]: "2027-01-01" },
      { site: leeds, [band]: null, [day]: null },
    );

    expect(withoutValuesIn(removed, row, seen)?.publishing).toMatchObject({
      fields: { site: lisbon },
      startedFrom: { site: leeds },
    });
    expect(
      withoutValuesIn(removed, row, seen)?.publishing?.fields,
    ).not.toHaveProperty(day);
  });

  it("keeps the rest of a record its maker adds", () => {
    const row = privateChange({ site: lisbon, [band]: ["b1"] }, {}, "created");

    expect(
      withoutValuesIn(removed, row, { live: undefined, published: undefined })
        ?.publishing,
    ).toMatchObject({ action: "created", fields: { site: lisbon } });
  });

  it.each([
    ["is the whole change", {}, {}, undefined],
    ["is left beside a field put back", {}, { site: leeds }, undefined],
    [
      "leaves the published draft as it is",
      { site: lisbon },
      { site: leeds },
      published({ site: lisbon }),
    ],
  ])(
    "publishes nothing where the value %s",
    (_, fields, startedFrom, under) => {
      const row = privateChange(
        { ...fields, [band]: ["b1"] },
        { ...startedFrom, [band]: null },
      );

      expect(
        withoutValuesIn(removed, row, { live, published: under }),
      ).toMatchObject({ publishing: undefined, givenUp: new Set([band]) });
    },
  );

  it.each([
    ["a removal", privateChange({}, { [band]: null }, "deleted")],
    [
      "a value put back as it was",
      privateChange({ site: lisbon }, { site: leeds, [band]: null }),
    ],
    [
      "a value in another column",
      privateChange({ "value:site": [lisbon] }, { "value:site": null }),
    ],
  ])("is as it was for %s", (_, row) => {
    expect(withoutValuesIn(removed, row, seen)).toBeUndefined();
  });
});
