// SPDX-License-Identifier: Apache-2.0

// Tests for which fields of a person's draft an actor sees.

import { valueField } from "@fathom/db";
import { defaultClasses, type Permission } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { Actor } from "../access.ts";
import { heldValueOf } from "./person-fields.ts";
import { personTier, seesPersonField } from "./person-tiers.ts";
import type { ColumnInfo, TableColumns } from "./values.ts";

const actor = (permissions: Permission[]): Actor => ({
  user: { id: "fictional-user", name: "Fictional User", email: "" },
  roleId: null,
  dataClasses: defaultClasses,
  permissions,
});

// A General column and a Personal one, with dates in their starting classes.
const columns = Object.assign(
  [
    { id: "general-column", tier: "general" },
    { id: "personal-column", tier: "personal" },
  ] as unknown as ColumnInfo[],
  {
    positionTier: "general" as const,
    stateTier: "general" as const,
    dataClasses: defaultClasses,
    today: "2026-06-15",
  },
) as TableColumns;

describe("a person's manager's tier", () => {
  it.each([
    [
      "a line by today",
      [{ managerFrom: "2026-06-15" }],
      "managerId",
      "personal",
    ],
    [
      "a later line after the change",
      [undefined, { managerFrom: "2026-07-01" }],
      "managerFrom",
      "confidential",
    ],
    [
      "another detail",
      [{ managerFrom: "2026-07-01" }],
      "startDate",
      "personal",
    ],
  ])("is as the class of %s calls for", (_, versions, field, tier) => {
    expect(personTier(columns, versions)(field)).toBe(tier);
  });
});

describe("seesPersonField", () => {
  const general = seesPersonField(actor(["people:view"]), columns, []);
  const personal = seesPersonField(
    actor(["people:view", "personal:view"]),
    columns,
    [],
  );

  it.each([
    ["a General detail", "preferredName", true, true],
    ["a Personal detail", "endDate", false, true],
    ["a General column's value", valueField("general-column"), true, true],
    ["a Personal column's value", valueField("personal-column"), false, true],
    ["a value in a column not given", valueField("gone"), false, false],
  ])(
    "judges %s by its class",
    (_what, field, seenByGeneral, seenByPersonal) => {
      expect(general(field)).toBe(seenByGeneral);
      expect(personal(field)).toBe(seenByPersonal);
    },
  );
});

describe("heldValueOf", () => {
  it.each([
    ["nothing", null, null],
    ["a value no column type holds", {}, null],
    [
      "a string, as a note",
      "Harbour 4",
      { links: {}, notes: { c1: "Harbour 4" } },
    ],
  ])("holds %s", (_, value, held) => {
    expect(heldValueOf("c1", value)).toEqual(held);
  });
});
