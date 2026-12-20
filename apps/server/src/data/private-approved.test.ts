// SPDX-License-Identifier: Apache-2.0

// Unit tests for private changes once an approval makes the published draft under them live, or
// once it goes without going live.

import { describe, expect, it } from "vitest";
import {
  onceAdded,
  oncePutBack,
  overGone,
  overPlanned,
} from "./private-approved.ts";
import {
  leeds,
  lisbon,
  live,
  porto,
  privateChange,
  published,
  removal,
} from "./test-private-changes.ts";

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

  it("keeps the day of a manager chosen from the day live until then", () => {
    const row = privateChange(
      { managerId: "person-3" },
      { managerId: "person-1", managerFrom: "2025-01-01" },
    );

    expect(
      oncePutBack(row, [
        approved("managerId", "person-1"),
        approved("managerFrom", "2025-01-01"),
      ]).fields,
    ).toEqual({ managerId: "person-3", managerFrom: "2025-01-01" });
  });

  it("gives no day to a position chosen from today, which has none", () => {
    const row = privateChange(
      { positionId: "lead" },
      { positionId: "engineer", positionFrom: null },
    );

    expect(
      oncePutBack(row, [
        approved("positionId", "engineer"),
        approved("positionFrom", null),
      ]),
    ).toBe(row);
  });

  it("holds a manager's day put back alone", () => {
    const row = privateChange({}, { managerFrom: "2025-02-01" });

    expect(
      oncePutBack(row, [approved("managerFrom", "2025-01-01")]).fields,
    ).toEqual({ managerFrom: "2025-01-01" });
  });

  it("puts a manager's day back with the manager it was already for", () => {
    const row = privateChange(
      {},
      { managerId: "person-1", managerFrom: "2025-02-01" },
    );

    expect(
      oncePutBack(row, [approved("managerFrom", "2025-01-01")]).fields,
    ).toEqual({ managerFrom: "2025-01-01" });
  });

  it.each(["leadFrom", "hireLeadFrom"])(
    "gives no day in %s to a later lead moved to today",
    (day) => {
      const row = privateChange(
        { leadId: "person-2" },
        { leadId: "person-2", [day]: { "person-2": "2099-02-01" } },
      );

      expect(
        oncePutBack(row, [approved("leadId", "person-1"), approved(day, null)]),
      ).toBe(row);
    },
  );
});

describe("a private change begun over a draft approved from a day of its own", () => {
  const plan = { managerId: "person-2", managerFrom: "2099-01-01" };
  const now = { managerId: "person-1", managerFrom: "2025-01-01" };
  const approved = Object.entries(plan).map(([field, newValue]) => ({
    field,
    newValue,
  }));
  const chosen = { managerId: "person-3", managerFrom: "2099-01-01" };

  it("is as if begun over the record as it is live until that day, for a change from another day", () => {
    const later = { ...chosen, managerFrom: "2099-02-01" };

    expect(
      overPlanned(privateChange(later, plan), approved, now).startedFrom,
    ).toEqual(now);
  });

  it("stays begun over the plan for a person's change planned for the same day", () => {
    const row = privateChange(chosen, plan);

    expect(overPlanned(row, approved, now)).toBe(row);
  });

  it("starts from nothing for a day the live record doesn't hold", () => {
    const row = privateChange(
      { positionId: "lead", positionFrom: "2099-02-01" },
      { positionId: "manager", positionFrom: "2099-01-01" },
    );

    expect(
      overPlanned(
        row,
        [
          { field: "positionId", newValue: "manager" },
          { field: "positionFrom", newValue: "2099-01-01" },
        ],
        { positionId: "engineer" },
      ).startedFrom,
    ).toEqual({ positionId: "engineer", positionFrom: null });
  });

  it.each(["leadFrom", "hireLeadFrom"])(
    "is as if begun over today's lead, for one whose day is in %s",
    (day) => {
      const planned = {
        leadId: "person-2",
        [day]: { "person-2": "2099-02-01" },
      };
      const row = {
        ...privateChange({ leadId: "person-2" }, planned),
        recordType: "feature-team",
      };

      expect(
        overPlanned(
          row,
          Object.entries(planned).map(([field, newValue]) => ({
            field,
            newValue,
          })),
          { leadId: "person-1" },
        ).startedFrom,
      ).toEqual({ leadId: "person-1", [day]: null });
    },
  );

  it("is as it was where it began before that draft", () => {
    const row = privateChange(chosen, now);

    expect(overPlanned(row, approved, now)).toBe(row);
  });
});

describe("a private change begun over a published draft that went without going live", () => {
  const theirs = published({ site: porto });

  it("is as if begun over the record as it is live", () => {
    const row = privateChange({ site: lisbon }, { site: porto });

    expect(overGone(row, theirs, undefined, live).startedFrom).toEqual({
      site: leeds,
    });
  });

  it("starts from nothing for a value the live record doesn't hold", () => {
    const row = privateChange({ team: "team-b" }, { team: "team-a" });

    expect(
      overGone(row, published({ team: "team-a" }), undefined, undefined)
        .startedFrom,
    ).toEqual({ team: null });
  });

  it.each([
    [
      "one begun before that draft",
      privateChange({ site: lisbon }, { site: leeds }),
      theirs,
    ],
    [
      "a draft rejected where it stands",
      privateChange({ site: lisbon }, { site: porto }),
      published({ site: porto }, "rejected"),
    ],
    [
      "a draft its maker changed since",
      privateChange({ site: lisbon }, { site: porto }),
      published({ name: "Fictional Renamed" }),
    ],
    ["a removal", privateChange({}, { site: porto }, "deleted"), undefined],
  ])("is as it was for %s", (_, row, now) => {
    expect(overGone(row, theirs, now, live)).toBe(row);
  });

  it("is as it was where what it began over is live already", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(overGone(row, published({ site: leeds }), undefined, live)).toBe(
      row,
    );
  });

  it("is as it was where the draft that went removed the record", () => {
    const row = privateChange({ site: lisbon }, { site: porto });

    expect(overGone(row, removal, undefined, live)).toBe(row);
  });
});
