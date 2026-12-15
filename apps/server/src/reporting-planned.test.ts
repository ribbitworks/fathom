// SPDX-License-Identifier: Apache-2.0

// Tests for changes of manager planned for a later day, against a migrated PostgreSQL server: who may
// plan them, the days refused, a plan replaced on its day, and readers who don't see them.

import {
  type ChangeHistory,
  defaultClasses,
  type Person,
  plansReorganizations,
  type Role,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  errorOf,
  personalReader,
  testPosition,
  unique,
} from "./test-app.ts";
import {
  approved,
  closeDayTests,
  cookie,
  startDayTests,
  test,
} from "./test-people-days.ts";

beforeAll(startDayTests);

afterAll(closeDayTests);

const later = "2026-09-01";

const person = (details: object = {}) =>
  approvedPerson(test, cookie, approved, { isManager: true, ...details });

const change = (id: string, body: object, as = cookie) =>
  test.request(as, "PATCH", `/api/people/${id}`, body);

async function peopleOn(day: string | undefined, as = cookie) {
  const response = await test.request(
    as,
    "GET",
    day === undefined ? "/api/people" : `/api/people?on=${day}`,
  );
  expect(response.statusCode, response.body).toBe(200);
  return new Map(
    response.json<{ people: Person[] }>().people.map((one) => [one.id, one]),
  );
}

// Whether the change history the reader is shown holds a line from the later day.
async function plannedIn(as: string) {
  const response = await test.request(as, "GET", "/api/changes");
  expect(response.statusCode, response.body).toBe(200);
  return response
    .json<ChangeHistory>()
    .entries.flatMap(({ records }) => records)
    .some(({ fields }) =>
      fields.some(
        ({ field, newValue }) => field === "managerFrom" && newValue === later,
      ),
    );
}

// Someone reporting to one manager since 2024, with another manager to plan a move to.
async function report(details: object = {}) {
  const first = await person();
  const second = await person();
  const id = await person({ isManager: false, ...details });
  expect(
    (await change(id, { managerId: first, managerFrom: "2024-01-01" }))
      .statusCode,
  ).toBe(200);
  await approved(id);
  return { first, second, id };
}

describe("a change of manager planned for a later day", () => {
  it("is drafted by those who may plan, approved, and in force from its day", async () => {
    // Given someone planned to move to another manager from a later day
    const { first, second, id } = await report();
    const planned = await change(id, { managerId: second, managerFrom: later });
    expect(planned.statusCode, planned.body).toBe(200);

    // When it's approved
    await approved(id);

    // Then they report to their manager now until that day, and to the other from it
    expect((await peopleOn(undefined)).get(id)?.manager?.id).toBe(first);
    expect((await peopleOn(later)).get(id)?.manager?.id).toBe(second);
  });

  it("takes the place of a plan for the same day", async () => {
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);

    const replaced = await change(id, { managerId: first, managerFrom: later });
    expect(replaced.statusCode, replaced.body).toBe(200);
    await approved(id);

    expect((await peopleOn(later)).get(id)?.manager?.id).toBe(first);
  });

  it("withdraws a drafted taking back when the plan's manager is chosen again on its day", async () => {
    // Given an approved plan, and its taking back drafted
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    await change(id, { managerId: first, managerFrom: later });
    expect((await peopleOn(undefined)).get(id)?.draft).toBeDefined();

    // When the plan's manager is chosen again on its day
    const again = await change(id, { managerId: second, managerFrom: later });

    // Then no draft is left, and the plan stands
    expect(again.statusCode, again.body).toBe(200);
    expect((await peopleOn(undefined)).get(id)?.draft).toBeUndefined();
    expect((await peopleOn(later)).get(id)?.manager?.id).toBe(second);
  });

  it("credits a taking back on its day to its editor, for the manager it works out too", async () => {
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    await change(id, { managerId: first, managerFrom: later });

    const draft = (await peopleOn(later)).get(id)?.draft;

    expect(draft?.changed).toContain("managerId");
    expect(draft?.changedBy?.managerId).not.toBeNull();
    expect(draft?.changedBy?.managerId).toBe(draft?.changedBy?.managerFrom);
  });

  it("is refused to a role that may not plan, and after the person leaves", async () => {
    const { second, id } = await report({ endDate: "2026-08-31" });

    // A role that changes Confidential data but not past managers
    const changer = await test.signedIn([
      "people:view",
      "people:edit",
      "personal:view",
      "confidential:view",
      "confidential:edit",
    ]);
    const unplanned = await change(
      id,
      { managerId: second, managerFrom: "2026-07-01" },
      changer.cookie,
    );
    expect(unplanned.statusCode).toBe(400);
    expect(errorOf(unplanned)).toBe(
      "This role can't plan a change of manager on a later day.",
    );

    const afterLeaving = await change(id, {
      managerId: second,
      managerFrom: later,
    });
    expect(afterLeaving.statusCode).toBe(400);
    expect(errorOf(afterLeaving)).toBe(
      "Changes to this person cannot be made after Aug 31, 2026, their end date.",
    );
  });

  it("is refused to a role that doesn't change Confidential data", async () => {
    const { second, id } = await report();
    const changer = await test.signedIn([
      "people:view",
      "people:edit",
      "personal:view",
      "personal:edit",
    ]);
    const response = await change(
      id,
      { managerId: second, managerFrom: "2026-07-01" },
      changer.cookie,
    );
    expect(response.statusCode).toBe(403);
  });

  it("is kept from readers who don't see Confidential data, in People and the change history", async () => {
    // Given a plan drafted, waiting for approval
    const { id } = await report();
    const { second } = await report();
    await change(id, { managerId: second, managerFrom: later });

    // Then a reader who sees Personal data sees no draft, and no change from that day
    const reader = await test.signedIn(personalReader);
    expect((await peopleOn(undefined, reader.cookie)).get(id)?.draft).toBe(
      undefined,
    );
    expect(await plannedIn(reader.cookie)).toBe(false);

    // And a reader who sees Confidential data sees it in the history
    const seer = await test.signedIn("engineering-manager");
    expect(await plannedIn(seer.cookie)).toBe(true);
  });

  it("is left out of a person drafted to be added with one, for readers who don't see it", async () => {
    const manager = await person();
    const response = await test.request(cookie, "POST", "/api/people", {
      people: [
        {
          preferredName: unique("Fictional Newcomer"),
          employeeId: unique("FN"),
          positionId: testPosition,
          startDate: "2024-01-01",
          managerId: manager,
          managerFrom: later,
        },
      ],
    });
    expect(response.statusCode, response.body).toBe(201);
    const [id = ""] = response.json<{ ids: string[] }>().ids;

    const reader = await test.signedIn(personalReader);
    const shown = (await peopleOn(undefined, reader.cookie)).get(id);
    expect(shown).toBeDefined();
    expect(shown?.manager).toBeNull();
    expect(shown?.managerFrom).toBeFalsy();
  });

  it("is kept when an editor who may not plan changes something else", async () => {
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    const editor = await test.signedIn([
      "people:view",
      "people:edit",
      "personal:view",
      "personal:edit",
    ]);

    const renamed = await change(
      id,
      { preferredName: unique("Fictional Renamed") },
      editor.cookie,
    );

    expect(renamed.statusCode, renamed.body).toBe(200);
    await approved(id);
    expect((await peopleOn(later)).get(id)?.manager?.id).toBe(second);
  });

  it("is approved by the Project Manager, who approves people and sees Confidential data", async () => {
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    const approver = await test.signedIn("project-manager");

    const response = await test.request(
      approver.cookie,
      "POST",
      "/api/drafts/approval",
      { people: [id] },
    );

    expect(response.statusCode, response.body).toBe(200);
  });
});

// Whether a starting role may plan, as the shared rule and its right to change people say, with the
// permissions its own imply.
const mayPlan = (role: Role) => {
  // The role is always one of the starting roles.
  // eslint-disable-next-line security/detect-object-injection
  const permissions = withImplied(startingRoles[role].permissions);
  return (
    plansReorganizations({ permissions, dataClasses: defaultClasses }) &&
    permissions.includes("people:edit")
  );
};

describe("who may plan a change of manager", () => {
  it.each(Object.keys(startingRoles) as Role[])(
    "is drafted by %s only if it changes past managers and future reorganizations",
    async (role) => {
      const { second, id } = await report();
      const as = await test.signedIn(role);

      const response = await change(
        id,
        { managerId: second, managerFrom: later },
        as.cookie,
      );

      expect(response.statusCode === 200).toBe(mayPlan(role));
    },
  );

  it("is a right the Engineering Director and the Workforce Administrator hold", () => {
    expect(
      (Object.keys(startingRoles) as Role[]).filter((role) => mayPlan(role)),
    ).toEqual(["engineering-director", "workforce-administrator"]);
  });
});
