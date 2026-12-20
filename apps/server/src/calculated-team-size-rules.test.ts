// SPDX-License-Identifier: Apache-2.0

// Tests for the inputs a Calculated team size or end date may work from, against the columns as
// drafts make them, and for the walk that refuses a column working from itself.

import { named } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  refuseBringingBackLoop,
  refuseUnusableColumns,
  refuseWorkingFromItself,
} from "./data/calculated-columns.ts";
import type { ConflictError } from "./errors.ts";
import type { ColumnsState } from "./data/column-state.ts";
import type { Recorded } from "./data/draft-records.ts";
import { emptyLists } from "./data/list-state.ts";

const ids = {
  owner: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c0",
  award: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c1",
  desk: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c2",
  ownerStart: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c3",
  ownerAward: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c4",
  ownerDesk: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c5",
  effort: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c6",
  proposalEffort: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c7",
  crew: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c8",
  theme: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5c9",
  size: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5ca",
  finish: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5cb",
  missing: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5cc",
  ownerBlank: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5cd",
  releaseShips: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5ce",
  releaseStatus: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5cf",
  hireStart: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5d0",
  unlinked: "5d2e7a10-3b4c-4d5e-8f60-718293a4b5d1",
};

const column = (fields: Recorded): Recorded => ({
  tableName: "features",
  visibility: "general",
  linkedTable: null,
  ...fields,
});

const lookup = (
  name: string,
  shows: string | null,
  linkedTable: string | null = "people",
) =>
  column({
    name,
    type: "lookup",
    linkedTable,
    lookupVia: ids.owner,
    lookupShows: shows,
  });

const sizeOf = (fields: object) =>
  column({ name: "Team needed", type: "calculated_team_size", ...fields });

const endOf = (fields: object) =>
  column({ name: "Done by", type: "calculated_end_date", ...fields });

const state = (more: [string, Recorded][] = []): ColumnsState => ({
  fields: new Map([
    [
      ids.owner,
      column({ name: "Owner", type: "record", linkedTable: "people" }),
    ],
    [ids.award, column({ tableName: "people", name: "Award", type: "date" })],
    [ids.desk, column({ tableName: "people", name: "Desk", type: "text" })],
    [ids.ownerStart, lookup("Owner's start", "startDate")],
    [ids.ownerAward, lookup("Owner's award", ids.award)],
    [ids.ownerDesk, lookup("Owner's desk", ids.desk)],
    [ids.ownerBlank, lookup("Owner's nothing", null)],
    [ids.releaseShips, lookup("Release ships", "shipsOn", "releases")],
    [ids.releaseStatus, lookup("Release status", "status", "releases")],
    [ids.hireStart, lookup("Hire's start", "startDate", "planned_hires")],
    [ids.unlinked, lookup("Unlinked start", "startDate", null)],
    [ids.effort, column({ name: "Build effort", type: "effort" })],
    [
      ids.proposalEffort,
      column({ tableName: "proposals", name: "Pitch effort", type: "effort" }),
    ],
    [ids.crew, column({ name: "Crew", type: "number" })],
    [ids.theme, column({ name: "Theme", type: "text" })],
    ...more,
  ]),
  fieldDrafts: new Map(),
  liveOrder: [],
  lists: emptyLists(),
});

const refusalOf = (field: Recorded, columns = state()) => {
  try {
    refuseUnusableColumns(columns, field);
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
};

const teamSize = (start: string, end = "targetCycle", effort = ids.effort) =>
  sizeOf({
    calculation: {
      start: { column: start },
      end: { column: end },
      effort: { column: effort },
    },
  });

describe("refuseUnusableColumns for a team size's Start and End", () => {
  it.each([
    ["the plan's own cycle", "startCycle"],
    ["a lookup of a built-in day on the linked table", ids.ownerStart],
    ["a lookup of an added date on the linked table", ids.ownerAward],
    ["a lookup of a release's day", ids.releaseShips],
    ["a lookup of a planned hire's day", ids.hireStart],
  ])("takes %s", (_which, start) => {
    expect(refusalOf(teamSize(start))).toBeUndefined();
  });

  it.each([
    ["a text column", ids.theme],
    ["a lookup of a text column", ids.ownerDesk],
    ["a lookup showing nothing", ids.ownerBlank],
    ["a lookup of a release's column that holds no day", ids.releaseStatus],
    ["a lookup with no linked table", ids.unlinked],
    ["a date on another table", ids.award],
    ["a column that doesn't exist", ids.missing],
  ])("refuses %s", (_which, start) => {
    expect(refusalOf(teamSize(start))).toBe(
      "Start needs to be a date, month or cycle column.",
    );
  });

  it("names the End when it is the one refused", () => {
    expect(refusalOf(teamSize("startCycle", ids.theme))).toBe(
      "End needs to be a date, month or cycle column.",
    );
  });
});

describe("refuseUnusableColumns for a team size's Effort", () => {
  it("takes the plan's own Effort", () => {
    expect(
      refusalOf(teamSize("startCycle", "targetCycle", "estimateHours")),
    ).toBeUndefined();
  });

  it.each([
    ["a Number column", ids.crew],
    ["an Effort column on another table", ids.proposalEffort],
  ])("refuses %s", (_which, effort) => {
    expect(refusalOf(teamSize("startCycle", "targetCycle", effort))).toBe(
      "Effort needs to be an Effort column.",
    );
  });
});

describe("refuseUnusableColumns for an end date's team size", () => {
  const endDate = (team: object) =>
    endOf({
      calculation: {
        start: { column: "startCycle" },
        effort: { column: ids.effort },
        team,
      },
    });

  it.each([
    ["a fixed number", { people: 3 }],
    ["a Number column", { column: ids.crew }],
  ])("takes %s", (_which, team) => {
    expect(refusalOf(endDate(team))).toBeUndefined();
  });

  it("takes a Calculated team size column", () => {
    const columns = state([[ids.size, teamSize("startCycle")]]);
    expect(refusalOf(endDate({ column: ids.size }), columns)).toBeUndefined();
  });

  it("refuses a text column", () => {
    expect(refusalOf(endDate({ column: ids.theme }))).toBe(
      "Team size needs to be a Number or Calculated team size column.",
    );
  });
});

describe("refuseWorkingFromItself", () => {
  const sizeFrom = (end: string) =>
    sizeOf({
      calculation: {
        start: { column: "startCycle" },
        end: { column: end },
        effort: { column: ids.effort },
      },
    });

  const finishFrom = (team: string) =>
    endOf({
      calculation: {
        start: { column: "startCycle" },
        effort: { column: ids.effort },
        team: { column: team },
      },
    });

  const refusalOfLoop = (
    id: string,
    field: Recorded,
    columns: ColumnsState,
  ) => {
    try {
      refuseWorkingFromItself(columns, id, field);
      return undefined;
    } catch (error) {
      return (error as Error).message;
    }
  };

  it("refuses a column that works from itself through another", () => {
    const columns = state([[ids.finish, finishFrom(ids.size)]]);
    expect(refusalOfLoop(ids.size, sizeFrom(ids.finish), columns)).toBe(
      `${named("Team needed")} can't use itself.`,
    );
  });

  it("refuses a column that names itself", () => {
    expect(refusalOfLoop(ids.size, sizeFrom(ids.size), state())).toBe(
      `${named("Team needed")} can't use itself.`,
    );
  });

  it("takes a column reached twice without a loop", () => {
    const columns = state([[ids.finish, finishFrom(ids.crew)]]);
    const twice = sizeOf({
      calculation: {
        start: { column: ids.finish },
        end: { column: ids.finish },
        effort: { column: ids.effort },
      },
    });
    expect(refusalOfLoop(ids.size, twice, columns)).toBeUndefined();
  });

  it("takes a column following one that no longer exists", () => {
    expect(
      refusalOfLoop(ids.size, sizeFrom(ids.missing), state()),
    ).toBeUndefined();
  });
});

describe("refuseBringingBackLoop", () => {
  const sizeEndingOn = (end: string) =>
    sizeOf({
      calculation: {
        start: { column: "startCycle" },
        end: { column: end },
        effort: { column: ids.effort },
      },
    });

  const refusal = (id: string, settings: Recorded, columns: ColumnsState) => {
    try {
      refuseBringingBackLoop(columns, id, settings);
      return undefined;
    } catch (error) {
      return {
        status: (error as ConflictError).statusCode,
        message: (error as Error).message,
      };
    }
  };

  it("names the column whose draft would follow the settings put back round to them", () => {
    // Given an end date drafted to take the team size
    const columns = state([
      [
        ids.finish,
        endOf({
          calculation: {
            start: { column: "startCycle" },
            effort: { column: ids.effort },
            team: { column: ids.size },
          },
        }),
      ],
    ]);

    // When the team size's settings ending on that end date are put back
    // Then it's refused as a conflict, naming the end date to change first
    expect(refusal(ids.size, sizeEndingOn(ids.finish), columns)).toEqual({
      status: 409,
      message: `${named("Done by")} uses ${named("Team needed")}, so change or discard ${named("Done by")} first.`,
    });
  });

  it("refuses settings put back that name their own column", () => {
    expect(refusal(ids.size, sizeEndingOn(ids.size), state())).toEqual({
      status: 409,
      message: `${named("Team needed")} can't use itself.`,
    });
  });

  it("takes settings put back that make no loop", () => {
    expect(refusal(ids.size, sizeEndingOn(ids.crew), state())).toBeUndefined();
  });
});
