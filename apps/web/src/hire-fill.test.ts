// SPDX-License-Identifier: Apache-2.0

// Tests for which planned hires can be filled, who can fill one, what a fill says about the
// manager, and the people as they show while a fill saves.

import type { List, Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  canFill,
  fillCandidates,
  managerChange,
  newFilling,
  underPlannedManager,
  withFill,
  wouldMove,
} from "./hire-fill.ts";

const day = "2026-11-08";
const person = (id: string, details: Partial<Person> = {}): Person => ({
  id,
  keyNumber: 1,
  preferredName: `Fictional ${id}`,
  employeeId: id,
  values: {},
  links: {},
  ...details,
});
const hire = (details: Partial<Person> = {}) =>
  person("h1", { kind: "planned-hire", stateId: "open", ...details });
const lists = [
  {
    builtIn: "hiring-states",
    choices: [
      { id: "open", meaning: "open" },
      { id: "proposed", meaning: "proposed" },
    ],
  },
] as unknown as List[];
const draft = (details: object) =>
  ({
    action: "changed",
    changed: [],
    live: { values: {}, links: {} },
    state: "waiting",
    madeBy: null,
    madeAt: null,
    ...details,
  }) as Person["draft"];

describe("whether a planned hire can be filled", () => {
  it("is true of an approved hire with nothing in the way", () => {
    expect(canFill(hire(), lists)).toBe(true);
  });

  it("is true of one whose draft changes something other than its manager", () => {
    expect(
      canFill(hire({ draft: draft({ changed: ["targetDate"] }) }), lists),
    ).toBe(true);
  });

  it.each<[string, Person]>([
    ["a person", person("p1", { stateId: "open" })],
    ["one already being filled", hire({ filler: "p1" })],
    ["one being filled, not said by whom", hire({ filler: null })],
    [
      "one drafted to be removed",
      hire({ draft: draft({ action: "deleted" }) }),
    ],
    [
      "one only drafted to be added",
      hire({ draft: draft({ action: "created" }) }),
    ],
    [
      "one with a rejected draft",
      hire({ draft: draft({ state: "rejected" }) }),
    ],
    [
      "one whose draft changes its manager",
      hire({ draft: draft({ changed: ["managerId"] }) }),
    ],
    ["one not yet approved", hire({ stateId: "proposed" })],
  ])("is false of %s", (_name, row) => {
    expect(canFill(row, lists)).toBe(false);
  });
});

describe("who can fill a planned hire", () => {
  const ids = (people: Person[], managerId?: string) =>
    fillCandidates(people, managerId, day).map(({ id }) => id);

  it("offers people with no end date, or one still to come", () => {
    expect(ids([person("a"), person("b", { endDate: "2030-01-01" })])).toEqual([
      "a",
      "b",
    ]);
  });

  it("leaves out those who cannot", () => {
    expect(
      ids(
        [
          hire(),
          person("left", { endDate: "2026-01-01" }),
          person("drafted", { draft: draft({}) }),
          person("filling"),
          hire({ id: "h2", filler: "filling" }),
          person("manager"),
        ],
        "manager",
      ),
    ).toEqual([]);
  });
});

describe("whether someone would change manager", () => {
  const managed = person("a", {
    manager: { id: "m", preferredName: "Fictional m" },
  });

  it("is true when the manager is someone else", () => {
    expect(wouldMove(managed, "n")).toBe(true);
    expect(wouldMove(person("a"), "n")).toBe(true);
  });

  it("is false with no one chosen, no manager, or the same manager", () => {
    expect(wouldMove(undefined, "n")).toBe(false);
    expect(wouldMove(managed, undefined)).toBe(false);
    expect(wouldMove(managed, "m")).toBe(false);
  });
});

describe("what a fill says about the manager", () => {
  const managed = hire({ manager: { id: "m", preferredName: "Fictional m" } });

  it("says nothing when it is the hire's own", () => {
    expect(managerChange(managed, "m")).toEqual({});
    expect(managerChange(hire(), undefined)).toEqual({});
  });

  it("names another, or none", () => {
    expect(managerChange(managed, "n")).toEqual({ managerId: "n" });
    expect(managerChange(managed, undefined)).toEqual({ managerId: null });
  });
});

describe("whether a hire is under a planned manager", () => {
  const under = hire({ manager: { id: "h2", preferredName: "Fictional" } });

  it("is true when its manager is a planned hire", () => {
    expect(
      underPlannedManager(under, [
        under,
        person("h2", { kind: "planned-hire" }),
      ]),
    ).toBe(true);
  });

  it("is false when its manager is a person, or it has none", () => {
    expect(underPlannedManager(under, [under, person("h2")])).toBe(false);
    expect(underPlannedManager(hire(), [hire()])).toBe(false);
  });
});

describe("a new fill", () => {
  it("starts as a new person, with nothing entered, in the units given", () => {
    expect(newFilling({ id: "h1" }, { f1: "person-days" })).toEqual({
      hireId: "h1",
      by: "new person",
      values: {},
      units: { f1: "person-days" },
    });
  });
});

describe("the people while a fill saves", () => {
  const lead = person("m1", { preferredName: "Fictional Lead" });
  const other = person("m2", { preferredName: "Fictional Other" });
  const open = hire({
    positionId: "p2",
    manager: { id: "m1", preferredName: "Fictional Lead" },
  });
  const filler = person("p1", {
    positionId: "p1",
    manager: { id: "m2", preferredName: "Fictional Other" },
    managerFrom: "2025-01-01",
  });
  const filled = (request: Parameters<typeof withFill>[1]) =>
    withFill(
      open,
      request,
      day,
    )({
      people: [lead, other, open, filler],
      fields: [],
      order: [],
    }).people;

  it("shows the person under the hire's manager at once, in its position, from today", () => {
    const [, , hireRow, moved] = filled({
      by: "existing person",
      personId: "p1",
    });

    expect(hireRow?.filler).toBe("p1");
    expect(moved).toMatchObject({
      positionId: "p2",
      manager: { id: "m1", preferredName: "Fictional Lead" },
      managerFrom: day,
      draft: {
        changed: ["positionId", "positionFrom", "managerId", "managerFrom"],
        live: { managerId: "m2", positionId: "p1" },
        unpublished: true,
      },
    });
  });

  it("moves them to the manager chosen, from the day chosen", () => {
    const chosen = filled({
      by: "existing person",
      personId: "p1",
      managerId: "m1",
      managerFrom: "2026-12-01",
    })[3];

    expect(chosen).toMatchObject({
      manager: { id: "m1" },
      managerFrom: "2026-12-01",
    });
  });

  it("keeps their line given no manager, or the one they report to, whatever the day", () => {
    const none = filled({
      by: "existing person",
      personId: "p1",
      managerId: null,
    })[3];
    const same = filled({
      by: "existing person",
      personId: "p1",
      managerId: "m2",
      managerFrom: "2026-12-01",
    })[3];

    expect([none, same]).toMatchObject([
      { positionId: "p2", manager: { id: "m2" }, managerFrom: "2025-01-01" },
      { positionId: "p2", manager: { id: "m2" }, managerFrom: "2025-01-01" },
    ]);
  });

  it("gives them reports for a planned manager", () => {
    const people = withFill(
      { ...open, isManager: true },
      { by: "existing person", personId: "p1" },
      day,
    )({
      people: [lead, other, open, filler],
      fields: [],
      order: [],
    }).people;

    expect(people[3]?.isManager).toBe(true);
  });

  it("moves a planned manager's planned reports to the person at once", () => {
    const report = hire({
      id: "h2",
      manager: { id: "h1", preferredName: "Fictional h1" },
    });
    const elsewhere = hire({
      id: "h3",
      manager: { id: "m1", preferredName: "Fictional Lead" },
    });
    const people = withFill(
      { ...open, isManager: true },
      { by: "existing person", personId: "p1" },
      day,
    )({
      people: [lead, other, open, filler, report, elsewhere],
      fields: [],
      order: [],
    }).people;

    expect(people.slice(4)).toMatchObject([
      {
        id: "h2",
        manager: { id: "p1", preferredName: "Fictional p1" },
        draft: {
          changed: ["managerId"],
          live: { managerId: "h1" },
          unpublished: true,
        },
      },
      elsewhere,
    ]);
  });

  it("leaves a planned manager's reports for a new person, whom the server adds", () => {
    const report = hire({
      id: "h2",
      manager: { id: "h1", preferredName: "Fictional h1" },
    });
    const people = withFill(
      { ...open, isManager: true },
      {
        by: "new person",
        preferredName: "Fictional New",
        employeeId: "E9",
        startDate: null,
        values: {},
        links: {},
      },
      day,
    )({
      people: [lead, other, open, filler, report],
      fields: [],
      order: [],
    }).people;

    expect(people[4]).toEqual(report);
  });

  it("leaves the person's manager and position for a hire with neither", () => {
    const people = withFill(
      hire(),
      { by: "existing person", personId: "p1" },
      day,
    )({
      people: [hire(), filler],
      fields: [],
      order: [],
    }).people;

    expect(people[1]).toEqual(filler);
  });

  it("changes nobody else for a new person, whom the server adds", () => {
    const people = filled({
      by: "new person",
      preferredName: "Fictional New",
      employeeId: "E9",
      startDate: null,
      values: {},
      links: {},
    });

    expect([people[2]?.filler, people[3]]).toEqual([null, filler]);
  });
});
