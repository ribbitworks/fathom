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

  describe("with a linked record's draft changing the column shown", () => {
    const liveSites = new Map([
      ["p-ines", "Northmere"],
      ["p-tomas", "Kestrel Bay"],
    ]);
    const drafts = new Map([
      [
        "p-tomas",
        { draft: { state: "rejected" as const }, by: "Fictional Editor" },
      ],
      [
        "p-quiet",
        {
          draft: { state: "waiting" as const, unpublished: true },
          by: "Fictional Planner",
        },
      ],
    ]);
    const drafted: LookupTexts = (table, shows, asLive) => {
      if (asLive === true) return (id) => liveSites.get(id) ?? "";
      const words = texts(table, shows);
      return words === undefined
        ? undefined
        : Object.assign((id: string) => words(id), {
            draftOf: (id: string) => drafts.get(id),
          });
    };
    const column = lookup([mentor, mentorSite], drafted);

    it("are marked by it, as a value another record's draft changes, naming what it was live", () => {
      expect(column.changedElsewhere?.(record(["p-ines", "p-tomas"]))).toEqual({
        draft: { state: "rejected" },
        by: "Fictional Editor",
        live: undefined,
        was: "Northmere, Kestrel Bay",
      });
    });

    it("are marked by a waiting one first, of several, credited to each who drafted them", () => {
      const mark = column.changedElsewhere?.(record(["p-tomas", "p-quiet"]));
      expect([mark?.draft, mark?.by]).toEqual([
        { state: "waiting", unpublished: true },
        "Fictional Editor and Fictional Planner",
      ]);
    });

    it("are unmarked where no linked record's draft changes it", () => {
      expect(column.changedElsewhere?.(record(["p-ines"]))).toBeUndefined();
      expect(
        lookup([mentor, mentorSite], texts).changedElsewhere?.(
          record(["p-tomas"]),
        ),
      ).toBeUndefined();
    });

    it("show the linked records' live words in a Live row", () => {
      expect(column.liveContent?.(record(["p-ines", "p-tomas"]))).toBe(
        "Northmere, Kestrel Bay",
      );
    });
  });

  it("fall on a timeline where each linked record's value does, as it is live too", () => {
    const on = (day: string) => [{ first: day, last: day, words: day }];
    const days =
      (places: ReadonlyMap<string, string>): LookupTexts =>
      () =>
        Object.assign(() => "", {
          spots: (id: string) => {
            const day = places.get(id);
            return day === undefined ? [] : on(day);
          },
        });
    const drafted = days(
      new Map([
        ["p-ines", "2027-01-04"],
        ["p-tomas", "2027-03-01"],
      ]),
    );
    const live = days(new Map([["p-ines", "2026-12-01"]]));
    const column = lookup([mentor, mentorSite], (table, shows, asLive) =>
      (asLive === true ? live : drafted)(table, shows),
    );
    const both = record(["p-ines", "p-unseen", "p-tomas"]);
    expect(column.spots?.(both)).toEqual([
      ...on("2027-01-04"),
      ...on("2027-03-01"),
    ]);
    expect(column.linkedLiveSpots?.(both)).toEqual(on("2026-12-01"));
    expect(lookup([mentor, mentorSite], texts).spots).toBeUndefined();
  });

  it("fall nowhere as they are live while the live table isn't read", () => {
    const column = lookup([mentor, mentorSite], (_table, _shows, asLive) =>
      asLive === true
        ? undefined
        : Object.assign(() => "", { spots: () => [] }),
    );
    expect(column.linkedLiveSpots?.(record(["p-ines"]))).toEqual([]);
  });

  it("are empty for a record linking nothing", () => {
    const column = lookup([mentor, mentorSite], texts);
    expect(column.value({ ...record([]), linked: {} })).toBe("");
  });

  it("are empty until the linked table is read, the column marked unread until then", () => {
    const column = lookup([mentor, mentorSite]);
    expect(column.value(record(["p-ines"]))).toBe("");
    expect(column.wordsUnread).toBe(true);
    expect(lookup([mentor, mentorSite], texts).wordsUnread).toBeUndefined();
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
