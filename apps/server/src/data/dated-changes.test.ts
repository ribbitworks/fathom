// SPDX-License-Identifier: Apache-2.0

// Tests for which detail a change to a person's draft is a change of, and the column a refused day
// names.

import { defaultClasses, named } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { Draft } from "./draft-records.ts";
import {
  datedDays,
  datedDayFieldsOf,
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
