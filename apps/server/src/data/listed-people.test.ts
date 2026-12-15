// SPDX-License-Identifier: Apache-2.0

// Unit tests for whom People counts as hidden from a reader who doesn't see dates, and refusing
// such a person as no one.

import { describe, expect, it } from "vitest";
import { actorWith } from "../access.ts";
import { NotFoundError } from "../errors.ts";
import { countedHidden, refuseHidden } from "./listed-people.ts";

const today = "2026-12-11";

describe("counting a person People hides", () => {
  it("counts someone live yet to start, for a reader who doesn't see dates", () => {
    expect(countedHidden(false, { startDate: "2027-01-04" }, today)).toBe(true);
  });

  it("counts no one for a reader who sees dates", () => {
    expect(countedHidden(true, { startDate: "2027-01-04" }, today)).toBe(false);
  });

  it("counts neither someone current, someone who has left, nor someone only drafted", () => {
    expect([
      countedHidden(false, { startDate: today }, today),
      countedHidden(
        false,
        { startDate: "2020-01-01", endDate: "2021-01-01" },
        today,
      ),
      countedHidden(false, undefined, today),
    ]).toEqual([false, false, false]);
  });
});

describe("refusing someone People hides", () => {
  const actor = (permissions: readonly string[]) =>
    actorWith(
      { id: "user-1", name: "Fictional Editor", email: "editor@example.test" },
      ["people:view", "people:edit", ...permissions],
    );
  const withoutDates = actor([]);
  const left = { startDate: "2020-01-01", endDate: "2021-01-01" };
  const starting = { startDate: "2027-01-04" };

  it.each([
    ["has not started", starting],
    ["has left", left],
  ])(
    "answers someone who %s as no one to an editor who doesn't see dates",
    (_, person) => {
      expect(() => {
        refuseHidden(withoutDates, person, today);
      }).toThrow(new NotFoundError("There is no such person."));
    },
  );

  it("refuses neither someone current nor anyone to an editor who sees dates", () => {
    expect(() => {
      refuseHidden(withoutDates, { startDate: today }, today);
      refuseHidden(actor(["personal:view"]), starting, today);
      refuseHidden(actor(["personal:view"]), left, today);
    }).not.toThrow();
  });
});
