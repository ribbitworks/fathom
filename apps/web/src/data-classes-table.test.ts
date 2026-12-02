// SPDX-License-Identifier: Apache-2.0

// Tests for the Data classes table's rows and what the shared table is told about them: a row for
// each built-in detail, added column and list, with its kind, class and what it is about, in order
// of kind then name, the columns, keys and grouping, and Change class… in each row's menu.

import { classifiedFieldSchema, defaultClasses, shownIn } from "@fathom/shared";
import { heldWords } from "./draft-details.tsx";
import { rowHeldNoteId } from "./row-menus.tsx";
import { describe, expect, it, vi } from "vitest";
import {
  changeClassOffer,
  classPlaceOf,
  classColumnOrder,
  classColumns,
  classRows,
  type ClassRow,
  dataClassesTable,
} from "./data-classes-table.tsx";
import {
  classifierPermissions,
  draftedColumn,
  draftedList,
  profile,
  removedList,
  site,
  sites,
  sizes,
  unused,
} from "./test-data-classes.ts";

const rowsOf = (
  given: Partial<Parameters<typeof classRows>[0]> = {},
): ClassRow[] =>
  classRows({
    dataClasses: defaultClasses,
    fields: [site, profile],
    lists: [sites, sizes, unused],
    listsShown: true,
    ...given,
  });

const rowNamed = (rows: readonly ClassRow[], name: string): ClassRow => {
  const row = rows.find((one) => one.name === name);
  if (row === undefined) throw new Error(`No row named ${name}`);
  return row;
};

describe("the Data classes table's rows", () => {
  it("makes a row of each built-in detail, with its class and every page and view that needs it", () => {
    const rows = rowsOf({ fields: [], lists: [] });
    expect(rows.map(({ id }) => id).sort()).toEqual(
      [...classifiedFieldSchema.options].sort(),
    );
    expect(rowNamed(rows, "Start date")).toMatchObject({
      id: "startDate",
      kind: "detail",
      visibility: defaultClasses.startDate,
      about: `These need it: ${shownIn("startDate").join(", ")}.`,
      uses: shownIn("startDate"),
      hasOwnClass: true,
    });
  });

  it("makes a row of each added column, one taking its list's class changing with the list", () => {
    const rows = rowsOf();
    expect(rowNamed(rows, "Profile")).toMatchObject({
      id: profile.id,
      kind: "column",
      visibility: "personal",
      about: "People shows it.",
      uses: undefined,
      hasOwnClass: true,
    });
    expect(rowNamed(rows, "Site")).toMatchObject({
      kind: "column",
      visibility: "general",
      about: "People shows it. It takes its list's class, Sites.",
      hasOwnClass: false,
    });
  });

  it("leaves out a column whose list isn't known, rather than guess its class", () => {
    const rows = rowsOf({ lists: [sizes] });
    expect(rows.map(({ name }) => name)).not.toContain("Site");
    expect(rows.map(({ name }) => name)).toContain("Profile");
  });

  it("names every column using a list, on any table, as Used by names them, and nothing for a list nothing uses", () => {
    const rows = rowsOf();
    expect(rowNamed(rows, "Sizes")).toMatchObject({
      kind: "list",
      about: "Activities: Size, Features: Size",
      uses: ["Activities: Size", "Features: Size"],
      hasOwnClass: true,
    });
    expect(rowNamed(rows, "Sites").about).toBe("People: Site");
    expect(rowNamed(rows, "Certifications")).toMatchObject({
      about: "",
      uses: [],
    });
    expect(
      rowNamed(rowsOf({ lists: [{ ...sites, usedBy: undefined }] }), "Sites")
        .about,
    ).toBe("");
  });

  it("leaves out the lists and columns only drafted to be added, or drafted to be removed", () => {
    const names = rowsOf({
      fields: [site, draftedColumn],
      lists: [sites, draftedList, removedList],
    }).map(({ name }) => name);
    expect(names).toContain("Sites");
    expect(names).not.toContain("Drafted column");
    expect(names).not.toContain("Drafted");
    expect(names).not.toContain("Removed");
  });

  it("leaves out the lists for a role that doesn't read them, still giving a column its list's class", () => {
    const rows = rowsOf({
      lists: [{ ...sites, visibility: "personal" }],
      listsShown: false,
    });
    expect(rows.filter(({ kind }) => kind === "list")).toEqual([]);
    expect(rowNamed(rows, "Site").visibility).toBe("personal");
  });

  it("orders the rows by kind, then by name, ignoring letter case and accents", () => {
    const rows = rowsOf({
      fields: [
        { ...profile, id: "f4", name: "zone" },
        { ...profile, id: "f5", name: "Échelon" },
        profile,
      ],
      lists: [sites, unused],
    });
    expect(rows.map(({ kind }) => kind)).toEqual([
      ...classifiedFieldSchema.options.map(() => "detail"),
      "column",
      "column",
      "column",
      "list",
      "list",
    ]);
    expect(rows.slice(-5).map(({ name }) => name)).toEqual([
      "Échelon",
      "Profile",
      "zone",
      "Certifications",
      "Sites",
    ]);
    const details = rows.slice(0, classifiedFieldSchema.options.length);
    expect(details.map(({ name }) => name)).toEqual(
      details.map(({ name }) => name).sort((a, b) => a.localeCompare(b)),
    );
  });

  it("names who is changing a column or a list", () => {
    const rows = rowsOf({
      fields: [{ ...profile, heldBy: "Fictional Editor" }],
      lists: [{ ...sites, heldBy: "Fictional Editor" }],
    });
    expect(rowNamed(rows, "Profile").heldBy).toBe("Fictional Editor");
    expect(rowNamed(rows, "Sites").heldBy).toBe("Fictional Editor");
    expect(rowNamed(rows, "Start date").heldBy).toBeUndefined();
  });
});

describe("the Data classes table", () => {
  it("starts with Name, Kind, Class and About, read by each row's values", () => {
    const rows = rowsOf();
    const columns = classColumns(rows);
    const row = rowNamed(rows, "Sites");
    expect(columns.map(({ key }) => key)).toEqual(classColumnOrder);
    expect(columns.map((column) => [column.label, column.value(row)])).toEqual([
      ["Name", "Sites"],
      ["Kind", ["list"]],
      ["Class", ["general"]],
      ["About", "People: Site"],
    ]);
  });

  it("lists in an item's details what About names, where it names any", () => {
    const rows = rowsOf();
    const about = classColumns(rows).find(({ key }) => key === "about");
    expect(about?.details?.(rowNamed(rows, "Sizes"))).toBeDefined();
    for (const name of ["Profile", "Certifications"]) {
      expect(about?.details?.(rowNamed(rows, name))).toBeUndefined();
    }
  });

  it("offers the kinds in their own order, and the classes by name, in their filters", () => {
    const [, kind, dataClass] = classColumns(
      rowsOf({ dataClasses: { ...defaultClasses, startDate: "general" } }),
    );
    expect(kind?.choices.map(({ label }) => label)).toEqual([
      "Built-in detail",
      "Column",
      "List",
    ]);
    expect(dataClass?.choices.map(({ label }) => label)).toEqual([
      "Confidential",
      "General",
      "Personal",
    ]);
  });

  it("keys columns and lists, but not built-in details", () => {
    const table = dataClassesTable({ onOpen: vi.fn(), menuItems: () => null });
    const rows = rowsOf();
    expect(table.keyOf?.(rowNamed(rows, "Sites"))).toEqual({
      kind: "list",
      keyNumber: 3,
    });
    expect(table.keyOf?.(rowNamed(rows, "Profile"))).toEqual({
      kind: "column",
      keyNumber: 8,
    });
    expect(table.keyOf?.(rowNamed(rows, "Start date"))).toBeUndefined();
  });

  it("links a column to People, and a list to Lists, but not a built-in detail", () => {
    const rows = rowsOf();
    expect(classPlaceOf(rowNamed(rows, "Profile"))).toEqual({
      kind: "column",
      keyNumber: 8,
      table: "people",
    });
    expect(classPlaceOf(rowNamed(rows, "Sites"))).toEqual({
      kind: "list",
      keyNumber: 3,
    });
    expect(classPlaceOf(rowNamed(rows, "Start date"))).toBeUndefined();
  });

  it("groups by kind, under a heading for each in kind order", () => {
    const table = dataClassesTable({ onOpen: vi.fn(), menuItems: () => null });
    const rows = rowsOf();
    const [kind] = table.groupings ?? [];
    expect(kind).toMatchObject({ key: "kind", label: "Kind", holds: "list" });
    expect(
      ["Start date", "Profile", "Sites"].map((name) =>
        kind?.of(rowNamed(rows, name)),
      ),
    ).toEqual([
      [{ key: "detail", label: "Built-in details", rank: 0 }],
      [{ key: "column", label: "Columns", rank: 1 }],
      [{ key: "list", label: "Lists", rank: 2 }],
    ]);
  });

  it("shows rows as they are, and opens a row's details", () => {
    const onOpen = vi.fn();
    const table = dataClassesTable({ onOpen, menuItems: () => null });
    const rows = rowsOf();
    expect(table.liveRecords(rows)).toEqual(rows);
    table.showDetails?.(rowNamed(rows, "Sites"));
    expect(onOpen).toHaveBeenCalledWith(sites.id);
  });
});

describe("Change class… in an item's menu", () => {
  const rows = rowsOf();

  it("is offered for an item with a class of its own", () => {
    expect(
      changeClassOffer(
        rowNamed(rows, "Start date"),
        classifierPermissions,
        true,
      ),
    ).toEqual({ reason: undefined, describedBy: undefined });
  });

  it("is not offered for a column taking its list's class", () => {
    expect(
      changeClassOffer(rowNamed(rows, "Site"), classifierPermissions, true),
    ).toBeUndefined();
  });

  it("is turned off for a class the role can't see, saying why", () => {
    expect(
      changeClassOffer(
        rowNamed(rows, "Hiring plan"),
        classifierPermissions,
        true,
      ),
    ).toEqual({
      reason: "This role can't see Confidential data",
      describedBy: undefined,
    });
  });

  describe("while someone else is changing the item", () => {
    const held = rowNamed(
      rowsOf({ lists: [{ ...sites, heldBy: "Fictional Editor" }] }),
      "Sites",
    );

    it("gives the row menu's line saying who as its reason", () => {
      expect(changeClassOffer(held, classifierPermissions, true)).toEqual({
        reason: undefined,
        describedBy: rowHeldNoteId(sites.id),
      });
    });

    it("says who itself in a panel's menu, which has no such line", () => {
      expect(changeClassOffer(held, classifierPermissions, false)).toEqual({
        reason: heldWords("Fictional Editor"),
        describedBy: undefined,
      });
    });

    it("gives a class the role can't see as its reason first", () => {
      const heldHidden = rowNamed(
        rowsOf({
          lists: [
            {
              ...sites,
              heldBy: "Fictional Editor",
              visibility: "confidential",
            },
          ],
        }),
        "Sites",
      );
      expect(
        changeClassOffer(heldHidden, classifierPermissions, true)?.reason,
      ).toBe("This role can't see Confidential data");
    });
  });
});
