// SPDX-License-Identifier: Apache-2.0

// Tests for the side of a record an allocation row draws, and a line's percentage on it.

import { describe, expect, it } from "vitest";
import {
  type AllocationLine,
  type AllocationRow,
  employmentAhead,
  outsideWords,
  percentageOn,
  sideOf,
  warned,
} from "./allocation-rows.ts";
import {
  allocation,
  casey,
  draft,
  linesIn,
  rowsOf,
} from "./test-allocation-months.ts";

describe("percentageOn", () => {
  const line = (fields: Partial<AllocationLine>) => ({
    percentage: 75,
    live: 50,
    ...fields,
  });

  it("gives a line as drafted on the drafted side, and as approved on the live side", () => {
    expect([
      percentageOn(line({ drafted: "changed" }), "drafted"),
      percentageOn(line({ drafted: "changed" }), "live"),
    ]).toEqual([75, 50]);
  });

  it("counts work a draft takes off as none drafted, and work a draft adds as none live", () => {
    expect([
      percentageOn(line({ live: 75, drafted: "removed" }), "drafted"),
      percentageOn(line({ live: null, drafted: "added" }), "live"),
    ]).toEqual([0, 0]);
  });
});

describe("the side a row draws", () => {
  it("draws a drafted row as drafted, and its Live row as live", () => {
    const row = casey(rowsOf([allocation({ draft: draft() })]));

    expect([sideOf(row), row.live && sideOf(row.live)]).toEqual([
      "drafted",
      "live",
    ]);
  });
});

describe("a month outside employment", () => {
  const months = ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05"];
  const row = (outside: string[], expected?: string) => ({
    outside: new Set(outside),
    ...(expected === undefined ? {} : { expected }),
  });

  it("is Not started before the first month employed, and Left after the last", () => {
    const employed = row(["2027-01", "2027-05"]);
    expect(outsideWords(employed, months, "2027-01")).toEqual({
      words: "Not started",
      month: "2027-02",
    });
    expect(outsideWords(employed, months, "2027-05")).toEqual({
      words: "Left",
      month: "2027-04",
    });
    expect(outsideWords(employed, months, "2027-03")).toBeUndefined();
  });

  it("is Not started before a planned hire's expected month, with none employed in view", () => {
    expect(outsideWords(row(months, "2027-09"), months, "2027-02")).toEqual({
      words: "Not started",
      month: "2027-09",
    });
    expect(outsideWords(row(months), months, "2027-02")).toBeUndefined();
  });
});

describe("a start or end still to come", () => {
  const months = ["2027-01", "2027-02", "2027-03", "2027-04"];

  it("names the month someone starts, and their last month, from the current month", () => {
    const row = { outside: new Set(["2027-01", "2027-04"]) };
    expect(employmentAhead(row, months, "2027-01")).toEqual({
      starts: "2027-02",
      lastMonth: "2027-03",
    });
    expect(employmentAhead(row, months, "2027-04")).toEqual({});
  });

  it("names a planned hire's expected month with none employed in view", () => {
    expect(
      employmentAhead(
        { outside: new Set(months), expected: "2027-06" },
        months,
        "2027-01",
      ),
    ).toEqual({ starts: "2027-06" });
  });
});

describe("a row warned of", () => {
  const rowWith = (allocatedIn: string, outside: string[]) =>
    ({
      allocated: new Map([
        [allocatedIn, [{ workId: "w" }]],
        ["2027-03", []],
      ]),
      outside: new Set(outside),
    }) as unknown as AllocationRow;

  it("holds work in a month outside employment, not merely a month outside it", () => {
    expect(warned(rowWith("2027-02", ["2027-02"]))).toBe(true);
    expect(warned(rowWith("2027-01", ["2027-02", "2027-03"]))).toBe(false);
  });
});

describe("a private change over a waiting draft", () => {
  // Casey on Checkout at 50% from February, whose waiting draft makes it 70% from March, and the
  // user's private change over it making it 60% from April.
  const overWaiting = () =>
    casey(
      rowsOf([
        allocation({
          months: { "2027-02": 50 },
          draft: draft({
            months: { "2027-02": 50, "2027-03": 70, "2027-04": 60 },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: { months: { "2027-02": 50, "2027-03": 70 } },
              changed: ["months"],
              changedBy: { months: "Engineering Director" },
            },
          }),
        }),
      ]),
    );
  const marked = (row: AllocationRow, month: string) =>
    (row.allocated.get(month) ?? []).map(({ percentage, draft: by }) => [
      percentage,
      by?.unpublished === true ? "private" : by?.state,
    ]);

  it("keeps the waiting draft's mark on a month the private change leaves as that draft has it", () => {
    const row = overWaiting();

    expect([marked(row, "2027-03"), marked(row, "2027-04")]).toEqual([
      [[70, "waiting"]],
      [[60, "private"]],
    ]);
  });

  it("gives the row the waiting draft beside it, made as that draft makes every month, naming who changed it", () => {
    const row = overWaiting();

    expect([
      row.draft?.shared?.state,
      row.shared?.draft?.unpublished,
      row.shared && marked(row.shared, "2027-03"),
      row.shared && marked(row.shared, "2027-04"),
      Object.values(row.shared?.draft?.changedBy ?? {}),
    ]).toEqual([
      "waiting",
      undefined,
      [[70, "waiting"]],
      [[70, "waiting"]],
      ["Engineering Director"],
    ]);
  });

  it("credits the waiting draft to the private change's maker where it names no one", () => {
    const row = casey(
      rowsOf([
        allocation({
          draft: draft({
            months: { "2027-03": 60 },
            unpublished: true,
            madeBy: "Engineering Manager",
            shared: {
              action: "changed",
              state: "waiting",
              fields: { months: { "2027-03": 70 } },
              changed: ["months"],
            },
          }),
        }),
      ]),
    );

    expect(Object.values(row.shared?.draft?.changedBy ?? {})).toEqual([
      "Engineering Manager",
    ]);
  });

  it("gives the waiting draft's row alone where the private change leaves every month as that draft has it", () => {
    const row = casey(
      rowsOf([
        allocation({
          months: { "2027-02": 50 },
          draft: draft({
            months: { "2027-02": 50, "2027-03": 70 },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: { months: { "2027-02": 50, "2027-03": 70 } },
              changed: ["months"],
            },
          }),
        }),
        allocation({
          id: "a-2",
          featureId: "f-billing",
          months: { "2027-03": 30 },
        }),
      ]),
    );

    expect([
      row.draft?.unpublished,
      row.draft?.state,
      row.shared,
      marked(row, "2027-03"),
    ]).toEqual([
      undefined,
      "waiting",
      undefined,
      [
        [30, undefined],
        [70, "waiting"],
      ],
    ]);
  });

  it("has no waiting version where no private change stands over a published draft", () => {
    expect(
      casey(rowsOf([allocation({ draft: draft() })])).shared,
    ).toBeUndefined();
  });
});

describe("a private change beside a waiting draft of another allocation", () => {
  it("has no waiting version, since the private change stands over no published draft", () => {
    // Given Casey's waiting draft on Checkout, and the user's private change adding Billing
    const row = casey(
      rowsOf([
        allocation({ draft: draft() }),
        allocation({
          id: "a-2",
          featureId: "f-billing",
          months: {},
          draft: draft({
            action: "created",
            months: { "2027-03": 25 },
            unpublished: true,
          }),
        }),
      ]),
    );

    // Then the row shows both drafts, with no waiting row beside it
    expect(row.shared).toBeUndefined();
    expect(linesIn(row, "2027-03")).toHaveLength(2);
  });

  it("has no waiting version when every draft is the user's own", () => {
    const row = casey(
      rowsOf([allocation({ draft: draft({ unpublished: true }) })]),
    );

    expect(row.shared).toBeUndefined();
  });
});
