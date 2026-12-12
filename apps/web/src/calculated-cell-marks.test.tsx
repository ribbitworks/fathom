// SPDX-License-Identifier: Apache-2.0

// Tests for how drafts mark a calculated column's cells in the shared table: only where they
// change what a cell shows, in the row, its Live row and under Live only, with a made-up kind of
// record, gadgets.

import { describe, expect, it } from "vitest";
import type { Field } from "@fathom/shared";
import { addedColumn } from "./added-columns.ts";
import { emptyView } from "./table-view.ts";
import {
  type Gadget,
  type GadgetChange,
  gadget,
  nameThen,
  renderGadgets,
} from "./test-gadgets.tsx";
import { waiting } from "./test-support.tsx";

const field = (id: string, name: string, more: object = {}) =>
  ({
    id,
    keyNumber: 1,
    name,
    type: "date",
    listId: null,
    visibility: "general",
    multiple: false,
    required: false,
    ...more,
  }) as unknown as Field;
const opens = field("f1", "Opens");
const closes = field("f2", "Closes");
const openFor = field("f3", "Open for", {
  type: "calculated_duration",
  calculation: { start: { column: opens.id }, end: { column: closes.id } },
});
const fields = [opens, closes, openFor];
const table = nameThen(
  ...fields.map((each) => addedColumn<Gadget, GadgetChange>(each, [], fields)),
);

// A gadget open Apr 12 to 16, 2027, whose draft moved the days given from those live.
const moved = (id: string, live: Record<string, string>): Gadget =>
  gadget(id, {
    days: { [opens.id]: "2027-04-12", [closes.id]: "2027-04-16" },
    draft: {
      ...waiting,
      action: "changed",
      changed: Object.keys(live),
      live: { values: {}, links: {}, days: live },
    },
  });
// Both days a week later, still open 5 days; and only Opens a week later, open 5 days, not 12.
const both = moved("g1", {
  [opens.id]: "2027-04-05",
  [closes.id]: "2027-04-09",
});
const one = moved("g2", { [opens.id]: "2027-04-05" });

// Each Open for cell's words, the record's row first and then its Live row, by the gadget's name.
function openForCells(show: "both" | "live") {
  renderGadgets({
    gadgets: [both, one],
    table,
    fields,
    view: { ...emptyView, show },
  });
  return [...document.querySelectorAll("tr")].flatMap((row) => {
    const cells = [...row.querySelectorAll("td")];
    const name = cells.at(0)?.textContent ?? "";
    return name === "" ? [] : [[name, cells.at(3)?.textContent]];
  });
}

describe("a calculated cell in the shared table", () => {
  it("is marked, in its row and Live row, only by a draft changing what it shows", () => {
    // When the gadgets are shown beside live
    const cells = openForCells("both");

    // Then moving both days marks neither the row's cell nor its Live row's, and moving one marks both
    expect(cells).toEqual([
      ["Gadget g1", "5 d"],
      ["Gadget g1", "5 d"],
      ["Gadget g2", "5 d, Draft: changed from “12 d”, draft, live 12 d"],
      ["Gadget g2", "12 d, live"],
    ]);
  });

  it("is marked under Live only just by a draft changing what it shows", () => {
    // When the gadgets are shown live only
    const cells = openForCells("live");

    // Then the cell whose draft leaves it as it is live has no mark
    expect(cells).toEqual([
      ["Gadget g1", "5 d"],
      ["Gadget g2", "12 d, Live. A change is waiting for approval."],
    ]);
  });
});
