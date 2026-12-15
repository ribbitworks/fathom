// SPDX-License-Identifier: Apache-2.0

// Tests for what the server is told of an export, and the classified data an export holds in words.

import { describe, expect, it } from "vitest";
import { defaultClasses } from "./data-classes.ts";
import {
  classedDetails,
  classifiedData,
  classifiedDataWords,
  exportRequestSchema,
  heldClassNames,
  heldData,
  heldTiers,
  fixedClassesOf,
  isFixedClassTable,
  isMonthGridTable,
  monthGridColumnSchema,
  monthGridDetails,
} from "./exports.ts";

describe("the classified data an export holds", () => {
  const both = {
    personal: ["Home address", "Start"],
    confidential: ["Salary"],
  };

  it("lists the classes held, the most sensitive first", () => {
    expect(heldTiers(both)).toEqual(["confidential", "personal"]);
    expect(heldClassNames(both)).toBe("Confidential and Personal");
  });

  it("gives each class held with its columns, the most sensitive first", () => {
    expect(heldData(both)).toEqual([
      { dataClasses: ["confidential"], columns: ["Salary"] },
      { dataClasses: ["personal"], columns: ["Home address", "Start"] },
    ]);
  });

  it("names classes holding the same columns together", () => {
    const same = {
      personal: ["What changes", "Reason"],
      confidential: ["What changes", "Reason"],
    };
    expect(heldData(same)).toEqual([
      {
        dataClasses: ["confidential", "personal"],
        columns: ["What changes", "Reason"],
      },
    ]);
    expect(classifiedDataWords(same)).toBe(
      "Confidential and Personal data (What changes, Reason)",
    );
  });

  it("names each class's columns after it", () => {
    expect(classifiedDataWords(both)).toBe(
      "Confidential data (Salary) and Personal data (Home address, Start)",
    );
  });

  it("leaves out a class with no columns", () => {
    expect(
      classifiedDataWords({ personal: [], confidential: ["Salary"] }),
    ).toBe("Confidential data (Salary)");
    expect(heldTiers({})).toEqual([]);
  });
});

describe("classifiedData", () => {
  it("names the Personal and Confidential columns, in order, leaving out General ones", () => {
    expect(
      classifiedData([
        { name: "Name", dataClass: "general" },
        { name: "End", dataClass: "personal" },
        { name: "Salary", dataClass: "confidential" },
        { name: "Start", dataClass: "personal" },
      ]),
    ).toEqual({ personal: ["End", "Start"], confidential: ["Salary"] });
  });
});

describe("exportRequestSchema", () => {
  const record = { table: "people", columns: ["startDate", "endDate"] };

  it("accepts a table and its columns' keys, holding no details unless named", () => {
    expect(exportRequestSchema.parse(record)).toEqual({
      ...record,
      details: [],
    });
  });

  it("accepts the details the rows hold", () => {
    expect(
      exportRequestSchema.parse({ ...record, details: ["hiringPlan"] }).details,
    ).toEqual(["hiringPlan"]);
  });

  it.each([
    ["a table it doesn't know", { ...record, table: "salaries" }],
    ["no columns", { ...record, columns: [] }],
    ["an empty key", { ...record, columns: [""] }],
    ["a detail it doesn't know", { ...record, details: ["salary"] }],
    [
      "a detail named twice",
      { ...record, details: ["hiringPlan", "hiringPlan"] },
    ],
    ["a key too long", { ...record, columns: ["x".repeat(101)] }],
    [
      "a column named twice",
      { ...record, columns: ["startDate", "startDate"] },
    ],
    [
      "too many columns",
      {
        ...record,
        columns: Array.from({ length: 201 }, (_, at) => `c${String(at)}`),
      },
    ],
  ])("refuses %s", (_case, request) => {
    expect(exportRequestSchema.safeParse(request).success).toBe(false);
  });
});

describe("isFixedClassTable", () => {
  it("is true only of a table whose columns' classes are fixed", () => {
    expect(
      (["accounts", "drafts", "people"] as const).map(isFixedClassTable),
    ).toEqual([true, true, false]);
  });
});

describe("fixedClassesOf", () => {
  const seesBoth = ["personal:view", "confidential:view"] as const;

  it("gives a column its one class, whoever reads it", () => {
    expect(fixedClassesOf("accounts", "email", [])).toEqual(["personal"]);
    expect(fixedClassesOf("drafts", "record", seesBoth)).toEqual(["general"]);
  });

  it("gives Drafts' What changes and Reason every class the reader sees", () => {
    expect(fixedClassesOf("drafts", "changes", seesBoth)).toEqual([
      "personal",
      "confidential",
    ]);
    expect(fixedClassesOf("drafts", "reason", ["personal:view"])).toEqual([
      "personal",
    ]);
    expect(fixedClassesOf("drafts", "reason", [])).toEqual([]);
  });

  it("gives nothing for a column the table doesn't have", () => {
    expect(fixedClassesOf("drafts", "salary", seesBoth)).toBeUndefined();
  });
});

describe("isMonthGridTable", () => {
  it("is true only of Capacity's month grids", () => {
    expect(
      ["allocations", "capacity-features", "people"].map(isMonthGridTable),
    ).toEqual([true, true, false]);
  });
});

describe("monthGridDetails", () => {
  it("holds a grid's months of employment only for a reader who sees them", () => {
    expect(monthGridDetails("allocations", true)).toEqual([
      "startDate",
      "endDate",
    ]);
    expect(monthGridDetails("capacity-features", false)).toEqual([]);
  });
});

describe("monthGridColumnSchema", () => {
  it("takes the person's column and a month's, and no other", () => {
    expect(
      ["name", "2027-03", "2027-13", "salary"].map(
        (key) => monthGridColumnSchema.safeParse(key).success,
      ),
    ).toEqual([true, true, false, false]);
  });
});

describe("classedDetails", () => {
  it("names each detail and gives its class", () => {
    expect(classedDetails(["startDate", "hiringPlan"], defaultClasses)).toEqual(
      [
        { field: "startDate", name: "Start date", dataClass: "personal" },
        { field: "hiringPlan", name: "Hiring plan", dataClass: "confidential" },
      ],
    );
  });
});
