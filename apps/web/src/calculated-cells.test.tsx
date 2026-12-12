// SPDX-License-Identifier: Apache-2.0

// Tests for a calculated column's cells: each record's value kept while its inputs are the same,
// worked out again once today moves on, and a team size's or end date's worked out from the planning
// settings, with a tip saying how.

import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import type { Calculation, Field } from "@fathom/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calculatedColumn } from "./calculated-cells.tsx";
import type { CellChange } from "./cell-kinds.tsx";
import { changedIn, markedFor } from "./grid-drafts.ts";
import type { CellRecord, Column } from "./record-table.ts";
import { TableTips, tipAttribute } from "./table-tips.tsx";
import { teamSizeSettings, testTheme } from "./test-support.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

// A Calculated duration from a fixed day until today.
const sinceMarch = calculatedColumn(
  { key: "f1", label: "Since March" } as Column<CellRecord, CellChange>,
  { start: { day: "2027-03-01" }, end: { today: true } },
  [],
);

describe("a calculated column's cell", () => {
  it("is worked out again for the same record once today moves on", () => {
    const record = { id: "p1" } as CellRecord;
    expect(sinceMarch.value(record)).toBe("10 d");
    expect(sinceMarch.value(record)).toBe("10 d");
    vi.setSystemTime(new Date("2027-03-11T12:00:00Z"));
    expect(sinceMarch.value(record)).toBe("11 d");
  });
});

describe("a Calculated team size's cell", () => {
  it("is empty until the planning settings reach it", () => {
    const needed = calculatedColumn(
      { key: "f2", label: "Team needed" } as Column<CellRecord, CellChange>,
      {
        start: { day: "2027-03-01" },
        end: { today: true },
        effort: { column: "estimateHours" },
      },
      [],
    );
    expect(needed.value({ id: "p1" } as CellRecord)).toBe("");
  });
});

describe("a team size's or end date's cell, with the planning settings", () => {
  // Mon Apr 5 to Fri Apr 9, 2027: 5 working days at 6.4 h, with a 10% buffer.
  const record = { id: "p1", estimateHours: 64 } as unknown as CellRecord;
  const columnOf = (calculation: Calculation) =>
    calculatedColumn(
      { key: "f3", label: "Worked out" } as Column<CellRecord, CellChange>,
      calculation,
      [],
      { settings: teamSizeSettings, streams: [] },
    );
  const tipOf = (column: ReturnType<typeof columnOf>) => {
    render(
      <MantineProvider theme={testTheme}>
        <TableTips>{column.content?.(record)}</TableTips>
      </MantineProvider>,
    );
    return document
      .querySelector(`[${tipAttribute}]`)
      ?.getAttribute(tipAttribute);
  };

  it("gives the people the Effort needs between the Start and End", () => {
    const needed = columnOf({
      start: { day: "2027-04-05" },
      end: { day: "2027-04-09" },
      effort: { column: "estimateHours" },
    });
    // 64 h + 10% = 70.4 h ÷ (5 × 6.4 h) = 2.2.
    expect(needed.value(record)).toBe("2.2");
    expect(tipOf(needed)).toBe(
      "Apr 5 to Apr 9, 2027: 5 working days at 6.4 h a working day each. Includes a 10% buffer",
    );
  });

  it("leaves the buffer out of an end date's tip at 0%", () => {
    const finish = calculatedColumn(
      { key: "f4", label: "Finish" } as Column<CellRecord, CellChange>,
      {
        start: { day: "2027-04-05" },
        effort: { column: "estimateHours" },
        team: { people: 2 },
      },
      [],
      { settings: { ...teamSizeSettings, bufferPercent: 0 }, streams: [] },
    );
    expect(tipOf(finish)).toBe(
      "Apr 5, 2027 + Effort ÷ (2 × 6.4 h a working day)",
    );
  });

  it("is empty, with nothing shown, while its Effort is", () => {
    const empty = { id: "p2" } as CellRecord;
    for (const column of [
      columnOf({
        start: { day: "2027-04-05" },
        end: { day: "2027-04-09" },
        effort: { column: "estimateHours" },
      }),
      columnOf({
        start: { day: "2027-04-05" },
        effort: { column: "estimateHours" },
        team: { people: 2 },
      }),
    ]) {
      expect(column.value(empty)).toBe("");
      expect(column.content?.(empty)).toBeNull();
    }
  });

  it("works out a draft row's live value from the live Effort", () => {
    const needed = columnOf({
      start: { day: "2027-04-05" },
      end: { day: "2027-04-09" },
      effort: { column: "estimateHours" },
    });
    const draft = {
      changed: ["estimateHours"],
      live: { id: "p1", estimateHours: 32 },
    } as unknown as Parameters<typeof needed.live>[0];
    // 32 h + 10% = 35.2 h ÷ (5 × 6.4 h) = 1.1.
    expect(needed.live(draft, record)).toBe("1.1");
  });

  it("gives the day the Effort ends for a team, the Start counting as its first", () => {
    const finish = columnOf({
      start: { day: "2027-04-05" },
      effort: { column: "estimateHours" },
      team: { people: 2 },
    });
    // 70.4 h ÷ (2 × 6.4 h) = 5.5, so 6 working days: Apr 5 to 9, then Apr 12.
    expect(finish.value(record)).toBe("2027-04-12");
    expect(tipOf(finish)).toBe(
      "Apr 5, 2027 + Effort with a 10% buffer ÷ (2 × 6.4 h a working day)",
    );
  });
});

describe("a calculated column working out from others", () => {
  const kickOff = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f91";
  const finish = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f92";
  const build = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f93";
  const via = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f94";
  const shown = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f95";
  const fields = [
    { id: kickOff, type: "date" },
    { id: build, type: "effort" },
    { id: via, type: "record", linkedTable: "proposals" },
    { id: shown, type: "lookup", lookupVia: via, lookupShows: kickOff },
    {
      id: finish,
      type: "calculated_end_date",
      calculation: {
        start: { column: kickOff },
        effort: { column: build },
        team: { people: 2 },
      },
    },
  ] as unknown as Field[];
  const teamOf = (calculation: Calculation, lookups?: object) =>
    calculatedColumn(
      { key: "f5", label: "Team" } as Column<CellRecord, CellChange>,
      calculation,
      fields,
      {
        settings: teamSizeSettings,
        streams: [],
        ...(lookups === undefined ? {} : { lookups: () => lookups }),
      } as Parameters<typeof calculatedColumn>[3],
    );
  const draftOf = (changed: readonly string[], live: object) =>
    ({ changed, live }) as unknown as Parameters<
      ReturnType<typeof teamOf>["live"]
    >[0];

  it("is marked by a draft of any column it works out from, through others", () => {
    // Given a team size ending on an end date that starts on Kick-off
    const needed = teamOf({
      start: { day: "2027-04-05" },
      end: { column: finish },
      effort: { column: build },
    });

    // Then a draft changing Kick-off, or the Effort, changes it too
    expect(needed.changesWith).toEqual(
      expect.arrayContaining([finish, kickOff, build]),
    );
  });

  it("is marked by a draft changing a lookup's Record column", () => {
    const needed = teamOf({
      start: { day: "2027-04-05" },
      end: { column: shown },
      effort: { column: build },
    });
    expect(needed.changesWith).toEqual(expect.arrayContaining([shown, via]));
  });

  it("works out a draft row's live value from a changed Effort column", () => {
    // Given an end date from 2027-04-05 for 2 people, whose drafted Effort is 64 h, 32 h live
    const finishing = teamOf({
      start: { day: "2027-04-05" },
      effort: { column: build },
      team: { people: 2 },
    });
    const row = { id: "p1", efforts: { [build]: 64 } } as unknown as CellRecord;

    // Then live, 35.2 h ÷ 12.8 h is 2.75, so 3 working days: Apr 5 to 7
    expect(
      finishing.live(
        draftOf([build], { id: "p1", efforts: { [build]: 32 } }),
        row,
      ),
    ).toBe("2027-04-07");
  });

  it("is marked by a draft only where it changes the value shown", () => {
    // Given an end date from 2027-04-05 for 2 people, worked out from a drafted Effort
    const finishing = teamOf({
      start: { day: "2027-04-05" },
      effort: { column: build },
      team: { people: 2 },
    });
    const drafted = (efforts: object, live: object) =>
      ({
        id: "p1",
        efforts,
        draft: {
          ...draftOf([build], { id: "p1", efforts: live }),
          action: "changed",
        },
      }) as unknown as CellRecord;
    // 64 h and 60 h, with the buffer, each take 6 working days for 2 people; 32 h takes 3
    const same = drafted({ [build]: 64 }, { [build]: 60 });
    const moved = drafted({ [build]: 64 }, { [build]: 32 });
    const changed = (record: CellRecord) =>
      changedIn(
        record.draft as NonNullable<CellRecord["draft"]>,
        markedFor(finishing, record),
      );

    // Then a draft leaving the day as it is live doesn't mark it, and one moving it does
    expect(finishing.value(same)).toBe("2027-04-12");
    expect(changed(same)).toBe(false);
    expect(changed(moved)).toBe(true);
  });

  it("works out a draft row's live value from changed links", () => {
    // Given a team size ending on the day its linked proposal shows, linked to p2 in the draft
    // and p1 live
    const days = new Map([
      ["p1", "2027-04-09"],
      ["p2", "2027-04-16"],
    ]);
    const needed = teamOf(
      {
        start: { day: "2027-04-05" },
        end: { column: shown },
        effort: { column: build },
      },
      Object.assign(() => "", { cellValue: (id: string) => days.get(id) }),
    );
    const row = {
      id: "r1",
      efforts: { [build]: 64 },
      linked: { [via]: ["p2"] },
    } as unknown as CellRecord;

    // Then the drafted value spans 10 working days, and the live one 5
    expect(needed.value(row)).toBe("1.1");
    expect(
      needed.live(draftOf([via], { id: "r1", linked: { [via]: ["p1"] } }), row),
    ).toBe("2.2");
  });
});
