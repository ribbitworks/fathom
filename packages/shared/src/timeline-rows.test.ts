// SPDX-License-Identifier: Apache-2.0

// Unit tests for the rows on a table's timeline: how the view keeps them, which show, their colours,
// and adding and removing them.

import { describe, expect, it } from "vitest";
import { paletteColours } from "./palette.ts";
import {
  entriesOf,
  rowsShown,
  timelineEntryPattern,
  timelineLimit,
  timelineOf,
  withAll,
  withoutRow,
  withRow,
} from "./timeline-rows.ts";

describe("how the view keeps a timeline's rows", () => {
  it("reads and writes each row with its colour by its place in the palette", () => {
    const entries = entriesOf(["P-1.0", "P-2.9"]);
    expect(entries).toEqual([
      { ref: "P-1", colour: "indigo" },
      { ref: "P-2", colour: "teal" },
    ]);
    expect(timelineOf(entries)).toEqual(["P-1.0", "P-2.9"]);
  });

  it("fits every colour the palette has", () => {
    const last = `P-1.${String(paletteColours.length - 1)}`;
    expect(timelineEntryPattern.test(last)).toBe(true);
  });
});

describe("the rows a timeline shows", () => {
  const records = [
    { id: "id-1", key: "P-1" },
    { id: "id-2", key: "P-2" },
    { id: "id-3" },
  ];
  const refsOf = (record: { id: string; key?: string }) =>
    record.key === undefined ? [record.id] : [record.key, record.id];

  it("are its rows in the order added, by key or identifier, leaving out those the view doesn't show", () => {
    expect(
      rowsShown(entriesOf(["id-3.1", "P-1.0", "P-9.2"]), records, refsOf).map(
        ({ record, colour }) => [record.id, colour],
      ),
    ).toEqual([
      ["id-3", "violet"],
      ["id-1", "indigo"],
    ]);
  });
});

describe("adding and removing rows", () => {
  it("gives each row added the palette's next colour after the last row's, round the palette", () => {
    expect(withRow([], "P-1")).toEqual(["P-1.0"]);
    expect(withRow(["P-1.0", "P-2.4"], "P-3")).toEqual([
      "P-1.0",
      "P-2.4",
      "P-3.5",
    ]);
    const last = String(paletteColours.length - 1);
    expect(withRow([`P-1.${last}`], "P-2")).toEqual([`P-1.${last}`, "P-2.0"]);
  });

  it("keeps each row's colour as others go", () => {
    expect(withoutRow(["P-1.0", "P-2.1", "P-3.2"], "P-2")).toEqual([
      "P-1.0",
      "P-3.2",
    ]);
    expect(withRow(["P-1.0", "P-3.2"], "P-4")).toEqual([
      "P-1.0",
      "P-3.2",
      "P-4.3",
    ]);
  });

  it("adds a row only once, and none past the limit", () => {
    expect(withRow(["P-1.0"], "P-1")).toEqual(["P-1.0"]);
    const full = Array.from(
      { length: timelineLimit },
      (_, at) => `P-${String(at + 1)}.0`,
    );
    expect(withRow(full, "P-999")).toEqual(full);
  });

  it("adds all, those not yet on it, once each, in the view's order, up to the limit, saying whether it stopped short", () => {
    expect(withAll(["P-2.0"], ["P-1", "P-2", "P-1", "P-3"])).toEqual({
      timeline: ["P-2.0", "P-1.1", "P-3.2"],
      added: 2,
      cut: false,
    });
    const nearlyFull = Array.from(
      { length: timelineLimit - 1 },
      (_, at) => `P-${String(at + 1)}.0`,
    );
    const { added, cut, timeline } = withAll(nearlyFull, ["Q-1", "Q-2"]);
    expect([added, cut, timeline.length]).toEqual([1, true, timelineLimit]);
  });
});
