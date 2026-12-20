// SPDX-License-Identifier: Apache-2.0

// Tests for the Calculated team size and Calculated end date columns: their calculations, which
// are refused, and the team size or end day each works out from a row and the planning settings.

import { describe, expect, it } from "vitest";
import {
  type Calculation,
  calculationInWords,
  calculationProblem,
  calculationSchema,
  columnsUsed,
  isCalculatedType,
  isTeamCalculatedType,
} from "./calculations.ts";
import { hasPlannedEffort, spanColumnsOf } from "./column-headings.ts";
import { holdsDays } from "./people.ts";
import {
  startingPlanningSettings,
  type TeamSizeSettings,
} from "./planning-settings.ts";
import {
  calculatedEndDay,
  calculatedTeamSize,
  type TeamInputs,
} from "./team-size.ts";

// 6.4 h a working day, 128 h a month, and a 10% buffer.
const settings: TeamSizeSettings = {
  ...startingPlanningSettings,
  bufferPercent: 10,
};
const kickOff = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f60";
const delivery = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f61";
const effort = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f62";
const team = "8a1c3e52-6f0b-4c1d-9a7e-1b2c3d4e5f63";
const today = "2027-04-05";

const teamNeeded: Calculation = {
  start: { column: kickOff },
  end: { column: delivery },
  effort: { column: effort },
};
const finish: Calculation = {
  start: { column: kickOff },
  effort: { column: effort },
  team: { column: team },
};

// A proposal's row: Kick-off Apr 1, Delivery Sep 30, 2027, 2,400 h of effort and a team of 3; and
// a feature's: Start cycle Apr to Jun, Target cycle Jul to Sep, and Needed by Dec 2027.
const row = (more: Partial<Record<string, unknown>> = {}): TeamInputs => {
  const values: Record<string, unknown> = {
    [kickOff]: { start: { day: "2027-04-01" }, end: { day: "2027-04-01" } },
    [delivery]: { start: { day: "2027-09-30" }, end: { day: "2027-09-30" } },
    startCycle: { start: { month: "2027-04" }, end: { month: "2027-06" } },
    targetCycle: { start: { month: "2027-07" }, end: { month: "2027-09" } },
    neededBy: { start: { month: "2027-12" }, end: { month: "2027-12" } },
    [effort]: 2400,
    estimateHours: 2000,
    [team]: 3,
    ...more,
  };
  return {
    // eslint-disable-next-line security/detect-object-injection -- a test's own row
    ends: (column) => values[column] as ReturnType<TeamInputs["ends"]>,
    // eslint-disable-next-line security/detect-object-injection -- a test's own row
    amount: (column) => values[column] as number | undefined,
  };
};

describe("a team size or end date calculation", () => {
  it("parses a team size's start, end and effort, and an end date's start, effort and team", () => {
    expect(calculationSchema.parse(teamNeeded)).toEqual(teamNeeded);
    expect(calculationSchema.parse(finish)).toEqual(finish);
    const fixed = { ...finish, team: { people: 2.5 } };
    expect(calculationSchema.parse(fixed)).toEqual(fixed);
  });

  it("takes a plan's own cycles, months and effort by their keys", () => {
    const planned = {
      start: { column: "startCycle" },
      end: { column: "neededBy" },
      effort: { column: "estimateHours" },
    };
    expect(calculationSchema.parse(planned)).toEqual(planned);
    const activity = { ...planned, start: { column: "startMonth" } };
    expect(calculationSchema.parse(activity)).toEqual(activity);
  });

  it("refuses a team of no one, and an effort that isn't a column", () => {
    expect(
      calculationSchema.safeParse({ ...finish, team: { people: 0 } }).success,
    ).toBe(false);
    expect(
      calculationSchema.safeParse({ ...teamNeeded, effort: { hours: 10 } })
        .success,
    ).toBe(false);
  });

  it("is of a calculated type, and of the team types alone", () => {
    expect(isCalculatedType("calculated_team_size")).toBe(true);
    expect(isCalculatedType("calculated_end_date")).toBe(true);
    expect(isTeamCalculatedType("calculated_team_size")).toBe(true);
    expect(isTeamCalculatedType("calculated_end_date")).toBe(true);
    expect(isTeamCalculatedType("calculated_date")).toBe(false);
  });

  it("is taken only by its own type", () => {
    expect(calculationProblem("calculated_team_size", teamNeeded)).toBe(
      undefined,
    );
    expect(calculationProblem("calculated_end_date", finish)).toBe(undefined);
    expect(calculationProblem("calculated_team_size", finish)).toBe(
      "Choose an end.",
    );
    expect(calculationProblem("calculated_end_date", teamNeeded)).toBe(
      "Choose a team size.",
    );
    expect(
      calculationProblem("calculated_team_size", {
        start: { column: kickOff },
        end: { column: delivery },
      }),
    ).toBe("Choose an Effort column.");
    expect(calculationProblem("calculated_duration", teamNeeded)).toBe(
      "Choose an end.",
    );
    expect(calculationProblem("calculated_date", finish)).toBe(
      "Choose what to add.",
    );
  });

  it("starts and ends on a table's own cycles, months and days, a lookup's table's included", () => {
    expect(spanColumnsOf("features")).toEqual([
      "startCycle",
      "targetCycle",
      "neededBy",
    ]);
    expect(spanColumnsOf("activities")).toEqual(["startMonth", "neededBy"]);
    expect(spanColumnsOf("people")).toEqual(["startDate", "endDate"]);
    expect(spanColumnsOf("planned_hires")).toEqual(["startDate", "endDate"]);
    expect(spanColumnsOf("milestones")).toEqual(["date"]);
    expect(spanColumnsOf("releases")).toEqual(["shipsOn"]);
    expect(spanColumnsOf("customers")).toEqual([]);
    expect(holdsDays("calculated_end_date")).toBe(true);
    expect(holdsDays("choice")).toBe(false);
    expect(holdsDays("number")).toBe(false);
  });

  it("works from the plan's own Effort only on a table that has one", () => {
    expect(hasPlannedEffort("features")).toBe(true);
    expect(hasPlannedEffort("people")).toBe(false);
  });

  it("names each column it uses, and no fixed day, today or fixed team", () => {
    expect(columnsUsed(finish)).toEqual([kickOff, effort, team]);
    expect(
      columnsUsed({
        start: { today: true },
        effort: { column: effort },
        team: { people: 2 },
      }),
    ).toEqual([effort]);
  });
});

describe("a Calculated team size", () => {
  it("is the effort with its buffer over the working days from a start day to an end day", () => {
    // 2,640 h over 131 working days at 6.4 h
    expect(calculatedTeamSize(teamNeeded, row(), today, settings)).toEqual(
      expect.objectContaining({ people: 3.1, workingDays: 131 }),
    );
  });

  it("counts whole months from a cycle's first month to a month's last", () => {
    // 2,200 h over Apr to Dec 2027, 9 months at 128 h
    const size = calculatedTeamSize(
      {
        start: { column: "startCycle" },
        end: { column: "neededBy" },
        effort: { column: "estimateHours" },
      },
      row(),
      today,
      settings,
    );
    expect(size).toEqual(
      expect.objectContaining({
        people: 1.9,
        months: 9,
        first: "2027-04-01",
        last: "2027-12-31",
      }),
    );
  });

  it("runs from today, or to a fixed day", () => {
    const size = calculatedTeamSize(
      {
        start: { today: true },
        end: { day: "2027-04-09" },
        effort: { column: effort },
      },
      row({ [effort]: 64 }),
      today,
      settings,
    );
    expect(size).toEqual(
      expect.objectContaining({ first: today, workingDays: 5, people: 2.2 }),
    );
  });

  it("is none without effort, a start or an end", () => {
    expect(
      calculatedTeamSize(
        teamNeeded,
        row({ [effort]: undefined }),
        today,
        settings,
      ),
    ).toBeUndefined();
    expect(
      calculatedTeamSize(
        teamNeeded,
        row({ [kickOff]: undefined }),
        today,
        settings,
      ),
    ).toBeUndefined();
    expect(calculatedTeamSize(finish, row(), today, settings)).toBeUndefined();
  });
});

describe("a Calculated end date", () => {
  it("is the day a team of the row's size ends the effort with its buffer", () => {
    // 2,640 h for 3 people at 6.4 h: 138 working days from Apr 1, 2027
    expect(calculatedEndDay(finish, row(), today, settings)).toEqual(
      expect.objectContaining({ day: "2027-10-11", workingDays: 138 }),
    );
  });

  it("takes a fixed team size", () => {
    expect(
      calculatedEndDay(
        { ...finish, team: { people: 1 } },
        row({ [effort]: 64 }),
        today,
        settings,
      )?.day,
    ).toBe("2027-04-15");
  });

  it("starts a cycle on its first day", () => {
    expect(
      calculatedEndDay(
        { ...finish, start: { column: "targetCycle" } },
        row({ [effort]: 64, [team]: 1 }),
        today,
        settings,
      )?.day,
    ).toBe("2027-07-15");
  });

  it("is none without a start, effort or team size", () => {
    for (const missing of [kickOff, effort, team]) {
      expect(
        calculatedEndDay(
          finish,
          row({ [missing]: undefined }),
          today,
          settings,
        ),
      ).toBeUndefined();
    }
    expect(
      calculatedEndDay(teamNeeded, row(), today, settings),
    ).toBeUndefined();
  });
});

describe("a team size or end date calculation in words", () => {
  const name = (id: string) =>
    new Map([
      [kickOff, "Kick-off"],
      [delivery, "Delivery"],
      [effort, "Effort"],
      [team, "Team size"],
    ]).get(id);

  it.each<[string, Calculation, string]>([
    ["a team size", teamNeeded, "Kick-off to Delivery for Effort"],
    ["an end date", finish, "Kick-off + Effort by Team size"],
    [
      "an end date by a fixed team, from today",
      {
        start: { today: true },
        effort: { column: effort },
        team: { people: 3 },
      },
      "Today + Effort by 3 people",
    ],
    [
      "a plan's own columns, as they are named",
      {
        start: { column: "startCycle" },
        end: { column: "neededBy" },
        effort: { column: "estimateHours" },
      },
      "Start cycle to Needed by for Effort",
    ],
    [
      "an activity's own months, as they are named",
      {
        start: { column: "startMonth" },
        end: { column: "neededBy" },
        effort: { column: "estimateHours" },
      },
      "Start to Needed by for Effort",
    ],
  ])("names %s", (_name, calculation, words) => {
    expect(calculationInWords(calculation, name)).toBe(words);
  });
});
