// SPDX-License-Identifier: Apache-2.0

// Tests for which detail a change to a person's draft is a change of, the column a refused day
// names, and the days a draft may give when it is submitted.

import { defaultClasses, named } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { Draft } from "./draft-records.ts";
import {
  datedDays,
  datedDaysIn,
  datedDayFieldsOf,
  refuseDraftedDays,
  withDetailsHeld,
} from "./dated-changes.ts";
import { detailOfField, valueDayField } from "./dated-fields.ts";
import { valueField } from "./values.ts";

describe("the detail a field's change is a change of", () => {
  it("is a dated detail's own for the field its day is kept in", () => {
    expect(detailOfField("positionFrom")).toBe("positionId");
    expect(detailOfField("isManagerFrom")).toBe("isManager");
  });

  it("is the field itself for any other", () => {
    expect(detailOfField("positionId")).toBe("positionId");
    expect(detailOfField("managerFrom")).toBe("managerFrom");
  });
});

describe("the days a draft's dated details take effect", () => {
  it("are those it holds, and none for a day field held without a day", () => {
    expect(
      datedDaysIn({
        positionId: "position-1",
        positionFrom: "2026-03-02",
        isManager: true,
        isManagerFrom: undefined,
      }),
    ).toEqual([["positionId", "positionFrom", "2026-03-02"]]);
  });
});

describe("a draft on another day, with today's dated details", () => {
  const today = { positionId: "today's position", isManager: false };
  const changed = (fields: Draft["fields"]): Draft => ({
    action: "changed",
    fields,
    state: "waiting",
    reason: null,
    sequence: 1,
  });

  it("holds today's value of a detail it gives only a day for, as taking back a plan does", () => {
    expect(
      withDetailsHeld(changed({ positionFrom: "2026-09-01" }), today).fields,
    ).toEqual({ positionId: "today's position", positionFrom: "2026-09-01" });
    expect(
      withDetailsHeld(changed({ isManagerFrom: "2026-09-01" }), today).fields,
    ).toEqual({ isManager: false, isManagerFrom: "2026-09-01" });
  });

  it("keeps a detail it holds, and a draft that adds someone, as they are", () => {
    const planned = changed({ positionId: "p", positionFrom: "2026-09-01" });
    const added: Draft = { ...planned, action: "created" };

    expect(withDetailsHeld(planned, today)).toBe(planned);
    expect(withDetailsHeld(added, today)).toBe(added);
  });
});

describe("a refused day of a column that changes over time", () => {
  it("names the column", () => {
    const columns = [{ id: "c1", name: "Location", dated: true }];
    expect(() =>
      datedDays(
        { permissions: [], dataClasses: defaultClasses },
        { [valueField("c1")]: "Lisbon", [valueDayField("c1")]: "2026-07-01" },
        {
          start: null,
          end: null,
          added: false,
          columns,
          dated: datedDayFieldsOf(columns),
        },
        "2026-06-15",
      ),
    ).toThrow(`This role can't change ${named("Location")} on a later day.`);
  });
});

describe("a draft's dated details as it is submitted", () => {
  const today = "2026-06-15";
  const changer = {
    permissions: [
      "people:view",
      "people:edit",
      "personal:view",
      "personal:edit",
    ],
    dataClasses: defaultClasses,
  } as const;
  const columns = [{ id: "c1", name: "Location", dated: true }];
  const location = valueField("c1");
  const locationFrom = valueDayField("c1");
  const current = new Map([
    ["positionId", "2026-03-01"],
    ["isManager", "2026-03-01"],
    [location, "2026-03-01"],
  ]);
  const submitted = (
    before: Record<string, unknown>,
    after: Record<string, unknown>,
    employment: { start?: string; end?: string } = {},
  ) => {
    refuseDraftedDays(
      changer,
      before,
      after,
      {
        start: employment.start ?? null,
        end: employment.end ?? null,
        columns,
        current,
      },
      today,
    );
  };

  it.each([
    ["Position", { positionId: "lead", positionFrom: "2026-02-01" }],
    ["Has reports", { isManager: true, isManagerFrom: "2026-02-01" }],
    ["Location", { [location]: ["lisbon"], [locationFrom]: "2026-02-01" }],
  ])(
    "refuses %s from before the day the value in force began",
    (name, after) => {
      expect(() => {
        submitted({}, after);
      }).toThrow(
        `Changes to ${named(name)} cannot be made before Mar 1, 2026.`,
      );
    },
  );

  it("refuses a day the role can't change values on, or outside the employment", () => {
    const planned = { positionId: "lead", positionFrom: "2026-09-01" };
    expect(() => {
      refuseDraftedDays(
        { permissions: ["people:edit"], dataClasses: defaultClasses },
        {},
        planned,
        { start: null, end: null, columns, current },
        today,
      );
    }).toThrow(`This role can't change ${named("Position")} on a later day.`);
    expect(() => {
      submitted(
        {},
        { positionId: "lead", positionFrom: "2026-04-01" },
        { end: "2026-03-31" },
      );
    }).toThrow(
      "Changes to this person cannot be made after Mar 31, 2026, their end date.",
    );
    expect(() => {
      submitted(
        {},
        { isManager: true, isManagerFrom: "2026-03-02" },
        {
          start: "2026-04-01",
        },
      );
    }).toThrow(
      "Changes to this person cannot be made before Apr 1, 2026, their start date.",
    );
  });

  it("allows a day from the value in force, and one a draft leaves as it was", () => {
    const kept = { positionId: "lead", positionFrom: "2026-02-01" };

    expect(() => {
      submitted({}, { positionId: "lead", positionFrom: "2026-03-01" });
    }).not.toThrow();
    expect(() => {
      submitted(kept, kept);
    }).not.toThrow();
    expect(() => {
      submitted({}, { positionId: "lead" });
    }).not.toThrow();
    expect(() => {
      refuseDraftedDays(
        changer,
        {},
        { positionId: "lead", positionFrom: "2026-02-01" },
        { start: null, end: null, columns, current: undefined },
        today,
      );
    }).not.toThrow();
  });
});
