// SPDX-License-Identifier: Apache-2.0

// Tests for a change to a person or planned hire as it is shown before it is saved, and for dating a
// change of manager made from an earlier day of the org chart.

import { noColumnValues, type Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { datedChange, personUpdate } from "./person-change.ts";

const day = "2025-01-01";

const live = (details: Partial<Person> = {}): Person => ({
  id: "3",
  keyNumber: 1,
  preferredName: "Uma Fictional",
  employeeId: "E3",
  values: {},
  links: {},
  ...details,
});

describe("a change of manager from an earlier day", () => {
  it("takes effect from that day", () => {
    expect(datedChange({ managerId: "1" }, live(), day)).toEqual({
      managerId: "1",
      managerFrom: day,
    });
  });

  it("keeps the live line's date when the live manager is chosen again", () => {
    expect(
      datedChange(
        { managerId: "2" },
        live({
          manager: { id: "2", preferredName: "Sasha Fictional" },
          managerFrom: "2024-05-01",
        }),
        day,
      ),
    ).toEqual({ managerId: "2", managerFrom: "2024-05-01" });
  });

  it("gives no date when no manager is chosen for someone with no live line", () => {
    expect(
      datedChange({ managerId: null }, live({ manager: null }), day),
    ).toEqual({ managerId: null });
  });
});

describe("a change shown before it is saved", () => {
  const shown = (person: Person, change: Parameters<typeof personUpdate>[1]) =>
    personUpdate(person, change, "Uma").next({
      people: [person],
      fields: [],
      order: [],
    }).people[0];

  it("is drafted at once, with the value before it", () => {
    expect(shown(live(), { employeeId: "E9" })?.draft).toMatchObject({
      changed: ["employeeId"],
      live: { employeeId: "E3" },
    });
  });

  it("waits for the server's draft where a planned hire's ID is cleared, as it is given a temporary one", () => {
    const hire = live({ kind: "planned-hire", employeeId: "TBD-7" });
    expect(shown(hire, { employeeId: "" })?.draft).toBeUndefined();
  });

  it("waits for the server's draft where a drafted state changes again, as the live one may be worked out", () => {
    const draft = {
      action: "changed" as const,
      changed: ["stateId"],
      live: { stateId: "hired", values: {}, ...noColumnValues() },
      state: "waiting" as const,
      unpublished: true,
      madeBy: null,
      madeAt: null,
    };
    const person = live({ stateId: "left", draft });
    expect(shown(person, { stateId: "hired" })?.draft).toBe(draft);
  });
});
