// SPDX-License-Identifier: Apache-2.0

// Tests for who may read a private page, and the requests that make and change one.

import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { calculatedTypes } from "./calculations.ts";
import {
  mayEditPrivatePage,
  mayReadPrivatePage,
  mostColumnsAtOnce,
  privateColumnRequestSchema,
  privatePageLengths,
  pastPrivatePageCaps,
  privatePageCaps,
  privatePageRequestSchema,
  tooManyColumns,
  tooManyPages,
  tooManyRows,
} from "./private-pages.ts";

const messages = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

const numberColumn = (name: string) => ({
  name,
  type: "number",
  visibility: "general",
});

describe("mayReadPrivatePage", () => {
  const maker = "fictional-maker";
  it.each([
    ["its maker, who may make pages", maker, ["private-pages:make"], true],
    ["its maker, no longer allowed to make pages", maker, [], false],
    [
      "another reader, an Administrator",
      "fictional-other",
      ["private-pages:make", "administration:edit"],
      false,
    ],
  ] as const)("lets %s read it: %s", (_who, id, permissions, expected) => {
    expect(mayReadPrivatePage({ id, permissions }, { userId: maker })).toBe(
      expected,
    );
    expect(mayEditPrivatePage({ id, permissions }, { userId: maker })).toBe(
      expected,
    );
  });
});

describe("privateColumnRequestSchema", () => {
  it("takes a column drawing on a list from Lists", () => {
    const listId = randomUUID();
    expect(
      privateColumnRequestSchema.parse({ name: "Mood", listId }),
    ).toMatchObject({ name: "Mood", type: "choice", listId });
  });

  it("refuses a new list made with the column", () => {
    expect(
      messages(
        privateColumnRequestSchema.safeParse({
          name: "Mood",
          newList: { name: "Moods", choices: [{ label: "Calm" }] },
        }),
      ),
    ).toEqual(["Choose a list from Lists"]);
  });

  it("takes a Record column naming the table it links to", () => {
    const mentor = {
      name: "Mentor",
      type: "record",
      visibility: "general",
      linkedTable: "people",
      multiple: true,
    };
    expect(privateColumnRequestSchema.parse(mentor)).toMatchObject(mentor);
  });

  it("takes a lookup", () => {
    const shown = {
      name: "Mentor's name",
      type: "lookup",
      visibility: "general",
      lookupVia: randomUUID(),
      lookupShows: "preferredName",
    };
    expect(privateColumnRequestSchema.parse(shown)).toMatchObject(shown);
  });

  it("refuses a column that changes over time", () => {
    expect(
      messages(
        privateColumnRequestSchema.safeParse({
          name: "Site",
          type: "text",
          visibility: "general",
          dated: true,
        }),
      ),
    ).toEqual(["A page's columns can't change over time"]);
  });

  const effort = { column: randomUUID() };
  const calculationOf: Record<(typeof calculatedTypes)[number], object> = {
    calculated_date: {
      start: { today: true },
      add: { length: { amount: 2, unit: "wk" } },
    },
    calculated_duration: { start: { today: true }, end: { day: "2027-12-31" } },
    calculated_team_size: {
      start: { today: true },
      end: { day: "2027-12-31" },
      effort,
    },
    calculated_end_date: {
      start: { today: true },
      effort,
      team: { people: 2 },
    },
  };

  const askedFor = (type: (typeof calculatedTypes)[number]) =>
    privateColumnRequestSchema.safeParse({
      name: "Due",
      type,
      visibility: "general",
      // eslint-disable-next-line security/detect-object-injection -- one of the calculated types
      calculation: calculationOf[type],
    });

  it.each(["calculated_date", "calculated_duration"] as const)(
    "takes a %s column",
    (type) => {
      expect(askedFor(type).success).toBe(true);
    },
  );

  it.each(["calculated_team_size", "calculated_end_date"] as const)(
    "refuses a %s column",
    (type) => {
      expect(messages(askedFor(type))).toEqual([
        "A page's columns can't be a team size or end date",
      ]);
    },
  );
});

describe("privatePageRequestSchema", () => {
  it("takes a name and columns, the first naming each row", () => {
    expect(
      privatePageRequestSchema.parse({
        name: " Reading list ",
        columns: [numberColumn("Number"), numberColumn("Pages")],
      }),
    ).toMatchObject({
      name: "Reading list",
      columns: [{ name: "Number" }, { name: "Pages" }],
    });
  });

  it.each([
    ["no name", { name: " ", columns: [numberColumn("Number")] }],
    [
      "a name too long",
      {
        name: "x".repeat(privatePageLengths.name + 1),
        columns: [numberColumn("Number")],
      },
    ],
    [
      "too many columns",
      {
        name: "Wide",
        columns: Array.from({ length: mostColumnsAtOnce + 1 }, (_, index) =>
          numberColumn(`Column ${String(index)}`),
        ),
      },
    ],
  ])("refuses %s", (_case, request) => {
    expect(privatePageRequestSchema.safeParse(request).success).toBe(false);
  });

  it("refuses a page with no columns", () => {
    expect(
      messages(
        privatePageRequestSchema.safeParse({ name: "Empty", columns: [] }),
      ),
    ).toEqual(["Add a column to name each row"]);
  });

  it("takes a text column first, to name each row", () => {
    expect(
      privatePageRequestSchema.safeParse({
        name: "Reading list",
        columns: [{ name: "Title", type: "text", visibility: "general" }],
      }).success,
    ).toBe(true);
  });

  it("takes a date column first, to name each row", () => {
    expect(
      privatePageRequestSchema.safeParse({
        name: "Tide log",
        columns: [{ name: "Day", type: "date", visibility: "general" }],
      }).success,
    ).toBe(true);
  });

  it("refuses a first column of a type that cannot name a row", () => {
    expect(
      messages(
        privatePageRequestSchema.safeParse({
          name: "Notes",
          columns: [{ name: "Note", type: "note", visibility: "general" }],
        }),
      ),
    ).toEqual(["The first column names each row, so choose another type"]);
  });

  it("refuses requiring a column after the first", () => {
    expect(
      messages(
        privatePageRequestSchema.safeParse({
          name: "Strict",
          columns: [
            numberColumn("Count"),
            { ...numberColumn("Pages"), required: true },
          ],
        }),
      ),
    ).toEqual(["Only the first column is required"]);
  });

  it("refuses a lookup in a new page, which has no Record column yet", () => {
    expect(
      messages(
        privatePageRequestSchema.safeParse({
          name: "Mentors",
          columns: [
            numberColumn("Count"),
            {
              ...numberColumn("Mentor's name"),
              type: "lookup",
              lookupVia: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60",
              lookupShows: "preferredName",
            },
          ],
        }),
      ),
    ).toEqual(["Add lookups once the page is made"]);
  });

  it("refuses two columns of one name, ignoring letter case", () => {
    expect(
      messages(
        privatePageRequestSchema.safeParse({
          name: "Twins",
          columns: [numberColumn("Count"), numberColumn("count")],
        }),
      ),
    ).toEqual(["Give each column its own name"]);
  });

  it.each([
    [" key", "Key"],
    ["ACTIONS", "Actions"],
  ])(
    "refuses a column called %j, a built-in column's name",
    (name, heading) => {
      expect(
        messages(
          privatePageRequestSchema.safeParse({
            name: "Keys",
            columns: [numberColumn("Count"), numberColumn(name)],
          }),
        ),
      ).toEqual([`No column can be called ${heading}`]);
    },
  );
});

describe("privatePageCaps", () => {
  it("caps a person's pages, and a page's columns and rows", () => {
    expect(privatePageCaps).toEqual({ pages: 50, columns: 100, rows: 5000 });
  });

  it("lets a page made at once hold no more columns than a page may", () => {
    expect(mostColumnsAtOnce).toBeLessThanOrEqual(privatePageCaps.columns);
  });

  it("names each cap in its refusal", () => {
    expect(tooManyPages).toBe("Each person can have at most 50 private pages.");
    expect(tooManyColumns).toBe("A page holds at most 100 columns.");
  });

  it.each([
    [0, "A page holds at most 5,000 rows."],
    [1, "A page holds at most 5,000 rows, so 1 more fits."],
    [3, "A page holds at most 5,000 rows, so 3 more fit."],
    [1200, "A page holds at most 5,000 rows, so 1,200 more fit."],
  ])("names the rows that fit when %i more do", (fit, words) => {
    expect(tooManyRows(fit)).toBe(words);
  });
});

describe("pastPrivatePageCaps", () => {
  const atCaps = { pages: 50, columns: 100, rows: 5000 };
  it.each([
    ["nothing at the caps", atCaps, undefined],
    ["nothing below them", { pages: 0, columns: 1, rows: 0 }, undefined],
    ["nothing not counted", {}, undefined],
    ["one page too many", { ...atCaps, pages: 51 }, tooManyPages],
    ["one column too many", { ...atCaps, columns: 101 }, tooManyColumns],
    ["one row too many", { ...atCaps, rows: 5001 }, tooManyRows(0)],
    [
      "pages before columns and rows",
      { pages: 51, columns: 101, rows: 5001 },
      tooManyPages,
    ],
  ])("names %s", (_, counts, refusal) => {
    expect(pastPrivatePageCaps(counts)).toBe(refusal);
  });
});
