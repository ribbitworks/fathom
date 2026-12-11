// SPDX-License-Identifier: Apache-2.0

// Tests for a lookup column's cells: the words of the column it shows, for each record its Record
// column links to.

import type { Field, LinkedTable } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { addedColumn } from "./added-columns.ts";
import type { CellChange } from "./cell-kinds.tsx";
import type { LookupTexts } from "./lookup-cells.ts";
import type { CellRecord, DraftOf } from "./record-table.ts";

const fieldOf = (more: Partial<Field> & Pick<Field, "id" | "type">): Field => ({
  keyNumber: 1,
  name: more.id,
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
  ...more,
});

const mentor = fieldOf({
  id: "mentor",
  type: "record",
  linkedTable: "people",
  multiple: true,
});
const mentorSite = fieldOf({
  id: "mentor-site",
  type: "lookup",
  linkedTable: "people",
  lookupVia: "mentor",
  lookupShows: "siteId",
});

const sites = new Map([
  ["p-ines", "Northmere"],
  ["p-tomas", "Harbourside"],
  ["p-quiet", ""],
]);

const texts: LookupTexts = (table: LinkedTable, shows: string) =>
  table === "people" && shows === "siteId"
    ? (id) => sites.get(id) ?? ""
    : undefined;

const record = (linked: readonly string[]): CellRecord => ({
  id: "row",
  values: {},
  links: {},
  linked: { mentor: [...linked] },
});

const lookup = (fields: readonly Field[], given?: LookupTexts) =>
  addedColumn<CellRecord, CellChange>(
    mentorSite,
    [],
    fields,
    given === undefined ? {} : { lookups: given },
  );

describe("a lookup column's cells", () => {
  it("show the words of each linked record, joined, leaving out the empty", () => {
    const column = lookup([mentor, mentorSite], texts);
    expect(column.value(record(["p-ines", "p-quiet", "p-tomas"]))).toBe(
      "Northmere, Harbourside",
    );
  });

  it("are read only, and marked by the Record column's drafts", () => {
    const column = lookup([mentor, mentorSite], texts);
    expect(column.readOnly).toBe(true);
    expect(column.changesWith).toEqual(["mentor"]);
  });

  it("show the live link's words as they are live", () => {
    const liveSites = new Map([["p-tomas", "Harbourside, as live"]]);
    const column = lookup([mentor, mentorSite], (table, shows, asLive) =>
      asLive === true ? (id) => liveSites.get(id) ?? "" : texts(table, shows),
    );
    const draft = {
      live: { values: {}, linked: { mentor: ["p-tomas"] } },
      changed: ["mentor"],
    } as unknown as DraftOf<CellRecord>;
    expect(column.live(draft, record(["p-ines"]))).toBe("Harbourside, as live");
    expect(column.value(record(["p-tomas"]))).toBe("Harbourside");
  });

  it("are empty for a record linking nothing", () => {
    const column = lookup([mentor, mentorSite], texts);
    expect(column.value({ ...record([]), linked: {} })).toBe("");
  });

  it("are empty until the linked table is read", () => {
    const column = lookup([mentor, mentorSite]);
    expect(column.value(record(["p-ines"]))).toBe("");
  });

  it("are empty for a column the linked table doesn't show", () => {
    const column = lookup([mentor, mentorSite], () => undefined);
    expect(column.value(record(["p-ines"]))).toBe("");
  });

  it("stay read only and empty without the Record column they follow", () => {
    const column = lookup([mentorSite], texts);
    expect(column.readOnly).toBe(true);
    expect(column.changesWith).toBeUndefined();
    expect(column.value(record(["p-ines"]))).toBe("");
  });
});
