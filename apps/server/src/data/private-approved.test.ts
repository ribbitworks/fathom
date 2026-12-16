// SPDX-License-Identifier: Apache-2.0

// Unit tests for private changes once an approval makes the published draft under them live.

import { describe, expect, it } from "vitest";
import { onceAdded, oncePutBack } from "./private-approved.ts";
import { leeds, lisbon, porto, privateChange } from "./test-private-changes.ts";

describe("a private change to a record whose addition is approved", () => {
  it("becomes a change of its own fields to the live record", () => {
    const row = privateChange(
      { preferredName: "Kai Lindqvist", site: lisbon },
      { site: leeds },
      "created",
    );

    expect(onceAdded(row)).toEqual({
      ...row,
      action: "changed",
      fields: { site: lisbon },
    });
  });

  it("empties a field of its own it left out, as nothing or no choices", () => {
    const row = privateChange(
      { preferredName: "Kai Lindqvist" },
      { team: "team-a", "value:site": [leeds] },
      "created",
    );

    expect(onceAdded(row).fields).toEqual({ team: null, "value:site": [] });
  });

  it("becomes the live record's removal where it took the addition back", () => {
    const row = privateChange({}, { site: leeds });

    expect(onceAdded(row)).toEqual({ ...row, action: "deleted", fields: {} });
  });

  it.each([
    ["an addition naming no field of its own", {}, "created"],
    ["a removal", { site: leeds }, "deleted"],
  ])("is as it was for %s", (_, startedFrom, action) => {
    const row = privateChange({ site: lisbon }, startedFrom, action);

    expect(onceAdded(row)).toBe(row);
  });
});

describe("a private change putting values back as they were live", () => {
  const approved = (field: string, oldValue: unknown) => ({ field, oldValue });

  it("holds them once the draft is approved", () => {
    const row = privateChange(
      { preferredName: "Fictional Renamed" },
      { preferredName: "Kai Lindqvist", site: porto, "value:band": ["b1"] },
    );

    expect(
      oncePutBack(row, [
        approved("preferredName", "Kai"),
        approved("site", leeds),
        approved("value:band", null),
        approved("team", "team-a"),
      ]).fields,
    ).toEqual({
      preferredName: "Fictional Renamed",
      site: leeds,
      "value:band": [],
    });
  });

  it("holds what was live before a field an approval changes twice", () => {
    const row = privateChange({}, { site: porto });

    expect(
      oncePutBack(row, [approved("site", leeds), approved("site", porto)])
        .fields,
    ).toEqual({ site: leeds });
  });

  it("is as it was for a removal", () => {
    const row = privateChange({}, { site: porto }, "deleted");

    expect(oncePutBack(row, [approved("site", leeds)])).toBe(row);
  });

  it("leaves a day to follow the value put back with it", () => {
    const row = privateChange(
      {},
      { managerId: "person-2", managerFrom: "2025-02-01" },
    );

    expect(
      oncePutBack(row, [
        approved("managerId", "person-1"),
        approved("managerFrom", "2025-01-01"),
      ]).fields,
    ).toEqual({ managerId: "person-1" });
  });

  it("holds a manager's day put back alone", () => {
    const row = privateChange({}, { managerFrom: "2025-02-01" });

    expect(
      oncePutBack(row, [approved("managerFrom", "2025-01-01")]).fields,
    ).toEqual({ managerFrom: "2025-01-01" });
  });

  it.each(["leadFrom", "hireLeadFrom"])(
    "keeps a later lead moved to today, whose day was in %s, as chosen",
    (day) => {
      const began = { [day]: { "person-2": "2099-02-01" } };
      const row = privateChange({ leadId: "person-2" }, began);

      expect(
        oncePutBack(row, [approved("leadId", "person-1"), approved(day, null)]),
      ).toEqual({
        ...row,
        startedFrom: { ...began, leadId: "person-1" },
      });
    },
  );
});
