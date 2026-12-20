// SPDX-License-Identifier: Apache-2.0

// Tests for a change to a person or planned hire, and a row being added, as shown before it is saved,
// and for dating a change of manager made from another day.

import { noColumnValues, type Person } from "@fathom/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { changesFromDay, changingOnDay } from "./people-live.ts";
import {
  changedFrom,
  datedChange,
  managerLockedWords,
  personUpdate,
} from "./person-change.ts";
import { peopleRecordActions } from "./people-actions.ts";
import type { RowRequest } from "./people-rows.ts";
import { notShown } from "./people-rows.ts";

const now = "2026-06-15";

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

  it("dates a new Position or Has reports from that day, and moves no line for them", () => {
    expect(
      datedChange(
        { positionId: "p2", isManager: true },
        live({
          manager: { id: "2", preferredName: "Sasha Fictional" },
          managerFrom: "2024-05-01",
        }),
        day,
      ),
    ).toEqual({
      positionId: "p2",
      positionFrom: day,
      isManager: true,
      isManagerFrom: day,
    });
  });

  it("dates a value in a column that changes over time from that day, and no other", () => {
    expect(
      datedChange(
        { texts: { f1: "North 2" }, values: { f2: ["c1"] } },
        live(),
        day,
        ["managerId", "f1"],
      ),
    ).toEqual({
      texts: { f1: "North 2" },
      values: { f2: ["c1"] },
      valuesFrom: { f1: day },
    });
  });

  it("gives no date when no manager is chosen for someone with no live line", () => {
    expect(
      datedChange({ managerId: null }, live({ manager: null }), day),
    ).toEqual({ managerId: null });
  });
});

describe("the columns that change from another day", () => {
  const field = (id: string, dated?: boolean) => ({
    id,
    keyNumber: 1,
    name: id,
    type: "text" as const,
    listId: null,
    visibility: "general" as const,
    multiple: false,
    required: false,
    ...(dated === undefined ? {} : { dated }),
  });
  const fields = [field("f1", true), field("f2", false), field("f3")];

  it("add those that change over time where values change then", () => {
    expect(
      changingOnDay(["managerId", "positionId", "isManager"], true, fields),
    ).toEqual(["managerId", "positionId", "isManager", "f1"]);
  });

  it("add none where only the manager may change", () => {
    expect(changingOnDay(["managerId"], false, fields)).toEqual(["managerId"]);
  });
});

describe("a change of manager from another day", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${now}T12:00:00Z`));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const managedBy = (id: string, managerFrom: string) =>
    live({ manager: { id, preferredName: `Manager ${id}` }, managerFrom });
  const todays = [managedBy("1", "2024-05-01")];
  const planned = "2027-03-01";
  const sent = (shown: Person, day: string, managerId: string) =>
    changedFrom(
      { managerId },
      "3",
      changesFromDay(day, now, todays, [shown]) as NonNullable<
        ReturnType<typeof changesFromDay>
      >,
    );

  it("takes back an approved plan by naming the manager before it on its day", () => {
    const approved = managedBy("2", planned);
    expect(sent(approved, planned, "1")).toEqual({
      managerId: "1",
      managerFrom: planned,
    });
    expect(sent(approved, planned, "2")).toEqual({
      managerId: "2",
      managerFrom: planned,
    });
  });

  it("withdraws a drafted plan by naming the live manager again", () => {
    const drafted: Person = {
      ...managedBy("2", planned),
      draft: {
        action: "changed",
        changed: ["managerId", "managerFrom"],
        state: "waiting",
        madeBy: null,
        madeAt: null,
        live: {
          managerId: "1",
          managerFrom: "2024-05-01",
          values: {},
          links: {},
        },
      },
    };
    expect(sent(drafted, planned, "1")).toEqual({
      managerId: "1",
      managerFrom: "2024-05-01",
    });
  });

  it("dates a change from an earlier day against the line today", () => {
    expect(sent(managedBy("0", "2020-01-01"), "2025-01-01", "1")).toEqual({
      managerId: "1",
      managerFrom: "2024-05-01",
    });
  });
});

describe("a change shown before it is saved", () => {
  const shown = (person: Person, change: Parameters<typeof personUpdate>[1]) =>
    personUpdate(person, change, "Uma", now).next({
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

  it("draws in what a person's change means one thing with, such as State with End date", () => {
    expect(
      shown(live({ stateId: "hired", endDate: null }), {
        endDate: "2026-03-01",
      })?.draft,
    ).toMatchObject({
      changed: ["endDate", "stateId"],
      live: { stateId: "hired" },
    });
  });

  it("draws in nothing with a planned hire's change, whose fields go alone", () => {
    const hire = live({ kind: "planned-hire", stateId: "open" });
    expect(shown(hire, { stateId: "approved" })?.draft).toMatchObject({
      changed: ["stateId"],
    });
  });

  it("drafts a planned hire's new manager alone, by identifier", () => {
    const hire = live({ kind: "planned-hire" });
    expect(shown(hire, { managerId: "2" })?.draft).toMatchObject({
      changed: ["managerId"],
      live: { managerId: null },
    });
  });

  it("is drafted again over the user's own private draft, keeping its values before", () => {
    const own = {
      action: "changed" as const,
      changed: ["employeeId"],
      live: { employeeId: "E1", values: {}, ...noColumnValues() },
      state: "waiting" as const,
      unpublished: true,
      madeBy: null,
      madeAt: null,
    };
    expect(
      shown(live({ draft: own }), { managerId: "2" })?.draft,
    ).toMatchObject({
      changed: ["employeeId", "managerId", "managerFrom"],
      live: { employeeId: "E1", managerId: null },
      unpublished: true,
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

describe("a change of manager, as shown before it is saved", () => {
  const sasha = live({
    id: "2",
    preferredName: "Sasha Fictional",
    isManager: true,
    teamName: "Fictional Platform",
  });
  const lena = live({ id: "4", preferredName: "Lena Fictional" });
  const uma = live({
    manager: { id: "4", preferredName: "Lena Fictional" },
    managerFrom: "2024-05-01",
    managerLeft: true,
    team: null,
  });
  const changedTo = (change: Parameters<typeof personUpdate>[1]) =>
    personUpdate(uma, change, "Uma", now).next({
      people: [sasha, lena, uma],
      fields: [],
      order: [],
    }).people[2];

  it("is drafted at once, the manager and their day, with the values before them", () => {
    expect(changedTo({ managerId: "2" })?.draft).toMatchObject({
      changed: ["managerId", "managerFrom"],
      live: { managerId: "4", managerFrom: "2024-05-01" },
      unpublished: true,
    });
  });

  it("names a new manager at once, with the team they lead", () => {
    const row = changedTo({ managerId: "2", managerFrom: day });
    expect(row).toMatchObject({
      manager: { id: "2", preferredName: "Sasha Fictional" },
      managerFrom: day,
      team: "Fictional Platform",
    });
    expect(row).not.toHaveProperty("managerLeft");
    expect(row).not.toHaveProperty("managerId");
  });

  it("dates a new manager with no day given from today, or a later start", () => {
    const starting = { ...uma, startDate: "2026-09-01" };
    const later = personUpdate(starting, { managerId: "2" }, "Uma", now).next({
      people: [sasha, starting],
      fields: [],
      order: [],
    }).people[1];

    expect([
      changedTo({ managerId: "2" })?.managerFrom,
      later?.managerFrom,
    ]).toEqual([now, "2026-09-01"]);
  });

  it("dates a first manager from today", () => {
    const first = live({ manager: null, managerFrom: null });
    const row = personUpdate(first, { managerId: "2" }, "Uma", now).next({
      people: [sasha, first],
      fields: [],
      order: [],
    }).people[1];

    expect(row?.managerFrom).toBe(now);
  });

  it("keeps the date of the manager named again, and gives none where the reader sees no days", () => {
    const unseen = live({
      manager: { id: "4", preferredName: "Lena Fictional" },
    });
    const hidden = personUpdate(unseen, { managerId: "2" }, "Uma", now).next({
      people: [sasha, unseen],
      fields: [],
      order: [],
    }).people[1];

    expect(changedTo({ managerId: "4" })?.managerFrom).toBe("2024-05-01");
    expect(hidden).not.toHaveProperty("managerFrom");
  });

  it("shows no manager once the manager is taken away", () => {
    expect(changedTo({ managerId: null })).toMatchObject({
      manager: null,
      team: null,
    });
  });

  it("names a manager not among those shown as someone not shown", () => {
    expect(changedTo({ managerId: "9" })?.manager).toEqual({
      id: "9",
      preferredName: notShown,
    });
  });

  it("keeps the days values are given from off the row", () => {
    const row = changedTo({
      positionId: "p2",
      positionFrom: day,
      isManager: true,
      isManagerFrom: day,
      texts: { f1: "North 2" },
      valuesFrom: { f1: day },
    });
    expect(row).toMatchObject({ positionId: "p2", isManager: true });
    expect(row).not.toHaveProperty("positionFrom");
    expect(row).not.toHaveProperty("isManagerFrom");
    expect(row).not.toHaveProperty("valuesFrom");
  });

  it("says whether the new manager has left, where the reader sees when lines start", () => {
    const gone = live({
      id: "5",
      preferredName: "Ida Fictional",
      endDate: "2020-01-31",
    });
    const row = personUpdate(uma, { managerId: "5" }, "Uma", now).next({
      people: [gone, uma],
      fields: [],
      order: [],
    }).people[1];
    expect(row).toMatchObject({
      manager: { id: "5", preferredName: "Ida Fictional" },
      managerLeft: true,
    });
  });

  it("names a manager's renamed team on their reports' rows at once", () => {
    const people = personUpdate(
      sasha,
      { teamName: "Fictional Core" },
      "Sasha",
      now,
    ).next({
      people: [
        sasha,
        { ...uma, manager: { id: "2", preferredName: "Sasha Fictional" } },
        lena,
      ],
      fields: [],
      order: [],
    }).people;

    expect(people.map(({ team }) => team)).toEqual([
      undefined,
      "Fictional Core",
      undefined,
    ]);
  });

  it("keeps a value the change leaves out", () => {
    expect(
      changedTo({ preferredName: undefined, employeeId: "E9" }),
    ).toMatchObject({ preferredName: "Uma Fictional", employeeId: "E9" });
  });
});

describe("a row being added, as shown before it is saved", () => {
  const sasha = live({
    id: "2",
    preferredName: "Sasha Fictional",
    isManager: true,
    teamName: "Fictional Platform",
  });
  const added = (request: RowRequest) => {
    let shown: Person[] = [];
    const actions = peopleRecordActions({
      now,
      changes: {
        save: ({ next }) => {
          shown = next({ people: [sasha], fields: [], order: [] }).people;
        },
        undoable: () => undefined,
        done: () => undefined,
      },
      askDiscard: () => undefined,
      data: undefined,
      lists: [],
      approves: [],
      onDecision: () => undefined,
      from: undefined,
    });
    actions.add(
      [{ id: "new", request }],
      () => undefined,
      () => undefined,
    );
    return shown.find(({ id }) => id === "new");
  };

  it("names the manager of someone being added, with the team they lead", () => {
    expect(
      added({
        preferredName: "Noor Fictional",
        employeeId: "E8",
        positionId: "p1",
        managerId: "2",
        values: {},
        links: {},
      }),
    ).toMatchObject({
      preferredName: "Noor Fictional",
      manager: { id: "2", preferredName: "Sasha Fictional" },
      team: "Fictional Platform",
      draft: { action: "created" },
    });
  });

  it("keeps a planned hire's kind and the values of its columns", () => {
    expect(
      added({
        kind: "planned-hire",
        preferredName: "",
        employeeId: "TBD-1",
        positionId: "p1",
        values: { f2: ["c1"] },
        links: {},
        texts: { f1: "North 2" },
      }),
    ).toMatchObject({
      kind: "planned-hire",
      values: { f2: ["c1"] },
      texts: { f1: "North 2" },
    });
  });
});

describe("why a manager can't change from the day shown", () => {
  const from = (today: Person[]) => ({
    day: "2024-01-01",
    today: new Map(today.map((person) => [person.id, person])),
    lines: new Map<string, Person>(),
    changing: ["managerId"],
  });

  it("names the day their line today starts, or their start where that is later", () => {
    expect(
      managerLockedWords(
        "3",
        from([live({ startDate: "2020-01-01", managerFrom: "2025-05-06" })]),
      ),
    ).toBe("Changes to manager cannot be made before May 6, 2025.");
    expect(
      managerLockedWords(
        "3",
        from([live({ startDate: "2025-06-02", managerFrom: "2025-05-06" })]),
      ),
    ).toBe("Changes to manager cannot be made before Jun 2, 2025.");
  });

  it("names no day for someone with no line today", () => {
    expect(managerLockedWords("3", from([]))).toBe(
      "Changes to manager cannot be made on another date.",
    );
  });
});
