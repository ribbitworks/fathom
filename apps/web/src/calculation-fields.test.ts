// SPDX-License-Identifier: Apache-2.0

// Tests for a calculated column's fields in its dialog: a calculation shown in them, the one they
// give, and a fixed duration refused.

import { describe, expect, it } from "vitest";
import { defaultClasses, type Field, type Permission } from "@fathom/shared";

import {
  calculationFrom,
  classWithPicks,
  columnValues,
  columnsPicked,
  forOtherType,
  lengthProblem,
  noPicks,
  peopleOwnDays,
  peopleTyped,
  picksOf,
  withoutChosen,
} from "./calculation-fields.tsx";

// A reader who sees Personal and Confidential data.
const seesAll: Permission[] = ["personal:view", "confidential:view"];

const award = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60";
const after = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f62";
const fields = [award, after].map((id) => ({ id }) as Field);

describe("a calculation in the fields", () => {
  it.each([
    [
      "a column plus a column",
      "calculated_date",
      { start: { column: award }, add: { column: after } },
    ],
    [
      "today plus a fixed length",
      "calculated_date",
      { start: { today: true }, add: { length: { amount: -2, unit: "wk" } } },
    ],
    [
      "a fixed day to today",
      "calculated_duration",
      { start: { day: "2027-01-01" }, end: { today: true } },
    ],
    [
      "a column to a fixed day",
      "calculated_duration",
      { start: { column: award }, end: { day: "2027-12-31" } },
    ],
    [
      "a team size from a column to a fixed day for the Effort",
      "calculated_team_size",
      {
        start: { column: award },
        end: { day: "2027-12-31" },
        effort: { column: "estimateHours" },
      },
    ],
    [
      "an end date from today for a column's team",
      "calculated_end_date",
      {
        start: { today: true },
        effort: { column: "estimateHours" },
        team: { column: after },
      },
    ],
    [
      "an end date from a column for a fixed team",
      "calculated_end_date",
      {
        start: { column: award },
        effort: { column: after },
        team: { people: 2.5 },
      },
    ],
  ] as const)(
    "is shown and given back whole: %s",
    (_name, type, calculation) => {
      const picks = picksOf(calculation, fields, [{ value: "estimateHours" }]);
      expect(calculationFrom(type, picks)).toEqual(calculation);
    },
  );

  it("takes a bare fixed length in the unit chosen, and one typed with a unit in that unit", () => {
    const picks = { ...noPicks, start: "today", second: "length" };
    expect(
      calculationFrom("calculated_date", {
        ...picks,
        length: { text: "3", unit: "mo" },
      }),
    ).toEqual({
      start: { today: true },
      add: { length: { amount: 3, unit: "mo" } },
    });
    expect(
      calculationFrom("calculated_date", {
        ...picks,
        length: { text: "10 wd", unit: "mo" },
      }),
    ).toEqual({
      start: { today: true },
      add: { length: { amount: 10, unit: "wd" } },
    });
  });

  it("is empty for a column without one", () => {
    expect(picksOf(undefined, fields, [])).toEqual(noPicks);
  });

  it("shows a team size's columns, leaving an Effort not offered to be chosen again", () => {
    const calculation = {
      start: { column: award },
      end: { column: after },
      effort: { column: "estimateHours" },
    };
    expect(picksOf(calculation, fields, [])).toEqual({
      ...noPicks,
      start: award,
      second: after,
    });
    expect(
      picksOf(calculation, fields, [{ value: "estimateHours" }]).effort,
    ).toBe("estimateHours");
  });

  it("shows an end date's fixed team as a number of people", () => {
    const picks = picksOf(
      {
        start: { day: "2027-02-01" },
        effort: { column: "estimateHours" },
        team: { people: 3 },
      },
      fields,
      [{ value: "estimateHours" }],
    );
    expect(picks).toEqual({
      ...noPicks,
      start: "day",
      startDay: "2027-02-01",
      effort: "estimateHours",
      team: "people",
      people: "3",
    });
  });

  it("leaves a column not offered to be chosen again", () => {
    const picks = picksOf(
      { start: { column: award }, add: { column: after } },
      [],
      [],
    );
    expect([picks.start, picks.second]).toEqual(["", ""]);
  });

  it("names the columns picked, and keeps only the Start for the other type", () => {
    const picks = picksOf(
      { start: { column: award }, add: { column: after } },
      fields,
      [],
    );
    expect(columnsPicked(picks)).toEqual([award, after]);
    expect(
      columnsPicked({ ...noPicks, start: "today", second: "length" }),
    ).toEqual([]);
    expect(forOtherType(picks)).toEqual({ ...noPicks, start: award });
  });

  it("gives none while a field is empty, a fixed day missing, or a fixed length refused", () => {
    expect(calculationFrom("calculated_date", noPicks)).toBeUndefined();
    expect(
      calculationFrom("calculated_duration", {
        ...noPicks,
        start: "day",
        second: "today",
      }),
    ).toBeUndefined();
    expect(
      calculationFrom("calculated_date", {
        ...noPicks,
        start: "today",
        second: "length",
        length: { text: "1.5", unit: "mo" },
      }),
    ).toBeUndefined();
  });

  it("gives no end date while its team is empty or its people refused", () => {
    const picks = {
      ...noPicks,
      start: "today",
      effort: "estimateHours",
      team: "people",
    };
    expect(calculationFrom("calculated_end_date", picks)).toBeUndefined();
    expect(
      calculationFrom("calculated_end_date", { ...picks, team: "" }),
    ).toBeUndefined();
    expect(
      calculationFrom("calculated_end_date", { ...picks, people: "0" }),
    ).toBeUndefined();
    expect(
      calculationFrom("calculated_team_size", {
        ...noPicks,
        start: "today",
        second: "today",
      }),
    ).toBeUndefined();
    expect(
      calculationFrom("calculated_team_size", {
        ...noPicks,
        start: "today",
        effort: "estimateHours",
      }),
    ).toBeUndefined();
  });

  it("names a team calculation's Effort and team columns among those picked", () => {
    expect(
      columnsPicked({
        ...noPicks,
        start: "today",
        effort: award,
        team: after,
      }),
    ).toEqual([award, after]);
  });
});

describe("a fixed team's People", () => {
  it.each([
    ["2.5", 2.5],
    ["3", 3],
    ["0", undefined],
    ["-1", undefined],
    ["0x2", undefined],
    ["1e1", undefined],
    ["", undefined],
  ])("typed as %j is %j", (typed, people) => {
    expect(peopleTyped(typed)).toBe(people);
  });
});

describe("a fixed duration", () => {
  it.each([
    ["", "Duration needed"],
    ["1.5 mo", "Type a whole number for Duration, such as 2 wk."],
    ["10 wd", undefined],
    ["10", undefined],
  ])("typed as %j: %s", (typed, problem) => {
    expect(lengthProblem(typed)).toBe(problem);
  });
});

describe("the class a calculated column takes", () => {
  it("is its own, or the strictest column picked where that's stricter", () => {
    const classed = [
      { id: award, visibility: "confidential" },
      { id: after, visibility: null },
    ] as Field[];
    const picks = { ...noPicks, start: award, second: after };
    expect(classWithPicks("general", picks, classed, [])).toBe("confidential");
    expect(classWithPicks("personal", noPicks, classed, [])).toBe("personal");
  });

  it("takes the class of People's own date picked, such as a Personal Start", () => {
    const days = peopleOwnDays(
      { ...defaultClasses, startDate: "personal" },
      seesAll,
    );
    const picks = { ...noPicks, start: "startDate", second: "length" };
    expect(classWithPicks("general", picks, [], days)).toBe("personal");
  });
});

describe("People's own dates", () => {
  it("are named as their columns are, in their details' classes, those the reader sees", () => {
    const classes = { ...defaultClasses, endDate: "confidential" } as const;
    expect(peopleOwnDays(classes, seesAll)).toEqual([
      { value: "startDate", label: "Start", tier: "personal" },
      { value: "endDate", label: "End", tier: "confidential" },
    ]);
    expect(peopleOwnDays(classes, ["personal:view"])).toEqual([
      { value: "startDate", label: "Start", tier: "personal" },
    ]);
  });

  it("are shown and given back as a calculation's start and end", () => {
    const calculation = {
      start: { column: "startDate" },
      end: { column: "endDate" },
    } as const;
    const picks = picksOf(
      calculation,
      [],
      peopleOwnDays(defaultClasses, seesAll),
    );
    expect(calculationFrom("calculated_duration", picks)).toEqual(calculation);
    expect(columnsPicked(picks)).toEqual(["startDate", "endDate"]);
  });
});

describe("a day field's choices", () => {
  const dateColumns = [
    {
      group: "Date columns",
      items: [
        { value: "f1", label: "Kick-off" },
        { value: "f2", label: "Handover" },
      ],
    },
  ];
  const choices = [
    { group: "Cycle columns", items: [{ value: "c1", label: "Start cycle" }] },
    { group: "Month columns", items: [{ value: "m1", label: "Needed by" }] },
    ...dateColumns,
    { group: "Lookup columns", items: [{ value: "l1", label: "Milestones" }] },
    { value: "fixed", label: "A fixed date" },
    { value: "today", label: "Today" },
  ];
  const singleDays = columnValues(dateColumns);

  it("take as single days the columns in the groups given, never A fixed date or Today", () => {
    expect([...columnValues(choices.slice(2))]).toEqual(["f1", "f2", "l1"]);
  });

  it("leave out the single day chosen in the other field", () => {
    // When Kick-off is chosen in the other field
    const left = withoutChosen(choices, "f1", "", singleDays);

    // Then only it goes
    expect(left).toEqual([
      ...choices.slice(0, 2),
      { group: "Date columns", items: [{ value: "f2", label: "Handover" }] },
      ...choices.slice(3),
    ]);
  });

  it("leave out a group the chosen single day leaves empty", () => {
    const onlyKickOff = [
      { group: "Date columns", items: [{ value: "f1", label: "Kick-off" }] },
      { value: "today", label: "Today" },
    ];
    expect(
      withoutChosen(onlyKickOff, "f1", "", columnValues(onlyKickOff)),
    ).toEqual([{ value: "today", label: "Today" }]);
  });

  it.each([
    ["a cycle", "c1"],
    ["a month", "m1"],
    ["a lookup", "l1"],
    ["A fixed date", "fixed"],
  ])(
    "keep %s chosen in the other field, since it is no single day",
    (_, chosen) => {
      expect(withoutChosen(choices, chosen, "", singleDays)).toEqual(choices);
    },
  );

  it("keep everything while the other field has no choice", () => {
    expect(withoutChosen(choices, undefined, "", singleDays)).toEqual(choices);
  });

  it("keep the single day chosen in the other field where it is this one's own choice", () => {
    // When a saved column uses Kick-off in both
    const left = withoutChosen(choices, "f1", "f1", singleDays);

    // Then each field still offers it
    expect(left).toEqual(choices);
  });
});
