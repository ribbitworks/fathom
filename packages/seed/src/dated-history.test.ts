// SPDX-License-Identifier: Apache-2.0

// Tests for the fictional organization's dated values: everyone's from the start, a few earlier
// positions, and one manager marked once their first report came.

import { fictionalOrganization } from "@fathom/fixtures";
import { addMonths } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { seededDatedValues } from "./dated-history.ts";

const organization = fictionalOrganization({ size: 150 });
const rowsOf = seededDatedValues(organization);
const all = organization.people.map((person) => ({
  person,
  rows: rowsOf(person),
}));

describe("the fictional organization's dated values", () => {
  it("gives everyone a position and manager mark from the start", () => {
    for (const { rows } of all) {
      expect(
        rows
          .filter(({ fromDate }) => fromDate === null)
          .map(({ builtIn }) => builtIn),
      ).toEqual(["positionId", "isManager"]);
    }
  });

  it("gives three people another position until their first year was out", () => {
    const promoted = all.filter(({ rows }) =>
      rows.some(
        ({ builtIn, fromDate }) =>
          builtIn === "positionId" && fromDate !== null,
      ),
    );
    expect(promoted).toHaveLength(3);
    for (const { person, rows } of promoted) {
      const [first, later] = rows.filter(
        ({ builtIn }) => builtIn === "positionId",
      );
      expect(first).not.toMatchObject({ choiceId: person.positionId });
      expect(later).toEqual({
        personId: person.id,
        builtIn: "positionId",
        fromDate: addMonths(String(person.startDate), 12),
        choiceId: person.positionId,
      });
    }
  });

  it("plans one of them to move again three months ahead", () => {
    const planned = all.flatMap(({ rows }) =>
      rows.filter(
        ({ builtIn, fromDate }) =>
          builtIn === "positionId" &&
          fromDate !== null &&
          fromDate > organization.referenceDate,
      ),
    );
    expect(planned.map(({ fromDate }) => fromDate)).toEqual([
      addMonths(organization.referenceDate, 3),
    ]);
    // To a position they haven't held.
    const [move] = planned;
    const held = all
      .flatMap(({ rows }) => rows)
      .filter(
        (row) =>
          row.personId === move?.personId &&
          row.builtIn === "positionId" &&
          row !== move,
      )
      .map((row) => ("choiceId" in row ? row.choiceId : undefined));
    expect(held).not.toContain(move && "choiceId" in move ? move.choiceId : "");
  });

  it("marks one manager only from the day their first report came", () => {
    const marked = all.filter(({ rows }) =>
      rows.some(
        ({ builtIn, fromDate }) => builtIn === "isManager" && fromDate !== null,
      ),
    );
    expect(marked).toHaveLength(1);
    const [{ person, rows }] = marked as [(typeof marked)[number]];
    const firstReport = organization.reportingLines
      .filter(({ managerId }) => managerId === person.id)
      .map(({ fromDate }) => fromDate)
      .sort()[0];
    expect(rows.filter(({ builtIn }) => builtIn === "isManager")).toEqual([
      {
        personId: person.id,
        builtIn: "isManager",
        fromDate: null,
        flag: false,
      },
      {
        personId: person.id,
        builtIn: "isManager",
        fromDate: firstReport,
        flag: true,
      },
    ]);
  });
});
