// SPDX-License-Identifier: Apache-2.0

// Tests for the shared table's rows under the user's private change over a published draft, with a
// made-up kind of record, gadgets.

import { describe, expect, it } from "vitest";
import type { RecordTable } from "./record-table.ts";
import { recordCell, waiting } from "./test-support.tsx";
import {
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
  }: {
    gadgets: Gadget[];
    table?: RecordTable<Gadget, GadgetChange, GadgetChange>;
  }) =>
    renderGadgets({ gadgets, table, canEdit: false, fields: [], lists: [] });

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

    // Then the published draft's row marks the name as its own row does
    const own = cellOf("g1", "name").closest("tr") as HTMLElement;
    const sharedRow = own.nextElementSibling as HTMLElement;
    expect(sharedRow.className).toMatch(/sharedRow/);
    expect(cellOf("g1", "name").className).toContain("draftCell");
    expect(
      sharedRow.querySelector("td")?.className.includes("draftCell"),
    ).toBe(true);
  });

  it("keeps the mark of a linked record's draft on the published draft's row, as its own row has it", () => {
    // Given a code another record's waiting draft changes, as a lookup finds it, and g1's private
    // change over its published draft, both changing only its name
    const shown = gadgetTable();
    renderReadOnly({
      table: {
        ...shown,
        columnsFor: (...given) =>
          shown.columnsFor(...given).map((column) =>
            column.key === "code"
              ? {
                  ...column,
                  changedElsewhere: () => ({
                    draft: { ...waiting, action: "changed" as const },
                    by: "Fictional Editor",
                    live: undefined,
                    was: "OLD",
                  }),
                }
              : column,
          ),
      },
      gadgets: [
        gadget("g1", {
          name: "Gadget Mine",
          draft: {
            ...waiting,
            action: "changed",
            changed: ["name"],
            live: { name: "Gadget g1", values: {}, links: {} },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: { name: "Gadget Theirs", values: {}, links: {} },
              changed: ["name"],
            },
          },
        }),
      ],
    });

    // Then the published draft's row marks the code with that draft's dot, tinted as it waits
    const sharedRow = cellOf("g1", "code").closest("tr")
      ?.nextElementSibling as HTMLElement;
    expect(sharedRow.className).toMatch(/sharedRow/);
    const code = sharedRow.querySelectorAll("td")[1] as HTMLElement;
    expect([
      code.className.includes("draftCell"),
      code.querySelector('[class*="draftMark"]') !== null,
    ]).toEqual([true, true]);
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
    const sharedRow = own.nextElementSibling as HTMLElement;
    expect(sharedRow.className).toMatch(/sharedRow/);
    expect(sharedRow.textContent).toContain("NEW");
    expect(sharedRow.querySelectorAll('[class*="draftCell"]').length).toBe(
      sharedRow.querySelectorAll("td").length - 1,
    );
    expect(sharedRow.nextElementSibling).toBeNull();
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
