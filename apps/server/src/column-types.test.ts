// SPDX-License-Identifier: Apache-2.0

// Tests for what each type of column on People keeps and holds, apart from the database: the
// settings, tier, values, and live values of choice, web link, note, number, checkbox, text, date,
// link and files columns.

import { describe, expect, it } from "vitest";
import {
  columnTypes,
  liveValuesOf,
  noLiveValues,
  typeOf,
} from "./data/column-types.ts";

const link = { address: "https://example.test/", text: "Example" };
const fileRef = (id: string) => ({
  id,
  name: "Offer.pdf",
  type: "pdf",
  size: 2048,
});
const fileA = fileRef("0b4c1f2e-7d1a-4e3b-9c5d-6f7a8b9c0d1e");
const fileB = fileRef("1c5d2a3f-8e2b-4f4c-8d6e-7a8b9c0d1e2f");
const listOf = new Map([
  ["c1", "l1"],
  ["c2", "l1"],
  ["c9", "l2"],
]);

describe("a column's type", () => {
  it("is a choice column unless recorded as another type", () => {
    expect(typeOf({}).type).toBe("choice");
    expect(typeOf({ type: null }).type).toBe("choice");
    expect(typeOf({ type: "choice" }).type).toBe("choice");
    expect(typeOf({ type: "link" }).type).toBe("link");
    expect(typeOf({ type: "note" }).type).toBe("note");
  });

  it("is refused when Fathom does not know it", () => {
    expect(() => typeOf({ type: "table" })).toThrow(
      "A column has a type Fathom does not know",
    );
  });
});

describe("choice columns", () => {
  const { choice } = columnTypes;
  const settings = choice.settings({ listId: "l1", multiple: false });

  it("keep their list and whether they take several choices, with no visibility", () => {
    expect(settings).toEqual({
      type: "choice",
      listId: "l1",
      visibility: null,
      multiple: false,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it("take their tier from their list", () => {
    expect(
      choice.tier(settings, (listId) =>
        listId === "l1" ? "personal" : "general",
      ),
    ).toBe("personal");
  });

  it.each([
    [["c1"], true],
    [[], true],
    [undefined, true],
    [["c1", "c2"], false],
    [["c9"], false],
    [link, true],
  ])("hold %j: %s", (value, fits) => {
    expect(choice.fits(settings, value, listOf)).toBe(fits);
  });

  it("hold several choices when they take several", () => {
    expect(
      choice.fits(
        { listId: "l1", multiple: true, linkedTable: null },
        ["c1", "c2"],
        listOf,
      ),
    ).toBe(true);
  });

  it("count each choice, and nothing else", () => {
    expect(choice.count(["c1", "c2"])).toBe(2);
    expect(choice.count(link)).toBe(0);
  });

  it("show their live choices beside a draft, or none", () => {
    const live = noLiveValues();
    choice.showLive(live, "f1", ["c1"]);
    choice.showLive(live, "f2", undefined);
    expect(live).toEqual({
      ...noLiveValues(),
      values: { f1: ["c1"], f2: [] },
    });
  });
});

describe("web link columns", () => {
  const { link: linkType } = columnTypes;
  const settings = linkType.settings({
    visibility: "confidential",
    listId: "l1",
  });

  it("keep a visibility of their own, and no list", () => {
    expect(settings).toEqual({
      type: "link",
      listId: null,
      visibility: "confidential",
      multiple: false,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it("take their tier from their visibility, or the most sensitive for one not known", () => {
    expect(linkType.tier(settings, () => "general")).toBe("confidential");
    expect(
      linkType.tier(
        linkType.settings({ visibility: "secret" }),
        () => "general",
      ),
    ).toBe("confidential");
  });

  it.each([
    [link, true],
    [undefined, true],
    [[], true],
    [null, true],
    [["c1"], false],
    ["https://example.test/", false],
    [{ address: "https://example.test/" }, false],
  ])("hold %j: %s", (value, fits) => {
    expect(linkType.fits(settings, value, listOf)).toBe(fits);
  });

  it("count one link, and nothing else", () => {
    expect(linkType.count(link)).toBe(1);
    expect(linkType.count([])).toBe(0);
  });

  it("show their live link beside a draft, or nothing when there is none", () => {
    const live = noLiveValues();
    linkType.showLive(live, "f1", link);
    linkType.showLive(live, "f2", []);
    expect(live).toEqual({
      ...noLiveValues(),
      links: { f1: link },
    });
  });
});

describe("note columns", () => {
  const { note } = columnTypes;
  const settings = note.settings({ visibility: "personal", listId: "l1" });

  it("keep a visibility of their own, and no list", () => {
    expect(settings).toEqual({
      type: "note",
      listId: null,
      visibility: "personal",
      multiple: false,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it("take their tier from their visibility, or the most sensitive for one not known", () => {
    expect(note.tier(settings, () => "general")).toBe("personal");
    expect(
      note.tier(note.settings({ visibility: "secret" }), () => "general"),
    ).toBe("confidential");
  });

  it.each([
    ["*Kind*", true],
    [undefined, true],
    [[], true],
    [null, true],
    ["", false],
    [["c1"], false],
    [link, false],
  ])("hold %j: %s", (value, fits) => {
    expect(note.fits(settings, value, listOf)).toBe(fits);
  });

  it("count one note, and nothing else", () => {
    expect(note.count("*Kind*")).toBe(1);
    expect(note.count("")).toBe(0);
    expect(note.count([])).toBe(0);
  });

  it("show their live note beside a draft, or nothing when there is none", () => {
    const live = noLiveValues();
    note.showLive(live, "f1", "*Kind*");
    note.showLive(live, "f2", []);
    expect(live).toEqual({
      ...noLiveValues(),
      notes: { f1: "*Kind*" },
    });
  });
});

describe("number columns", () => {
  const number = columnTypes.number;
  const settings = { listId: null, multiple: false, linkedTable: null };

  it("have a visibility of their own, as their tier", () => {
    expect(number.settings({ visibility: "personal" })).toEqual({
      type: "number",
      listId: null,
      visibility: "personal",
      multiple: false,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it.each([
    [0, true],
    [-1.5, true],
    [undefined, true],
    [[], true],
    [null, true],
    ["1", false],
    [["c1"], false],
    [0.1 + 0.2, false],
  ])("hold %j: %s", (value, fits) => {
    expect(number.fits(settings, value, new Map())).toBe(fits);
  });

  it("count one number, 0 included, and nothing else", () => {
    expect(number.count(0)).toBe(1);
    expect(number.count("1")).toBe(0);
    expect(number.count([])).toBe(0);
  });

  it("show their live number beside a draft, 0 included, or nothing when there is none", () => {
    const live = noLiveValues();
    number.showLive(live, "f1", 0);
    number.showLive(live, "f2", []);
    expect(live.numbers).toEqual({ f1: 0 });
  });
});

describe("checkbox columns", () => {
  const { flag } = columnTypes;
  const settings = { listId: null, multiple: false, linkedTable: null };

  it("have a visibility of their own, as their tier", () => {
    expect(flag.settings({ visibility: "personal" })).toEqual({
      type: "flag",
      listId: null,
      visibility: "personal",
      multiple: false,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it.each([
    [true, true],
    [undefined, true],
    [[], true],
    [null, true],
    [false, false],
    ["yes", false],
    [1, false],
  ])("hold %j: %s", (value, fits) => {
    expect(flag.fits(settings, value, new Map())).toBe(fits);
  });

  it("count a ticked box, and nothing else", () => {
    expect(flag.count(true)).toBe(1);
    expect(flag.count(false)).toBe(0);
    expect(flag.count([])).toBe(0);
  });

  it("show their live box beside a draft only while it is ticked", () => {
    const live = noLiveValues();
    flag.showLive(live, "f1", true);
    flag.showLive(live, "f2", []);
    expect(live.flags).toEqual({ f1: true });
  });
});

describe("text columns", () => {
  const { text } = columnTypes;
  const settings = text.settings({ visibility: "general" });

  it("have a visibility of their own", () => {
    expect(settings).toEqual({
      type: "text",
      listId: null,
      visibility: "general",
      multiple: false,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it.each([
    [{ text: "North 4-12" }, true],
    [{ text: "North\nwing" }, false],
    [{ text: "x".repeat(200) }, true],
    [{ text: "x".repeat(201) }, false],
    [{ text: "" }, false],
    [undefined, true],
    [[], true],
    ["North 4-12", false],
    [link, false],
  ])("hold %j: %s", (value, fits) => {
    expect(text.fits(settings, value, new Map())).toBe(fits);
  });

  it("count one text, and never a note", () => {
    expect(text.count({ text: "North 4-12" })).toBe(1);
    expect(text.count("North 4-12")).toBe(0);
    expect(columnTypes.note.count({ text: "North 4-12" })).toBe(0);
  });

  it("show their live text beside a draft, or nothing when there is none", () => {
    const live = noLiveValues();
    text.showLive(live, "f1", { text: "North 4-12" });
    text.showLive(live, "f2", []);
    expect(live.texts).toEqual({ f1: "North 4-12" });
  });
});

describe("date columns", () => {
  const { date } = columnTypes;
  const settings = { listId: null, multiple: false, linkedTable: null };

  it("have a visibility of their own, as their tier", () => {
    expect(date.settings({ visibility: "personal" })).toEqual({
      type: "date",
      listId: null,
      visibility: "personal",
      multiple: false,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it.each([
    [{ date: "2026-03-14" }, true],
    [{ date: "2028-02-29" }, true],
    [{ date: "2026-02-30" }, false],
    [{ date: "2026-3-14" }, false],
    [{ date: "" }, false],
    [{ date: "2026-03-14", text: "x" }, false],
    [undefined, true],
    [[], true],
    ["2026-03-14", false],
    [{ text: "2026-03-14" }, false],
  ])("hold %j: %s", (value, fits) => {
    expect(date.fits(settings, value, new Map())).toBe(fits);
  });

  it("count one day, never a note's or a text's, and are never counted as either", () => {
    expect(date.count({ date: "2026-03-14" })).toBe(1);
    expect(date.count("2026-03-14")).toBe(0);
    expect(date.count({ text: "2026-03-14" })).toBe(0);
    expect(columnTypes.note.count({ date: "2026-03-14" })).toBe(0);
    expect(columnTypes.text.count({ date: "2026-03-14" })).toBe(0);
  });

  it("show their live day beside a draft, or nothing when there is none", () => {
    const live = noLiveValues();
    date.showLive(live, "f1", { date: "2026-03-14" });
    date.showLive(live, "f2", []);
    expect(live.days).toEqual({ f1: "2026-03-14" });
  });
});

describe("link columns", () => {
  const { record } = columnTypes;
  const one = { listId: null, multiple: false, linkedTable: "people" };
  const several = { ...one, multiple: true };

  it("keep their table, a visibility of their own, and whether they take several records", () => {
    expect(
      record.settings({
        visibility: "personal",
        linkedTable: "features",
        multiple: true,
      }),
    ).toEqual({
      type: "record",
      listId: null,
      visibility: "personal",
      multiple: true,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: "features",
    });
  });

  it("are refused a table Fathom doesn't link to", () => {
    expect(() =>
      record.settings({ visibility: "general", linkedTable: "lists" }),
    ).toThrow();
  });

  it.each([
    [one, { people: ["p1"] }, true],
    [one, { people: ["p1", "p2"] }, false],
    [several, { people: ["p1", "p2"] }, true],
    [one, { features: ["f1"] }, false],
    [one, { people: [] }, false],
    [one, { people: ["p1"], features: ["f1"] }, false],
    [one, ["p1"], false],
    [one, undefined, true],
    [one, [], true],
  ])("with %j, hold %j: %s", (settings, value, fits) => {
    expect(record.fits(settings, value, new Map())).toBe(fits);
  });

  it("count each record linked, never choices, and are never counted as choices", () => {
    expect(record.count({ people: ["p1", "p2"] })).toBe(2);
    expect(record.count(["p1"])).toBe(0);
    expect(columnTypes.choice.count({ people: ["p1"] })).toBe(0);
  });

  it("show their live records beside a draft, or nothing when there are none", () => {
    const live = noLiveValues();
    record.showLive(live, "f1", { features: ["a1", "a2"] });
    record.showLive(live, "f2", []);
    expect(live.linked).toEqual({ f1: ["a1", "a2"] });
  });

  it("hold each record in the values table's column for its table", () => {
    expect(record.rows({ people: ["p1", "p2"] })).toEqual([
      { linkedPersonId: "p1" },
      { linkedPersonId: "p2" },
    ]);
    expect(record.rows({ features: ["a1"] })).toEqual([
      { linkedFeatureId: "a1" },
    ]);
  });
});

describe("files columns", () => {
  const { files } = columnTypes;
  const several = { listId: null, multiple: true, linkedTable: null };

  it("keep a visibility of their own, always take several files, and keep no list or table", () => {
    expect(
      files.settings({
        visibility: "personal",
        listId: "l1",
        linkedTable: "people",
        multiple: false,
      }),
    ).toEqual({
      type: "files",
      listId: null,
      visibility: "personal",
      multiple: true,
      unit: null,
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it.each([
    [{ files: [fileA, fileB] }, true],
    [{ files: Array.from({ length: 10 }, () => fileA) }, true],
    [{ files: Array.from({ length: 11 }, () => fileA) }, false],
    [{ files: [] }, false],
    [{ files: [{ ...fileA, type: "exe" }] }, false],
    [{ files: [fileA], people: ["p1"] }, false],
    [[fileA.id], false],
    [undefined, true],
    [[], true],
  ])("hold %j: %s", (value, fits) => {
    expect(files.fits(several, value, new Map())).toBe(fits);
  });

  it("count each file, never linked records, and are never counted as linked records", () => {
    expect(files.count({ files: [fileA, fileB] })).toBe(2);
    expect(files.count({ people: ["p1"] })).toBe(0);
    expect(columnTypes.record.count({ files: [fileA] })).toBe(0);
  });

  it("show their live files beside a draft, or nothing when there are none", () => {
    const live = noLiveValues();
    files.showLive(live, "f1", { files: [fileA] });
    files.showLive(live, "f2", []);
    expect(live.files).toEqual({ f1: [fileA] });
  });
});

describe("Duration columns", () => {
  const { duration } = columnTypes;

  it("keep the unit a bare number takes, a visibility of their own, and no list", () => {
    expect(
      duration.settings({ unit: "wd", visibility: "personal", listId: "l1" }),
    ).toEqual({
      type: "duration",
      listId: null,
      visibility: "personal",
      multiple: false,
      unit: "wd",
      calculation: null,
      lookupVia: null,
      lookupShows: null,
      linkedTable: null,
    });
  });

  it("keep no unit for one recorded without a known unit", () => {
    expect(duration.settings({ unit: "sprints" }).unit).toBeNull();
  });

  it("hold one whole length in a known unit, and nothing else", () => {
    expect(duration.count({ amount: 2, unit: "wk" })).toBe(1);
    expect(duration.count({ amount: 1.5, unit: "mo" })).toBe(0);
    expect(duration.count({ amount: 2, unit: "wk", text: "2 wk" })).toBe(0);
    expect(duration.count({ date: "2026-03-14" })).toBe(0);
  });
});

describe("calculated columns", () => {
  const { calculated_date: calculatedDate } = columnTypes;
  const calculation = {
    start: { today: true },
    add: { column: "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60" },
  };

  it("keep their calculation and a visibility of their own, and hold no value", () => {
    expect(
      calculatedDate.settings({ calculation, visibility: "personal" }),
    ).toEqual({
      type: "calculated_date",
      listId: null,
      visibility: "personal",
      multiple: false,
      unit: null,
      calculation,
      linkedTable: null,
      lookupVia: null,
      lookupShows: null,
    });
    expect(calculatedDate.count({ date: "2026-03-14" })).toBe(0);
    expect(
      calculatedDate.fits(
        { listId: null, multiple: false, linkedTable: null },
        { date: "2026-03-14" },
        new Map(),
      ),
    ).toBe(false);
    const live = noLiveValues();
    calculatedDate.showLive(live, "f2", undefined);
    expect(live).toEqual(noLiveValues());
  });

  it("keep no calculation for one recorded without a known one", () => {
    expect(
      calculatedDate.settings({ calculation: { start: "today" } }).calculation,
    ).toBeNull();
  });
});

describe("lookups", () => {
  const { lookup } = columnTypes;
  const via = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f61";

  it("keep what they follow and show, their Record column's table, and hold no value", () => {
    expect(
      lookup.settings({
        visibility: "personal",
        linkedTable: "people",
        lookupVia: via,
        lookupShows: "preferredName",
      }),
    ).toEqual({
      type: "lookup",
      listId: null,
      visibility: "personal",
      multiple: false,
      unit: null,
      calculation: null,
      linkedTable: "people",
      lookupVia: via,
      lookupShows: "preferredName",
    });
    expect(lookup.count({ text: "Desk" })).toBe(0);
  });

  it("link to no table until the server has found their Record column", () => {
    expect(
      lookup.settings({ lookupVia: via, lookupShows: "preferredName" })
        .linkedTable,
    ).toBeNull();
  });
});

describe("the values table's rows", () => {
  it("hold each type's value in its own column, and nothing for a value of another type", () => {
    const values = [
      ["c1"],
      link,
      "*Kind*",
      0,
      true,
      { text: "Desk" },
      { date: "2026-03-14" },
      { people: ["p1"] },
      { files: [fileA, fileB] },
      { amount: 2, unit: "wk" },
      { hours: 12.5 },
    ];
    // Each type's rows for the one value of those it holds, by that value's place.
    const held = (place: number, rows: object[]) =>
      values.map((_, index) => (index === place ? rows : []));
    const holdsNone = values.map(() => []);
    expect(
      Object.values(columnTypes).map((type) => [
        type.type,
        values.map((value) => type.rows(value)),
      ]),
    ).toEqual([
      ["choice", held(0, [{ choiceId: "c1" }])],
      ["link", held(1, [{ linkAddress: link.address, linkText: link.text }])],
      ["note", held(2, [{ note: "*Kind*" }])],
      ["number", held(3, [{ number: 0 }])],
      ["flag", held(4, [{ flag: true }])],
      ["text", held(5, [{ text: "Desk" }])],
      ["date", held(6, [{ date: "2026-03-14" }])],
      ["record", held(7, [{ linkedPersonId: "p1" }])],
      ["files", held(8, [{ fileId: fileA.id }, { fileId: fileB.id }])],
      ["duration", held(9, [{ durationAmount: 2, durationUnit: "wk" }])],
      ["effort", held(10, [{ number: 12.5 }])],
      ["calculated_date", holdsNone],
      ["calculated_duration", holdsNone],
      ["calculated_team_size", holdsNone],
      ["calculated_end_date", holdsNone],
      ["lookup", holdsNone],
    ]);
  });
});

describe("live values", () => {
  it("are read by the type each value recorded is of", () => {
    expect(
      liveValuesOf(
        new Map<string, unknown>([
          ["f1", ["c1"]],
          ["f2", true],
          ["f3", 0],
          ["f4", []],
          ["f5", { text: "North 4-12" }],
          ["f6", "*Kind*"],
          ["f7", { date: "2026-03-14" }],
          ["f8", { people: ["p1"] }],
          ["f9", { amount: -1, unit: "mo" }],
          ["f10", { hours: 7.5 }],
          ["f11", { files: [fileA] }],
        ]),
      ),
    ).toEqual({
      ...noLiveValues(),
      values: { f1: ["c1"] },
      numbers: { f3: 0 },
      flags: { f2: true },
      texts: { f5: "North 4-12" },
      notes: { f6: "*Kind*" },
      days: { f7: "2026-03-14" },
      linked: { f8: ["p1"] },
      durations: { f9: { amount: -1, unit: "mo" } },
      efforts: { f10: 7.5 },
      files: { f11: [fileA] },
    });
  });
});
