// SPDX-License-Identifier: Apache-2.0

// Tests for added Record, lookup, Effort and Files columns: the records offered, values pasted,
// typed, saved, shown, added up, filtered and exported, and what a cell may change.

import {
  type Field,
  fieldTypeSchema,
  holdsDays,
  type Person,
  startingEffortConversions,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  addedColumn,
  addedColumnsOf,
  kindOf,
  withCellChange,
} from "./added-columns.ts";
import { type CellChange, cellKinds } from "./cell-kinds.tsx";
import { exportText, exportValue } from "./exports.ts";
import { filesValue } from "./file-values.ts";
import {
  breaksDown,
  readOnlyFor,
  readOnlyInCell,
  shownInView,
} from "./grid-columns.tsx";
import { pastedRows } from "./grid-saving.ts";
import type { CellRecord } from "./record-table.ts";
import { applyView } from "./table-rows.ts";
import { filesField, teamSizeSettings } from "./test-support.tsx";
import { view } from "./test-table-view.ts";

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
  addedColumn<Person, never>(mentor, [], [], { linkable: { people: [casey] } });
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

describe("a Record column", () => {
  it("offers no records when its table's records aren't given", () => {
    expect(addedColumn<Person, never>(mentor, [], []).choices).toEqual([]);
  });

  it("takes a pasted name, refusing one it doesn't offer", () => {
    expect(cellKinds.record.pasted(linkColumn(), "Casey Fictional")).toEqual({
      value: ["p3"],
    });
    expect(cellKinds.record.pasted(linkColumn(), "Zed Fictional")).toEqual({
      problem: "No Mentor called Zed Fictional.",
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

describe("a lookup", () => {
  it("is an empty text column offering no records, though it keeps its Record column's table", () => {
    const lookup = addedColumn<Person, never>(
      {
        ...mentor,
        id: "f2",
        name: "Mentor's name",
        type: "lookup",
        lookupVia: mentor.id,
        lookupShows: "preferredName",
      },
      [],
      [],
      { linkable: { people: [casey] } },
    );
    expect(lookup.kind).toBe("text");
    expect(lookup.choices).toEqual([]);
    expect(lookup.linksTo).toBeUndefined();
  });
});

describe("an Effort column", () => {
  const rework: Field = {
    ...mentor,
    id: "f2",
    name: "Rework",
    type: "effort",
    linkedTable: null,
  };
  const holding = (hours?: number) =>
    ({
      ...personLinking([]),
      efforts: hours === undefined ? {} : { f2: hours },
    }) as Person;
  const effort = (conversions = startingEffortConversions) =>
    addedColumn<Person, CellChange>(rework, [], [], { conversions });
  const inUnit = (unit: string, places = 2) => {
    const column = effort();
    return shownInView(
      column,
      column.units as NonNullable<typeof column.units>,
      { units: { f2: unit }, places: { f2: places } },
    ).column;
  };

  it("is a number column of hours at first, kept out of Metrics' breakdown", () => {
    const column = effort();
    expect([
      column.kind,
      column.unit?.code,
      column.value(holding(20)),
      column.value(holding()),
      breaksDown(column),
    ]).toEqual(["number", "h", "20", "", false]);
  });

  it("shows hours in the unit chosen, rounded up to its step", () => {
    expect(inUnit("person-days").value(holding(20))).toBe("2.5");
    expect(inUnit("person-weeks").value(holding(20))).toBe("0.6");
  });

  it("saves an amount typed in the unit shown as hours, in the record's efforts, and empties it", () => {
    const inDays = inUnit("person-days");
    expect(inDays.change("2.5")).toEqual({ efforts: { f2: 20 } });
    expect(inDays.change("")).toEqual({ efforts: { f2: null } });
  });

  it("reads a draft's live hours", () => {
    expect(
      effort().live({
        action: "changed",
        changed: ["f2"],
        state: "waiting",
        madeBy: null,
        madeAt: null,
        live: { values: {}, links: {}, efforts: { f2: 8 } },
      }),
    ).toBe("8");
  });

  it("refuses less than none, or more than the largest effort, in the unit shown", () => {
    const inDays = inUnit("person-days");
    expect(cellKinds.number.problem(inDays, "-1")).toBe(
      "Use 0 or more for Rework.",
    );
    expect(cellKinds.number.problem(inDays, "125000")).toBe(
      "Use 124,999.5 or less for Rework.",
    );
    expect(cellKinds.number.problem(inDays, "two")).toBe(
      "Type a number for Rework, such as 1234.5.",
    );
  });

  it("offers every unit with its conversions, or hours alone without them", () => {
    expect(effort().units?.offered.map(({ label }) => label)).toEqual([
      "Hours",
      "Person-days (8 hours)",
      "Person-weeks (8h / PD, 5 days / PW)",
      "Person-months (8h / PD, 20 days / PM)",
      "Person-quarters (8h / PD, 60 days / PQ)",
    ]);
    expect(
      addedColumn<Person, CellChange>(rework, [], []).units?.offered.map(
        ({ key }) => key,
      ),
    ).toEqual(["hours"]);
  });

  it("adds up hours, shown in the unit chosen, and isn't what Metrics adds up at first", () => {
    const inDays = inUnit("person-days", 1);
    expect([
      inDays.sum?.amount(holding(20)),
      inDays.sum?.amount(holding()),
      inDays.sum?.shown?.(28),
      inDays.sum?.atFirst,
    ]).toEqual([20, null, "3.5", undefined]);
  });

  it("is exported as the amount of the unit shown", () => {
    expect(exportValue(inUnit("person-days"), holding(20))).toBe("2.5");
    expect(exportValue(inUnit("person-days"), holding())).toBe("");
  });
});

describe("a Files column", () => {
  // Each file's identifier is its name's place in the fictional names, as a UUID.
  const fictionalNames = [
    "Survey.pdf",
    "Plan.pdf",
    "Offer.pdf",
    "=SUM(A1).pdf",
  ];
  const fileNamed = (name: string) => ({
    id: `00000000-0000-4000-8000-00000000000${String(fictionalNames.indexOf(name))}`,
    name,
    type: "pdf" as const,
    size: 1024,
  });
  const personWith = (id: string, names: string[]) =>
    ({
      ...personLinking([]),
      id,
      files: names.length === 0 ? {} : { f2: names.map(fileNamed) },
    }) as Person;
  const filesColumn = () =>
    addedColumn<Person, never>(filesField("f2", "Attachments"), [], []);
  const people = [
    personWith("p1", ["Survey.pdf"]),
    personWith("p2", []),
    personWith("p3", ["Plan.pdf", "Offer.pdf"]),
  ];
  const shown = (changes: Parameters<typeof view>[0]) =>
    applyView(people, [filesColumn()], view(changes)).map(({ id }) => id);

  const valueOf = (names: string[]) => filesValue(names.map(fileNamed));

  it("holds its files whole, saves them by their identifiers, and is never changed in a cell", () => {
    const column = filesColumn();
    expect(readOnlyInCell(column, "")).toBe(true);
    expect(readOnlyFor(column, "")).toBe(false);
    expect(column.value(personWith("p1", ["Plan.pdf", "Offer.pdf"]))).toEqual(
      valueOf(["Plan.pdf", "Offer.pdf"]),
    );
    expect(cellKinds.files.pasted(column, "Plan.pdf")).toEqual({
      problem: "Add files to Attachments in the details panel.",
    });
    expect(cellKinds.files.change("f2", valueOf(["Plan.pdf"]))).toEqual({
      files: { f2: [fileNamed("Plan.pdf").id] },
    });
    expect(
      cellKinds.files.problem(column, valueOf(["Plan.pdf"])),
    ).toBeUndefined();
  });

  it("is passed over by rows pasted across it", () => {
    expect(
      pastedRows("Plan.pdf", [filesColumn()], 0, 1).map(
        ({ values, problem }) => ({ values, problem }),
      ),
    ).toEqual([{ values: {}, problem: undefined }]);
  });

  it("names each file in a draft's details, and is as wide as a note", () => {
    const column = filesColumn();
    expect(
      cellKinds.files.inDetail(column, valueOf(["Plan.pdf", "Offer.pdf"])),
    ).toEqual(["Plan.pdf", "Offer.pdf"]);
    expect(cellKinds.files.width(column, 3)).toBe(
      cellKinds.note.width(column, 3),
    );
  });

  it("is searched, sorted and filtered by its files' names, empty last", () => {
    expect(shown({ search: "offer" })).toEqual(["p3"]);
    expect(shown({ sort: [{ key: "f2", descending: false }] })).toEqual([
      "p3",
      "p1",
      "p2",
    ]);
    expect(shown({ filters: { f2: { contains: "survey" } } })).toEqual(["p1"]);
    expect(shown({ filters: { f2: { empty: true } } })).toEqual(["p2"]);
  });

  it("is exported by its files' names, a name that starts as a formula made safe", () => {
    const exported = (names: string[]) =>
      exportText("csv", [filesColumn()], [personWith("p1", names)]).split(
        "\r\n",
      )[1];
    expect([
      exported([]),
      exported(["Survey.pdf"]),
      exported(["Plan.pdf", "Offer.pdf"]),
      exported(["=SUM(A1).pdf"]),
    ]).toEqual(["", "Survey.pdf", '"Plan.pdf, Offer.pdf"', "'=SUM(A1).pdf"]);
  });

  it("keeps its files when another cell's change is applied", () => {
    const person = personWith("p1", ["Survey.pdf"]);
    expect(withCellChange(person, { notes: { f9: "Fictional" } })).toEqual(
      expect.objectContaining({
        files: person.files,
        notes: { f9: "Fictional" },
      }),
    );
  });
});

describe("a Calculated team size or end date column", () => {
  it("shows a number of people, or a day", () => {
    expect(kindOf("calculated_team_size")).toBe("number");
    expect(kindOf("calculated_end_date")).toBe("date");
  });

  it("is counted by month in Metrics as an end date, as a date is", () => {
    const columnOf = (type: string, calculation: object) =>
      addedColumn<Person, CellChange>(
        { ...mentor, type, linkedTable: null, calculation } as Field,
        [],
        [],
      );
    const start = { day: "2027-04-05" };
    const effort = { column: "estimateHours" };
    expect(
      breaksDown(
        columnOf("calculated_end_date", { start, effort, team: { people: 2 } }),
      ),
    ).toBe(true);
  });

  it("shows a day for exactly the types that hold one", () => {
    for (const type of fieldTypeSchema.options) {
      expect(kindOf(type) === "date", type).toBe(holdsDays(type));
    }
  });
});

describe("a table's Calculated team size columns", () => {
  const needed = {
    ...mentor,
    id: "f7",
    name: "Team needed",
    type: "calculated_team_size",
    linkedTable: null,
    calculation: {
      start: { day: "2027-04-05" },
      end: { day: "2027-04-09" },
      effort: { column: "estimateHours" },
    },
  } as Field;

  it("are left out without the planning settings, and worked out with them", () => {
    const shown = (team?: { settings: typeof teamSizeSettings; streams: [] }) =>
      addedColumnsOf<CellRecord, CellChange>({
        fields: [needed],
        lists: [],
        order: [],
        team,
      });
    expect(shown()).toEqual([]);
    const [column] = shown({ settings: teamSizeSettings, streams: [] });
    // 32 h + 10% = 35.2 h ÷ (5 × 6.4 h) = 1.1.
    expect(
      column?.value({ id: "r1", estimateHours: 32 } as unknown as CellRecord),
    ).toBe("1.1");
  });
});
