// SPDX-License-Identifier: Apache-2.0

// Tests for what a lookup column may follow and show, and the class it takes from them.

import { defaultClasses, type Field, type List } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  classWithLookup,
  recordColumnsOf,
  showableOf,
} from "./lookup-fields.tsx";

const seesAll = {
  permissions: ["personal:view", "confidential:view"] as const,
  dataClasses: defaultClasses,
};
const seesGeneral = { permissions: [], dataClasses: defaultClasses };

const fieldOf = (more: Partial<Field> & Pick<Field, "id" | "type">): Field => ({
  keyNumber: 1,
  name: more.id,
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
  ...more,
});

describe("the Record columns a lookup may follow", () => {
  it("are the table's Record columns, but those a draft removes", () => {
    const sponsor = fieldOf({
      id: "sponsor",
      type: "record",
      linkedTable: "people",
    });
    const removed = fieldOf({
      id: "old",
      type: "record",
      linkedTable: "features",
      draft: { action: "deleted", changeSetId: "c1", by: "a1" } as never,
    });
    const notes = fieldOf({ id: "notes", type: "note" });
    expect(recordColumnsOf([sponsor, removed, notes])).toEqual([sponsor]);
  });
});

describe("the columns a lookup may show", () => {
  const sizes: List = {
    id: "sizes",
    name: "T-shirt sizes",
    visibility: "confidential",
    choices: [],
  } as unknown as List;

  it("are the table's built-in columns, then its added ones but Record and lookup columns", () => {
    const shown = showableOf(
      "features",
      [
        fieldOf({ id: "budget", name: "Budget", type: "number" }),
        fieldOf({
          id: "fit",
          name: "Fit",
          type: "choice",
          listId: "sizes",
          visibility: null,
        }),
        fieldOf({ id: "lead", type: "record", linkedTable: "people" }),
        fieldOf({ id: "lead-site", type: "lookup" }),
        fieldOf({ id: "memo", name: "Memo", type: "text", visibility: null }),
      ],
      [sizes],
      seesAll,
    );
    expect(shown.at(0)).toEqual({
      value: "name",
      label: "Name",
      tier: "general",
    });
    expect(shown.slice(-3)).toEqual([
      { value: "budget", label: "Budget", tier: "general" },
      { value: "fit", label: "Fit", tier: "confidential" },
      { value: "memo", label: "Memo", tier: "general" },
    ]);
  });

  it("give People's dated details their class", () => {
    const start = showableOf("people", [], [], seesAll).find(
      ({ value }) => value === "startDate",
    );
    expect(start?.tier).toBe(defaultClasses.startDate);
  });

  it("leave out those of a class the role doesn't see", () => {
    const shown = showableOf(
      "people",
      [fieldOf({ id: "pay", type: "number", visibility: "confidential" })],
      [],
      seesGeneral,
    );
    const values = shown.map(({ value }) => value);
    expect(values).toContain("preferredName");
    expect(values).not.toContain("pay");
    expect(shown.every(({ tier }) => tier === "general")).toBe(true);
  });

  it("are only built in for feature teams, which have no added columns", () => {
    const shown = showableOf(
      "feature_teams",
      [fieldOf({ id: "budget", type: "number" })],
      [],
      seesAll,
    );
    expect(shown.map(({ value }) => value)).not.toContain("budget");
    expect(shown.length).toBeGreaterThan(0);
  });
});

describe("a lookup's class", () => {
  it("is the strictest of its own, its Record column's and the shown column's", () => {
    const via = fieldOf({
      id: "sponsor",
      type: "record",
      visibility: "personal",
    });
    expect(classWithLookup("general", via, undefined)).toBe("personal");
    expect(
      classWithLookup("general", via, {
        value: "fit",
        label: "Fit",
        tier: "confidential",
      }),
    ).toBe("confidential");
    expect(classWithLookup("general", undefined, undefined)).toBe("general");
  });
});
