// SPDX-License-Identifier: Apache-2.0

// Tests for the shared table's rows under the user's private change over a published draft, with a
// made-up kind of record, gadgets.

import { describe, expect, it } from "vitest";
import type { Field, List } from "@fathom/shared";
import type { GridDraft, RecordTable } from "./record-table.ts";
import { recordCell, waiting } from "./test-support.tsx";
import { wordsColumn } from "./grid-columns.tsx";
import {
  colour,
  colours,
  type Gadget,
  type GadgetChange,
  gadget,
  gadgetTable,
  renderGadgets,
} from "./test-gadgets.tsx";

describe("a read-only table's rows under a private change over a published draft", () => {
  const cellOf = (id: string, columnKey: string) =>
    recordCell(id, columnKey) as HTMLElement;

  const renderReadOnly = ({
    gadgets,
    table = gadgetTable(),
    fields = [],
    lists = [],
  }: {
    gadgets: Gadget[];
    table?: RecordTable<Gadget, GadgetChange, GadgetChange>;
    fields?: Field[];
    lists?: List[];
  }) => renderGadgets({ gadgets, table, canEdit: false, fields, lists });

  // The same column's cell on the published draft's row, which follows the record's own.
  const sharedCellOf = (id: string, columnKey: string) => {
    const own = cellOf(id, columnKey);
    const row = own.closest("tr") as HTMLElement;
    expect(row.nextElementSibling?.className).toMatch(/sharedRow/);
    return row.nextElementSibling?.children[
      [...row.children].indexOf(own)
    ] as HTMLElement;
  };
  const marksOf = (cell: HTMLElement) => [
    ["draftCell", "rejectedCell", "changedValue"].find((tint) =>
      cell.className.includes(tint),
    ),
    ["draftMark", "draftRejected", "privateMark"].find(
      (dot) => cell.querySelector(`[class*="${dot}"]`) !== null,
    ),
  ];

  // g1's private change over its published draft, both changing the fields given.
  const overPublished = (
    fields: GadgetChange,
    more: Partial<Gadget> = {},
  ): Gadget =>
    gadget("g1", {
      ...fields,
      values: fields.values ?? {},
      ...more,
      draft: {
        ...waiting,
        action: "changed",
        changed: Object.keys(fields),
        live: { values: {}, links: {} },
        unpublished: true,
        shared: {
          action: "changed",
          state: "waiting",
          fields: { ...fields, values: fields.values ?? {}, links: {} },
          changed: Object.keys(fields),
        },
      },
    });
  const codeChangedElsewhere = (
    state: GridDraft["state"],
  ): RecordTable<Gadget, GadgetChange, GadgetChange> => {
    const shown = gadgetTable();
    return {
      ...shown,
      columnsFor: (...given) =>
        shown.columnsFor(...given).map((column) =>
          column.key === "code"
            ? {
                ...column,
                changedElsewhere: () => ({
                  draft: { ...waiting, state, action: "changed" as const },
                  by: "Fictional Editor",
                  live: undefined,
                  was: "OLD",
                }),
              }
            : column,
        ),
    };
  };

  it("shades the published draft's row as that draft has the record, not as the private change has it", () => {
    const shown = gadgetTable();
    renderReadOnly({
      gadgets: [
        gadget("g1", {
          code: "MINE",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["code"],
            live: { code: "LIVE", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: { code: "SHARED", values: {}, links: {} },
              changed: ["code"],
            },
          },
        }),
      ],
      table: {
        ...shown,
        columnsFor: (...given) =>
          shown
            .columnsFor(...given)
            .map((column) =>
              column.key === "code"
                ? { ...column, shaded: (one: Gadget) => one.code === "SHARED" }
                : column,
            ),
      },
    });

    expect(cellOf("g1", "code").hasAttribute("data-shaded")).toBe(false);
    expect(sharedCellOf("g1", "code").hasAttribute("data-shaded")).toBe(true);
  });

  it("leaves a value a private change makes untinted, only semibold", () => {
    const changed = (id: string, unpublished: boolean) =>
      gadget(id, {
        draft: {
          ...waiting,
          action: "changed",
          changed: ["code"],
          live: { code: "OLD", values: {}, links: {} },
          unpublished,
        },
      });
    renderReadOnly({ gadgets: [changed("g1", true), changed("g2", false)] });

    expect(cellOf("g1", "code").className).not.toContain("draftCell");
    expect(cellOf("g1", "code").className).toContain("changedValue");
    expect(cellOf("g2", "code").className).toContain("draftCell");
  });

  it("shows a rejected draft under a private change over it, tinted as rejected where it changes a value", () => {
    const shown = gadgetTable();
    renderReadOnly({
      table: {
        ...shown,
        columnsFor: (...given) =>
          shown
            .columnsFor(...given)
            .map((column) =>
              column.key === "code"
                ? { ...column, content: (one: Gadget) => `Code ${one.code}` }
                : column,
            ),
      },
      gadgets: [
        gadget("g1", {
          code: "MINE",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["code"],
            live: { code: "OLD", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "rejected",
              fields: { code: "THEIRS", values: {}, links: {} },
              changed: ["code"],
            },
          },
        }),
      ],
    });

    const rejectedRow = cellOf("g1", "code").closest("tr")
      ?.nextElementSibling as HTMLElement;
    expect(rejectedRow.className).toMatch(/rejectedRow/);
    expect(rejectedRow.textContent).toContain("Code THEIRS");
    expect(rejectedRow.querySelector('[class*="rejectedCell"]')).not.toBeNull();
  });

  it("leaves a value kept from a rejected published draft only semibold on the private row", () => {
    // Given g1's private change to its code over a rejected published draft that renamed it too
    renderReadOnly({
      gadgets: [
        gadget("g1", {
          code: "MINE",
          name: "Theirs",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["code", "name"],
            live: { code: "OLD", name: "Gadget g1", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "rejected",
              fields: { code: "THEIRS", name: "Theirs", values: {}, links: {} },
              changed: ["code", "name"],
            },
          },
        }),
      ],
    });

    // Then the private row keeps the rejected draft's dot on the name, untinted, and the rejected
    // draft's row tints it
    expect([
      marksOf(cellOf("g1", "name")),
      marksOf(sharedCellOf("g1", "name")),
    ]).toEqual([
      ["changedValue", "draftRejected"],
      ["rejectedCell", "draftRejected"],
    ]);
  });

  it("keeps another record's draft's mark on the published draft's row, on a value neither changes", () => {
    // Given g1's private change over its published draft, both changing its code, and another
    // record's waiting draft changing the name g1 shows
    renderReadOnly({
      gadgets: [
        gadget("g1", {
          code: "MINE",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["code"],
            live: { code: "OLD", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: { code: "THEIRS", values: {}, links: {} },
              changed: ["code"],
            },
          },
          cellDrafts: new Map([
            ["name", { ...waiting, action: "changed", changed: ["name"] }],
          ]),
        }),
      ],
    });

    // Then both rows mark the name with that draft's dot, tinted on the published draft's row and
    // only semibold on the untinted private row
    expect([
      marksOf(cellOf("g1", "name")),
      marksOf(sharedCellOf("g1", "name")),
    ]).toEqual([
      ["changedValue", "draftMark"],
      ["draftCell", "draftMark"],
    ]);
  });

  it("keeps the mark of a linked record's draft on the published draft's row, as its own row has it", () => {
    // Given a code another record's waiting draft changes, as a lookup finds it, and g1's private
    // change over its published draft, both changing only its name
    renderReadOnly({
      table: codeChangedElsewhere("waiting"),
      gadgets: [overPublished({ name: "Gadget Theirs" })],
    });

    // Then the published draft's row marks the code with that draft's dot, tinted as it waits
    expect(marksOf(sharedCellOf("g1", "code"))).toEqual([
      "draftCell",
      "draftMark",
    ]);
  });

  it("marks a value the published draft changes with that draft's dot, over a linked record's draft", () => {
    // Given a code a rejected draft of another record changes, as a lookup finds it, and g1's
    // private change over its waiting published draft, both changing that code
    renderReadOnly({
      table: codeChangedElsewhere("rejected"),
      gadgets: [overPublished({ code: "THEIRS" })],
    });

    // Then the published draft's row tints the code as its own waiting draft
    expect(marksOf(sharedCellOf("g1", "code"))).toEqual([
      "draftCell",
      "draftMark",
    ]);
  });

  it("marks a value another record's draft changes with that draft's dot, over the published draft's", () => {
    // Given g1's private change over its waiting published draft, both changing its code, and
    // another record's rejected draft changing that code too
    renderReadOnly({
      gadgets: [
        overPublished(
          { code: "THEIRS" },
          {
            cellDrafts: new Map([
              [
                "code",
                {
                  ...waiting,
                  state: "rejected",
                  action: "changed",
                  changed: ["code"],
                },
              ],
            ]),
          },
        ),
      ],
    });

    // Then the published draft's row tints the code as the other record's rejected draft
    expect(marksOf(sharedCellOf("g1", "code"))).toEqual([
      "rejectedCell",
      "draftRejected",
    ]);
  });

  it("tints another record's draft on the published draft's row by its state, and leaves it only semibold on the private row", () => {
    // Given g1's private change over its published draft, both changing its code, with another
    // record's draft changing its name, rejected, and the user's own private draft
    const withNameDraft = (other: Partial<GridDraft>) => {
      const { unmount } = renderReadOnly({
        gadgets: [
          overPublished(
            { code: "THEIRS" },
            {
              cellDrafts: new Map([
                [
                  "name",
                  {
                    ...waiting,
                    action: "changed",
                    changed: ["name"],
                    ...other,
                  },
                ],
              ]),
            },
          ),
        ],
      });
      const marks = [
        marksOf(cellOf("g1", "name")),
        marksOf(sharedCellOf("g1", "name")),
      ];
      unmount();
      return marks;
    };

    // Then the published draft's row marks the rejected one as rejected, the untinted private row
    // only semibold with its red dot, and both leave the private one only semibold
    expect([
      withNameDraft({ state: "rejected" }),
      withNameDraft({ unpublished: true }),
    ]).toEqual([
      [
        ["changedValue", "draftRejected"],
        ["rejectedCell", "draftRejected"],
      ],
      [
        ["changedValue", "privateMark"],
        ["changedValue", "privateMark"],
      ],
    ]);
  });

  it("marks a choice another draft renames on the published draft's row, tinted as that draft", () => {
    // Given Teal, which a waiting draft renames Sea teal, and g1's private change over its
    // published draft, both changing its code, the published one holding Teal
    renderReadOnly({
      fields: [colour],
      lists: [
        {
          ...colours,
          choices: [
            {
              id: "c1",
              label: "Sea teal",
              description: "",
              retired: false,
              draft: {
                ...waiting,
                madeAt: null,
                action: "changed",
                changed: ["label"],
                changedBy: { label: "Fictional Editor" },
                live: { label: "Teal" },
              },
            },
          ],
        },
      ],
      gadgets: [overPublished({ code: "THEIRS", values: { f1: ["c1"] } })],
    });

    // Then the published draft's row shows the new name, tinted as the waiting renaming
    const shared = sharedCellOf("g1", "f1");
    expect([
      shared.textContent.includes("Sea teal"),
      marksOf(shared)[0],
    ]).toEqual([true, "draftCell"]);
  });

  it("shows a published draft adding a record under its maker's private discard, with no Live row", () => {
    // Given g1 only drafted to be added, published, and its maker's private discard of it
    renderReadOnly({
      gadgets: [
        gadget("g1", {
          code: "NEW",
          draft: {
            ...waiting,
            action: "changed",
            changed: [],
            live: { values: {}, links: {} },
            unpublished: true,
            takesBack: true,
            shared: {
              action: "created",
              state: "waiting",
              fields: {
                name: "Gadget g1",
                code: "NEW",
                values: {},
                links: {},
              },
              changed: ["name", "code"],
            },
          },
        }),
      ],
    });

    // Then its own row is followed by the published draft's, marking every value, and nothing more
    const own = cellOf("g1", "code").closest("tr") as HTMLElement;
    expect(own.className).not.toMatch(/draftRow/);
    expect(own.querySelectorAll('[class*="draftCell"]')).toHaveLength(0);
    const sharedRow = own.nextElementSibling as HTMLElement;
    expect(sharedRow.className).toMatch(/sharedRow/);
    expect(sharedRow.textContent).toContain("NEW");
    expect(sharedRow.querySelectorAll('[class*="draftCell"]').length).toBe(
      sharedRow.querySelectorAll("td").length - 1,
    );
    expect(sharedRow.nextElementSibling).toBeNull();
  });

  it("shades a published draft's cells as that draft has the record", () => {
    // Given a column shaded where the code is PUB, and a private change of it over a published PUB
    const shown = gadgetTable();
    renderReadOnly({
      table: {
        ...shown,
        columnsFor: (...given) =>
          shown
            .columnsFor(...given)
            .map((column) =>
              column.key === "code"
                ? { ...column, shaded: (one: Gadget) => one.code === "PUB" }
                : column,
            ),
      },
      gadgets: [
        gadget("g1", {
          ...overPublished({ code: "PUB" }),
          code: "MINE",
        }),
      ],
    });

    // Then only the published draft's cell is shaded
    expect(cellOf("g1", "code").hasAttribute("data-shaded")).toBe(false);
    expect(sharedCellOf("g1", "code").hasAttribute("data-shaded")).toBe(true);
  });

  it("shows a published draft adding a record under its maker's private change to it, marking only what that change makes", () => {
    // Given g1 only drafted to be added, published, and a private change renaming it
    renderReadOnly({
      gadgets: [
        gadget("g1", {
          name: "Gadget renamed",
          code: "NEW",
          draft: {
            ...waiting,
            action: "created",
            changed: ["name", "code"],
            live: { values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "created",
              state: "waiting",
              fields: {
                name: "Gadget g1",
                code: "NEW",
                values: {},
                links: {},
              },
              changed: ["name", "code"],
            },
          },
        }),
      ],
    });

    // Then the submitted version's row follows, and the private row has its private dot, on its
    // name, and no value dotted, as for any record being added
    expect([
      sharedCellOf("g1", "name").textContent,
      marksOf(cellOf("g1", "name")),
      marksOf(cellOf("g1", "code")),
    ]).toEqual([
      expect.stringContaining("Gadget g1"),
      ["changedValue", "privateMark"],
      ["changedValue", undefined],
    ]);
  });

  it("works out a published draft's live value under a private change with that draft's record", () => {
    const shown = gadgetTable();
    const live = (_: unknown, one?: Gadget) => `from ${one?.code ?? "nothing"}`;
    renderReadOnly({
      table: {
        ...shown,
        columnsFor: (...given) =>
          shown
            .columnsFor(...given)
            .map((column) =>
              column.key === "code" ? { ...column, live } : column,
            ),
      },
      gadgets: [
        gadget("g1", {
          code: "THEIRS",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["code"],
            live: { code: "OLD", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: { code: "THEIRS", values: {}, links: {} },
              changed: ["code"],
            },
          },
        }),
      ],
    });
    expect(cellOf("g1", "code").textContent).toContain("from THEIRS");
  });

  it("leaves unmarked on the published draft's row a value only the private change makes", () => {
    renderReadOnly({
      gadgets: [
        gadget("g1", {
          code: "MINE",
          name: "Mine",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["code", "name"],
            live: { code: "OLD", name: "Gadget g1", values: {}, links: {} },
            unpublished: true,
            // As the server names them: every field the private change makes.
            shared: {
              action: "changed",
              state: "waiting",
              fields: {
                code: "THEIRS",
                name: "Gadget g1",
                values: {},
                links: {},
              },
              changed: ["code", "name"],
            },
          },
        }),
      ],
    });

    expect(marksOf(sharedCellOf("g1", "code"))).toEqual([
      "draftCell",
      "draftMark",
    ]);
    expect(marksOf(sharedCellOf("g1", "name"))).toEqual([undefined, undefined]);
  });

  // g1's private change to its code over a published draft renaming it, which the private change
  // sets back to its live name.
  const renderSetBack = () =>
    renderReadOnly({
      gadgets: [
        gadget("g1", {
          code: "MINE",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["code"],
            live: { code: "OLD", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: {
                name: "Gadget Published",
                code: "OLD",
                values: {},
                links: {},
              },
              changed: ["code", "name"],
            },
          },
        }),
      ],
    });

  it("marks on the published draft's row a value the private change sets back to live", () => {
    // Given g1's private change to its code over a published draft renaming it, which the private
    // change sets back to its live name
    renderSetBack();

    // Then the published draft's row shows and marks its name, and the private row its live one
    expect([
      sharedCellOf("g1", "name").textContent,
      marksOf(sharedCellOf("g1", "name")),
      cellOf("g1", "name").textContent,
      marksOf(cellOf("g1", "name")),
    ]).toEqual([
      expect.stringContaining("Gadget Published"),
      ["draftCell", "draftMark"],
      expect.stringContaining("Gadget g1"),
      [undefined, undefined],
    ]);
  });

  it("names the live value a private change sets back as what the published draft changed, and on the Live row", () => {
    // Given g1's private change to its code over a published draft renaming it, which the private
    // change sets back to its live name, so the read sends no live name
    renderSetBack();
    const shared = sharedCellOf("g1", "name");
    const own = cellOf("g1", "name");
    const liveName = (shared.closest("tr")?.nextElementSibling as HTMLElement)
      .children[[...(own.closest("tr") as HTMLElement).children].indexOf(own)];

    // Then the published draft's name says it changed the live one, which the Live row shows
    expect([shared.textContent, liveName?.textContent]).toEqual([
      expect.stringContaining("Draft: changed from “Gadget g1”"),
      expect.stringContaining("Gadget g1"),
    ]);
  });

  it("names a value by its record as the published draft has it, not as the private change does", () => {
    // Given a column naming each gadget by its identifier, and g1 renamed privately over a published
    // draft that changes its code
    const shown = gadgetTable();
    renderReadOnly({
      table: {
        ...shown,
        columnsFor: (fields, lists, order, records, live) => [
          ...shown.columnsFor(fields, lists, order, records, live),
          wordsColumn<Gadget, GadgetChange>("named", "Named", records, {
            from: "id",
            named: (_id, record) => record.name,
          }),
        ],
      },
      gadgets: [
        gadget("g1", {
          name: "Gadget Renamed",
          code: "THEIRS",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["name"],
            live: { name: "Gadget g1", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: {
                name: "Gadget g1",
                code: "THEIRS",
                values: {},
                links: {},
              },
              changed: ["name", "code"],
            },
          },
        }),
      ],
    });

    // Then the private row names it as renamed, and the published draft's row as everyone sees it
    expect(cellOf("g1", "named").textContent).toContain("Gadget Renamed");
    expect(sharedCellOf("g1", "named").textContent).toContain("Gadget g1");
  });

  it("marks a published rename in a column naming the record by its identifier, as in its name", () => {
    // Given a column naming each gadget by its identifier, and g1's private change to its code over
    // a published draft renaming it
    const shown = gadgetTable();
    renderReadOnly({
      table: {
        ...shown,
        columnsFor: (fields, lists, order, records, live) => [
          ...shown.columnsFor(fields, lists, order, records, live),
          {
            ...wordsColumn<Gadget, GadgetChange>("named", "Named", records, {
              from: "id",
              named: (_id, record) => record.name,
            }),
            recordName: (record) => record.name,
            changesWith: ["name"],
          },
        ],
      },
      gadgets: [
        gadget("g1", {
          name: "Gadget Published",
          code: "MINE",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["name", "code"],
            live: { name: "Gadget g1", code: "OLD", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: {
                name: "Gadget Published",
                code: "OLD",
                values: {},
                links: {},
              },
              changed: ["name", "code"],
            },
          },
        }),
      ],
    });

    // Then both rows mark the rename where the record is named, as they mark its name
    expect(marksOf(sharedCellOf("g1", "named"))).toEqual([
      "draftCell",
      "draftMark",
    ]);
    expect(marksOf(cellOf("g1", "named"))).toEqual(
      marksOf(cellOf("g1", "name")),
    );
  });

  it("names another record in the published draft's row as everyone else sees it", () => {
    // Given g1's private change over a published draft, in a column naming g2, which the user
    // renamed privately
    const shown = gadgetTable();
    renderReadOnly({
      table: {
        ...shown,
        columnsFor: (fields, lists, order, records, live) => [
          ...shown.columnsFor(fields, lists, order, records, live),
          {
            ...wordsColumn<Gadget, GadgetChange>(
              "partner",
              "Partner",
              records,
              {
                from: "id",
                named: (_id, record) => record.name,
              },
            ),
            value: (record) => (record.id === "g1" ? ["g2"] : []),
          },
        ],
      },
      gadgets: [
        overPublished({ code: "THEIRS" }),
        gadget("g2", {
          name: "Gadget Two Renamed",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["name"],
            live: { name: "Gadget g2", values: {}, links: {} },
            unpublished: true,
          },
        }),
      ],
    });

    // Then g1's own row names g2 as renamed, and the published draft's row as everyone sees it
    expect(cellOf("g1", "partner").textContent).toContain("Gadget Two Renamed");
    expect(sharedCellOf("g1", "partner").textContent).toContain("Gadget g2");
  });

  it("leaves a row the user's private change makes untinted", () => {
    renderReadOnly({
      gadgets: [
        gadget("g1", {
          draft: {
            ...waiting,
            action: "changed",
            changed: ["code"],
            unpublished: true,
          },
        }),
        gadget("g2", {
          draft: { ...waiting, action: "changed", changed: ["code"] },
        }),
      ],
    });

    expect(cellOf("g1", "code").closest("tr")?.className).not.toMatch(
      /draftRow/,
    );
    expect(cellOf("g2", "code").closest("tr")?.className).toMatch(/draftRow/);
  });
});
