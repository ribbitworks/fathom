// SPDX-License-Identifier: Apache-2.0

// Tests of the warning on a manager's end date while people would still report to them after it.

import type { Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  leavingWarnings,
  reportsAfterLeaving,
  reportsCounted,
} from "./people-leaving.ts";

const someone = (
  id: string,
  preferredName: string,
  details: Partial<Person> = {},
): Person => ({
  id,
  keyNumber: 1,
  preferredName,
  employeeId: `E${id}`,
  values: {},
  links: {},
  ...details,
});

const manager = someone("m", "Fictional Manager", { endDate: "2027-02-01" });
const reportTo = (id: string, details: Partial<Person> = {}) =>
  someone(id, `Fictional Report ${id}`, {
    manager: { id: "m", preferredName: "Fictional Manager" },
    ...details,
  });

describe("the people still reporting to a manager after they leave", () => {
  it("counts those still employed after the manager's last day, with no new manager by then", () => {
    const reports = [
      reportTo("1"),
      reportTo("2", { endDate: "2027-03-01" }),
      // Leaves with them
      reportTo("3", { endDate: "2027-02-01" }),
      // A new manager comes the day after
      reportTo("4", {
        comingManager: { id: "x", preferredName: "Fictional Other" },
        comingFrom: "2027-02-02",
      }),
      // A new manager comes only later
      reportTo("5", {
        comingManager: { id: "x", preferredName: "Fictional Other" },
        comingFrom: "2027-03-01",
      }),
      // Coming back to them, which changes nothing
      reportTo("6", {
        comingManager: { id: "m", preferredName: "Fictional Manager" },
        comingFrom: "2027-01-15",
      }),
      // A new manager, with no day yet
      reportTo("7", {
        comingManager: { id: "x", preferredName: "Fictional Other" },
      }),
    ];
    expect(reportsAfterLeaving(reports, "m", "2027-02-01")).toBe(5);
  });
});

describe("the warning on their end date", () => {
  it("says how many in its box, and who and what to do aloud", () => {
    const warned = leavingWarnings([
      manager,
      reportTo("1"),
      reportTo("2"),
      someone("6", "Fictional Elsewhere"),
    ]);
    expect(warned(manager)).toEqual({
      words: "2 reports",
      spoken:
        "2 people still report to Fictional Manager after Feb 1, 2027. Give them a new manager.",
    });
    expect(leavingWarnings([manager, reportTo("1")])(manager)).toEqual({
      words: "1 report",
      spoken:
        "1 person still reports to Fictional Manager after Feb 1, 2027. Give them a new manager.",
    });
  });

  it("counts reports as approved, as the chart draws them, whatever a draft would change", () => {
    const drafted = (id: string, managerId: string, liveManagerId: string) =>
      someone(id, `Fictional Drafted ${id}`, {
        manager: { id: managerId, preferredName: "Fictional Someone" },
        draft: {
          action: "changed",
          changed: ["managerId"],
          live: { managerId: liveManagerId, values: {}, links: {} },
          state: "waiting",
          madeBy: null,
          madeAt: null,
        },
      });
    // A draft moves them away, still waiting
    expect(
      leavingWarnings([manager, reportTo("1"), drafted("2", "x", "m")])(manager)
        ?.words,
    ).toBe("2 reports");
    // A draft moves them to the manager, still waiting
    expect(
      leavingWarnings([manager, drafted("3", "m", "x")])(manager),
    ).toBeUndefined();
  });

  it("gives none while nobody would be left reporting to them, or with no end date", () => {
    expect(leavingWarnings([manager])(manager)).toBeUndefined();
    const staying = { ...manager, endDate: null };
    expect(leavingWarnings([staying, reportTo("1")])(staying)).toBeUndefined();
  });
});

describe("a count of reports", () => {
  it("is one report, or several reports", () => {
    expect([reportsCounted(1), reportsCounted(3)]).toEqual([
      "1 report",
      "3 reports",
    ]);
  });
});
