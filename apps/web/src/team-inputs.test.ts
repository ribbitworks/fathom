// SPDX-License-Identifier: Apache-2.0

// Tests for the spans and amounts a team size or end date works from: a feature's own cycles, a
// lookup's linked records, and a Calculated end date's day.

import type { Field } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { CellSource } from "./cell-kinds.tsx";
import { teamInputsOf } from "./team-inputs.ts";
import { fictionalStream, streamId } from "./test-releases.ts";
import { teamSizeSettings } from "./test-support.tsx";

const now = "2026-06-15";

const sources = { settings: teamSizeSettings, streams: [fictionalStream()] };
const via = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f80";
const kickOff = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f81";
const finish = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f82";
const award = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f83";
const launch = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f84";
const build = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f85";
const crew = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f86";
const needed = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f87";
const notes = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f88";

const fieldsOf = (fields: readonly object[]) => fields as unknown as Field[];
const sourceOf = (source: object) => source as unknown as CellSource;

describe("a row's spans for a team size", () => {
  it("takes a feature's Start cycle as its target's while it has none", () => {
    const source = sourceOf({
      id: "f1",
      targetStreamId: streamId,
      targetCycle: "2027-04-01",
    });
    const inputs = teamInputsOf(source, [], sources, now);
    expect(inputs.ends("startCycle")).toEqual({
      start: { month: "2027-04" },
      end: { month: "2027-06" },
    });
    expect(inputs.ends("startCycle")).toEqual(inputs.ends("targetCycle"));
  });

  it("takes a feature's Target cycle as its start's while it has none", () => {
    // Given a feature with a Start cycle alone
    const source = sourceOf({
      id: "f1",
      startStreamId: streamId,
      startCycle: "2027-01-01",
    });

    // Then its Target cycle spans the start's months
    expect(teamInputsOf(source, [], sources, now).ends("targetCycle")).toEqual({
      start: { month: "2027-01" },
      end: { month: "2027-03" },
    });
  });

  it("takes the widest span of a lookup's linked records", () => {
    const fields = fieldsOf([
      { id: via, type: "record", linkedTable: "proposals" },
      { id: kickOff, type: "lookup", lookupVia: via, lookupShows: kickOff },
    ]);
    const held = new Map([
      ["p1", "2027-05-10"],
      ["p2", "2027-02-01"],
      ["p3", null],
    ]);
    const words = Object.assign(() => "", {
      cellValue: (id: string) => held.get(id),
    });
    const source = sourceOf({
      id: "f1",
      linked: { [via]: ["p1", "p2", "p3"] },
    });
    const inputs = teamInputsOf(
      source,
      fields,
      {
        ...sources,
        lookups: () => words,
      },
      now,
    );
    expect(inputs.ends(kickOff)).toEqual({
      start: { day: "2027-02-01" },
      end: { day: "2027-05-10" },
    });
  });

  it("takes a Calculated end date's day, worked out from the same row", () => {
    const fields = fieldsOf([
      {
        id: finish,
        type: "calculated_end_date",
        calculation: {
          start: { day: "2027-04-05" },
          effort: { column: "estimateHours" },
          team: { people: 2 },
        },
      },
    ]);
    const source = sourceOf({ id: "f1", estimateHours: 64 });
    expect(teamInputsOf(source, fields, sources, now).ends(finish)).toEqual({
      start: { day: "2027-04-12" },
      end: { day: "2027-04-12" },
    });
  });
});

describe("a row's other spans for a team size", () => {
  const fields = fieldsOf([
    { id: award, type: "date" },
    {
      id: launch,
      type: "calculated_date",
      calculation: { start: { column: award }, add: { column: "after" } },
    },
    { id: finish, type: "calculated_end_date", calculation: null },
    { id: notes, type: "text" },
    { id: via, type: "record", linkedTable: "proposals" },
    { id: kickOff, type: "lookup", lookupVia: via, lookupShows: kickOff },
    { id: needed, type: "calculated_date", calculation: null },
  ]);

  it("takes a Date column's day, a month of its own, and a Calculated date's day", () => {
    const source = sourceOf({
      id: "f1",
      neededBy: "2027-05",
      days: { [award]: "2027-04-05" },
      durations: { after: { amount: 1, unit: "wk" } },
    });
    const inputs = teamInputsOf(source, fields, sources, now);
    expect(inputs.ends(award)).toEqual({
      start: { day: "2027-04-05" },
      end: { day: "2027-04-05" },
    });
    expect(inputs.ends("neededBy")).toEqual({
      start: { month: "2027-05" },
      end: { month: "2027-05" },
    });
    expect(inputs.ends(launch)).toEqual({
      start: { day: "2027-04-11" },
      end: { day: "2027-04-11" },
    });
  });

  it("has none for an empty column, a column holding no day, or a calculation it isn't sent", () => {
    const inputs = teamInputsOf(sourceOf({ id: "f1" }), fields, sources, now);
    expect(inputs.ends(award)).toBeUndefined();
    expect(inputs.ends(launch)).toBeUndefined();
    expect(inputs.ends(finish)).toBeUndefined();
    expect(inputs.ends(notes)).toBeUndefined();
    expect(inputs.ends("startCycle")).toBeUndefined();
    expect(inputs.ends(needed)).toBeUndefined();
    expect(
      teamInputsOf(
        sourceOf({ id: "f1" }),
        fields,
        {
          ...sources,
          lookups: () =>
            Object.assign(() => "", { cellValue: () => "2027-04-05" }),
        },
        now,
      ).ends(kickOff),
    ).toBeUndefined();
  });

  it("has none for a cycle no schedule holds", () => {
    const source = sourceOf({
      id: "f1",
      targetStreamId: streamId,
      targetCycle: "2031-01-01",
    });
    expect(
      teamInputsOf(source, [], sources, now).ends("targetCycle"),
    ).toBeUndefined();
  });

  it("has none for a lookup without its Record column or the values it shows", () => {
    const lookup = { id: kickOff, type: "lookup", lookupVia: via };
    const source = sourceOf({ id: "f1", linked: { [via]: ["p1"] } });
    const withVia = fieldsOf([
      { id: via, type: "record", linkedTable: "proposals" },
      { ...lookup, lookupShows: kickOff },
    ]);
    expect(
      teamInputsOf(source, fieldsOf([lookup]), sources, now).ends(kickOff),
    ).toBeUndefined();
    expect(
      teamInputsOf(
        source,
        fieldsOf([{ ...lookup, lookupVia: null, lookupShows: kickOff }]),
        sources,
        now,
      ).ends(kickOff),
    ).toBeUndefined();
    expect(
      teamInputsOf(source, withVia, sources, now).ends(kickOff),
    ).toBeUndefined();
    expect(
      teamInputsOf(
        source,
        withVia,
        {
          ...sources,
          lookups: () => Object.assign(() => "", {}),
        },
        now,
      ).ends(kickOff),
    ).toBeUndefined();
  });

  it("takes a cycle a lookup shows as the cycle's months", () => {
    const fields = fieldsOf([
      { id: via, type: "record", linkedTable: "features" },
      {
        id: kickOff,
        type: "lookup",
        lookupVia: via,
        lookupShows: "targetCycle",
      },
    ]);
    const words = Object.assign(() => "", {
      cellValue: () => `${streamId} 2027-07-01`,
    });
    const source = sourceOf({ id: "f1", linked: { [via]: ["f2"] } });
    expect(
      teamInputsOf(
        source,
        fields,
        { ...sources, lookups: () => words },
        now,
      ).ends(kickOff),
    ).toEqual({ start: { month: "2027-07" }, end: { month: "2027-09" } });
  });
});

describe("a row's amounts for a team size or end date", () => {
  const fields = fieldsOf([
    { id: build, type: "effort" },
    { id: crew, type: "number" },
    {
      id: needed,
      type: "calculated_team_size",
      calculation: {
        start: { day: "2027-04-05" },
        end: { day: "2027-04-09" },
        effort: { column: build },
      },
    },
    { id: finish, type: "calculated_team_size", calculation: null },
    { id: notes, type: "text" },
  ]);

  it("takes an Effort's hours, a Number, and a Calculated team size's people", () => {
    const source = sourceOf({
      id: "f1",
      estimateHours: 40,
      efforts: { [build]: 64 },
      numbers: { [crew]: 3 },
    });
    const inputs = teamInputsOf(source, fields, sources, now);
    expect(inputs.amount("estimateHours")).toBe(40);
    expect(inputs.amount(build)).toBe(64);
    expect(inputs.amount(crew)).toBe(3);
    // 64 h + 10% = 70.4 h ÷ (5 × 6.4 h) = 2.2.
    expect(inputs.amount(needed)).toBeCloseTo(2.2);
  });

  it("has none while empty, or for a column holding no amount", () => {
    const inputs = teamInputsOf(sourceOf({ id: "f1" }), fields, sources, now);
    expect(inputs.amount("estimateHours")).toBeUndefined();
    expect(inputs.amount(build)).toBeUndefined();
    expect(inputs.amount(finish)).toBeUndefined();
    expect(inputs.amount(notes)).toBeUndefined();
    expect(inputs.amount("unknown")).toBeUndefined();
  });

  it("takes what stands in for an Effort nobody typed, and a typed one over it", () => {
    const standingIn = { ...sources, standInEffort: () => 1780 };
    expect(
      teamInputsOf(sourceOf({ id: "p1" }), fields, standingIn, now).amount(
        "estimateHours",
      ),
    ).toBe(1780);
    expect(
      teamInputsOf(
        sourceOf({ id: "p1", estimateHours: 0 }),
        fields,
        standingIn,
        now,
      ).amount("estimateHours"),
    ).toBe(0);
  });
});

describe("a loop of calculated columns", () => {
  it("gives each column in it no value, rather than working them out forever", () => {
    // Given a team size ending on an end date whose team is that team size
    const fields = fieldsOf([
      {
        id: needed,
        type: "calculated_team_size",
        calculation: {
          start: { day: "2027-04-05" },
          end: { column: finish },
          effort: { column: "estimateHours" },
        },
      },
      {
        id: finish,
        type: "calculated_end_date",
        calculation: {
          start: { day: "2027-04-05" },
          effort: { column: "estimateHours" },
          team: { column: needed },
        },
      },
    ]);
    const inputs = teamInputsOf(
      sourceOf({ id: "f1", estimateHours: 64 }),
      fields,
      sources,
      now,
    );

    // Then neither has a value
    expect(inputs.amount(needed)).toBeUndefined();
    expect(inputs.ends(finish)).toBeUndefined();
  });
});
