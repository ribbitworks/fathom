// SPDX-License-Identifier: Apache-2.0

// Tests for an added Link to another table column: the records it offers, a pasted name taken or
// refused, its records saved in the linked map, and its value exported by name.

import type { Field, Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { addedColumn } from "./added-columns.ts";
import { cellKinds } from "./cell-kinds.tsx";
import { exportValue } from "./exports.ts";

const mentor: Field = {
  id: "f1",
  keyNumber: 1,
  name: "Mentor",
  type: "record",
  listId: null,
  visibility: "general",
  linkedTable: "people",
  multiple: false,
  required: false,
};
const casey = {
  id: "p3",
  label: "Casey Fictional",
  retired: false,
  description: "",
};
const linkColumn = () =>
  addedColumn<Person, never>(mentor, [], { people: [casey] });
const personLinking = (linked: string[]) =>
  ({
    id: "p1",
    keyNumber: 1,
    preferredName: "Avery Fictional",
    employeeId: "p1",
    positionId: "position-1",
    values: {},
    links: {},
    linked: { f1: linked },
  }) as Person;

describe("a Link to another table column", () => {
  it("offers no records when its table's records aren't given", () => {
    expect(addedColumn<Person, never>(mentor, []).choices).toEqual([]);
  });

  it("takes a pasted name, refusing one it doesn't offer", () => {
    expect(cellKinds.record.pasted(linkColumn(), "Casey Fictional")).toEqual({
      value: ["p3"],
    });
    expect(cellKinds.record.pasted(linkColumn(), "Zed Fictional")).toEqual({
      problem: "No Mentor called Zed Fictional",
    });
  });

  it("saves its records in the linked map", () => {
    expect(cellKinds.record.change("f1", ["p3"])).toEqual({
      linked: { f1: ["p3"] },
    });
  });

  it("is exported by name", () => {
    expect(exportValue(linkColumn(), personLinking(["p3"]))).toBe(
      "Casey Fictional",
    );
    expect(exportValue(linkColumn(), personLinking([]))).toBe("");
  });
});
