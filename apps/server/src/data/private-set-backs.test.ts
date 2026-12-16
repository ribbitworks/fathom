// SPDX-License-Identifier: Apache-2.0

// Unit tests of what is left of a private change that set values back to live, once the published
// draft no longer changes them, and of which submitted changes take values from that draft.

import { describe, expect, it } from "vitest";
import type { Draft } from "./draft-records.ts";
import {
  isSpent,
  onlyTakesBack,
  spentFields,
  takesValues,
} from "./private-set-backs.ts";
import type { Row } from "./private-versions.ts";
import {
  lisbon,
  porto,
  privateChange,
  published,
  removal,
} from "./test-private-changes.ts";

const was = { site: porto, preferredName: "Kai Lind" };

const spentOf = (row: Row, draft?: Draft) => {
  const fields = spentFields(row, draft);
  return { fields, all: isSpent(row, draft, fields) };
};

describe("whether a private change only takes values back", () => {
  const started = { preferredName: "Kai Lind" };

  it.each([
    ["holds nothing", privateChange({}, started), true],
    ["names no field", privateChange({}, {}), true],
    [
      "stands beside the draft's other values",
      privateChange({ site: lisbon }, started),
      true,
    ],
    ["holds a value of its own", privateChange({ site: lisbon }, was), false],
    ["holds its whole draft", privateChange({ site: lisbon }, {}), false],
    ["removes the record", privateChange({}, started, "deleted"), false],
  ])("is told where it %s", (_, row, told) => {
    expect(onlyTakesBack(row)).toBe(told);
  });

  it.each([
    ["leadId", "leadFrom"],
    ["leadId", "hireLeadFrom"],
    ["managerId", "managerFrom"],
    ["positionId", "positionFrom"],
    ["isManager", "isManagerFrom"],
    ["value:c1", "valueFrom:c1"],
  ])("isn't so where it moves %s to today by its %s", (value, day) => {
    const moved = privateChange({ [value]: "v1" }, { [day]: "2099-02-01" });
    expect(onlyTakesBack(moved)).toBe(false);
  });
});

describe("what a private change has left to do once the published draft goes", () => {
  it("is nothing where it only set that draft's values back", () => {
    expect(spentOf(privateChange({}, was))).toEqual({
      fields: ["site", "preferredName"],
      all: true,
    });
  });

  it("is nothing where it named no field, such as a removal taken back", () => {
    expect(spentOf(privateChange({}, {}))).toEqual({ fields: [], all: true });
  });

  it("is its other values where it set only some back", () => {
    expect(spentOf(privateChange({ site: lisbon }, was))).toEqual({
      fields: ["preferredName"],
      all: false,
    });
  });

  it("is all of it where it set nothing back, or removes or adds the record", () => {
    const all = { fields: [], all: false };
    const mine = privateChange({ site: lisbon }, { site: porto });
    expect(spentOf(mine)).toEqual(all);
    expect(spentOf(privateChange({}, was, "deleted"))).toEqual(all);
    expect(spentOf(privateChange({}, {}, "created"))).toEqual(all);
  });

  it.each([
    ["person", "managerId", "managerFrom"],
    ["person", "isManager", "isManagerFrom"],
    ["person", "positionId", "positionFrom"],
    ["person", "endDate", "stateId"],
    ["person", "value:column-1", "valueFrom:column-1"],
    ["feature-team", "leadId", "leadFrom"],
    ["feature-team", "leadId", "hireLeadFrom"],
    ["feature", "startCycle", "startStreamId"],
    ["feature", "targetCycle", "targetStreamId"],
    ["activity", "releaseId", "projectId"],
  ])("keeps a %s's %s and %s together", (recordType, changed, back) => {
    const began = { [changed]: "before", [back]: "before" };
    const one = { ...privateChange({ [changed]: "mine" }, began), recordType };
    const both = { ...privateChange({}, began), recordType };
    expect(spentOf(one)).toEqual({ fields: [], all: false });
    expect(spentOf(both)).toEqual({ fields: [changed, back], all: true });
  });
});

describe("what a private change has left to do while the published draft stays", () => {
  const draft = published({ site: porto });

  it("is nothing where the only value it set back has gone from the draft", () => {
    const mine = privateChange({ site: porto }, { preferredName: "Kai Lind" });
    expect(spentOf(mine, draft).all).toBe(true);
  });

  it("is the value set back that the draft still changes", () => {
    expect(spentOf(privateChange({}, was), draft)).toEqual({
      fields: ["preferredName"],
      all: false,
    });
  });

  it("is all of it where it named no field or the draft removes the record", () => {
    const all = { fields: [], all: false };
    expect(spentOf(privateChange({}, {}), draft)).toEqual(all);
    expect(spentOf(privateChange({}, was), removal)).toEqual(all);
  });
});

describe("whether submitting a change takes values from the published draft", () => {
  const draft = published({ site: porto, preferredName: "Kai Lind" });

  it("does where it leaves any of them out", () => {
    expect(takesValues(privateChange({ site: porto }, was), draft)).toBe(true);
    expect(takesValues(privateChange({}, {}), removal)).toBe(true);
  });

  it("doesn't where it keeps or changes each, or there is no draft", () => {
    const kept = privateChange({ site: lisbon, preferredName: "Kai" }, was);
    expect(takesValues(kept, draft)).toBe(false);
    expect(takesValues(privateChange({}, was), undefined)).toBe(false);
  });
});
