// SPDX-License-Identifier: Apache-2.0

// Tests for changing a person's Position and Has reports from another day, against a migrated
// PostgreSQL server: planned for a later day, taken back, dated from an earlier day, and refused.

import { accessHistory, datedValues } from "@fathom/db";
import {
  changesNotBefore,
  dayInWords,
  type Field,
  named,
  type Person,
  startingRoles,
} from "@fathom/shared";
import { and, eq, isNotNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  errorOf,
  ok,
  otherTestPosition,
  personalReader,
  unique,
  testPosition,
} from "./test-app.ts";
import {
  approved,
  closeDayTests,
  cookie,
  startDayTests,
  test,
  today,
} from "./test-people-days.ts";

beforeAll(startDayTests);

afterAll(closeDayTests);

const later = "2026-09-01";
const earlier = "2026-03-02";

const person = () =>
  approvedPerson(test, cookie, approved, {
    positionId: testPosition,
    startDate: "2024-01-01",
  });

const change = (id: string, body: object, as = cookie) =>
  test.request(as, "PATCH", `/api/people/${id}`, body);

async function on(day: string | undefined, id: string) {
  const response = await test.request(
    cookie,
    "GET",
    day === undefined ? "/api/people" : `/api/people?on=${day}`,
  );
  expect(response.statusCode, response.body).toBe(200);
  return response
    .json<{ people: Person[] }>()
    .people.find((one) => one.id === id);
}

// The days a person's Position is kept from, after the first.
const positionDays = async (id: string) =>
  (
    await test.connection
      .select({ fromDate: datedValues.fromDate })
      .from(datedValues)
      .where(
        and(
          eq(datedValues.personId, id),
          eq(datedValues.builtIn, "positionId"),
          isNotNull(datedValues.fromDate),
        ),
      )
  ).map(({ fromDate }) => fromDate);

describe("a drafted change of Position from a later day", () => {
  it("is a draft from its day for a role that plans, and only of Next change before", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });

    expect((await on(later, id))?.positionId).toBe(otherTestPosition);
    expect((await on(later, id))?.draft?.changed).toContain("positionId");
    expect((await on("2026-08-31", id))?.draft?.changed).toEqual([
      "nextChange",
    ]);
  });

  it("is kept from readers who don't see planned values, in People and the change history", async () => {
    const id = await person();
    await change(id, {
      positionId: otherTestPosition,
      positionFrom: later,
      preferredName: "Fictional Renamed",
    });
    const reader = await test.signedIn(personalReader);

    const people = await test.request(reader.cookie, "GET", "/api/people");
    const history = await test.request(reader.cookie, "GET", "/api/changes");

    const shown = people
      .json<{ people: Person[] }>()
      .people.find((one) => one.id === id);
    expect(shown?.positionId).toBe(testPosition);
    expect(shown?.draft?.changed).toEqual(["preferredName"]);
    expect(history.body).not.toContain(later);
    const plannersHistory = await test.request(cookie, "GET", "/api/changes");
    expect(plannersHistory.body).toContain(later);
  });
});

describe("a coming Position and Has reports on today", () => {
  it("follows today's value once a plan is approved", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await change(id, { isManager: true, isManagerFrom: later });
    await approved(id);

    const shown = await on(undefined, id);

    expect(shown?.positionId).toBe(testPosition);
    expect(shown?.comingPositionId).toBe(otherTestPosition);
    expect(shown?.comingPositionFrom).toBe(later);
    expect(shown?.isManager).toBe(false);
    expect(shown?.comingIsManager).toBe(true);
    expect(shown?.comingIsManagerFrom).toBe(later);
  });

  it("shows a drafted plan as a change to the coming value, leaving today's", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });

    const shown = await on(undefined, id);

    expect(shown?.positionId).toBe(testPosition);
    expect(shown?.comingPositionId).toBe(otherTestPosition);
    expect(shown?.draft?.changed.toSorted()).toEqual([
      "comingPositionFrom",
      "comingPositionId",
      "nextChange",
    ]);
  });

  it("shows taking back an approved plan as no coming value in the draft", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);
    await change(id, { positionId: testPosition, positionFrom: later });

    const shown = await on(undefined, id);

    expect(shown?.comingPositionId).toBeUndefined();
    expect(shown?.draft?.live).toMatchObject({
      comingPositionId: otherTestPosition,
      comingPositionFrom: later,
    });
  });

  it("credits taking back an approved plan to who took it back", async () => {
    // Given a Position plan approved for a later day
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);

    // When the Position before it is chosen again on its day
    await change(id, { positionId: testPosition, positionFrom: later });

    // Then the draft names who made it, for the coming Position it changes
    const draft = (await on(undefined, id))?.draft;
    expect(draft?.madeAs).toBe(startingRoles["workforce-administrator"].name);
    expect(draft?.madeAt).toEqual(expect.any(String));
    expect(draft?.changedBy?.comingPositionId).toBe(draft?.madeBy);
    expect(draft?.editors).toEqual([draft?.madeBy]);
  });

  it("shows a plan after the coming one as its own value, so its draft stays", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);
    await change(id, { positionId: testPosition, positionFrom: "2026-12-01" });

    const shown = await on(undefined, id);

    expect(shown?.comingPositionId).toBe(testPosition);
    expect(shown?.comingPositionFrom).toBe("2026-12-01");
    expect((await on("2026-10-01", id))?.draft?.changed).toEqual([
      "nextChange",
    ]);
    expect(shown?.draft?.live).toMatchObject({
      comingPositionId: otherTestPosition,
      comingPositionFrom: later,
    });
  });

  it("is kept from readers who don't see planned values", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);
    const reader = await test.signedIn(personalReader);

    const response = await test.request(reader.cookie, "GET", "/api/people");

    const shown = response
      .json<{ people: Person[] }>()
      .people.find((one) => one.id === id);
    expect(shown).not.toHaveProperty("comingPositionId");
    expect(shown).not.toHaveProperty("comingPositionFrom");
  });
});

describe("a change of Position from another day", () => {
  it("is planned for a later day, in force from it once approved", async () => {
    const id = await person();
    const planned = await change(id, {
      positionId: otherTestPosition,
      positionFrom: later,
    });
    expect(planned.statusCode, planned.body).toBe(200);
    await approved(id);

    expect((await on(undefined, id))?.positionId).toBe(testPosition);
    expect((await on(later, id))?.positionId).toBe(otherTestPosition);
  });

  it("shows taking back an approved plan as a draft on its day", async () => {
    // Given a Position plan approved for a later day
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);

    // When the Position before it is chosen again on its day
    await change(id, { positionId: testPosition, positionFrom: later });

    // Then People on that day shows the Position chosen, drafted over the plan's
    const shown = await on(later, id);
    expect(shown?.positionId).toBe(testPosition);
    expect(shown?.draft?.live.positionId).toBe(otherTestPosition);
    expect(shown?.draft?.madeAs).toBe(
      startingRoles["workforce-administrator"].name,
    );
    // And the Org chart on that day draws the Position chosen as the draft's
    const chart = await test.request(
      cookie,
      "GET",
      `/api/org-chart?on=${later}`,
    );
    expect(chart.statusCode, chart.body).toBe(200);
    const card = chart
      .json<{
        people: {
          id: string;
          position: string;
          draft?: { position?: string };
        }[];
      }>()
      .people.find((one) => one.id === id);
    expect(card?.position).toBe("Fictional Lead");
    expect(card?.draft?.position).toBe("Fictional Engineer");
  });

  it("is taken back by choosing the Position before it on its day", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);
    await change(id, { positionId: testPosition, positionFrom: later });
    await approved(id);

    expect((await on(later, id))?.positionId).toBe(testPosition);
    expect(await positionDays(id)).toEqual([]);
  });

  it("takes effect today, keeping no day, when given today", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: today });

    expect((await on(undefined, id))?.draft?.changed).toEqual(["positionId"]);
  });

  it("withdraws a drafted plan when the value in force before it is chosen again on its day", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await change(id, { positionId: testPosition, positionFrom: later });

    expect((await on(undefined, id))?.draft).toBeUndefined();
  });

  it("drafts nothing when the Position in force is chosen from an earlier day", async () => {
    // Given someone whose Position has been in force since they started
    const id = await person();

    // When it is chosen again from an earlier day
    await change(id, { positionId: testPosition, positionFrom: earlier });

    // Then no draft is left, today or after that day
    expect((await on(undefined, id))?.draft).toBeUndefined();
    expect((await on(later, id))?.draft).toBeUndefined();
  });

  it("is dated from an earlier day", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: earlier });
    await approved(id);

    expect(await positionDays(id)).toEqual([earlier]);
    expect((await on(undefined, id))?.positionId).toBe(otherTestPosition);
  });

  it("names its day in the draft only to a role that sees past values", async () => {
    // Given a Position drafted from an earlier day, beside a new name
    const id = await person();
    await change(id, {
      positionId: otherTestPosition,
      positionFrom: earlier,
      preferredName: "Fictional Renamed",
    });

    // Then a role that sees past values is told the day it takes effect
    expect((await on(undefined, id))?.draft?.takesEffect).toEqual({
      positionId: earlier,
    });

    // And one that doesn't is told of neither the change nor its day
    const reader = await test.signedIn(
      personalReader.filter((permission) => permission !== "personal:view"),
    );
    const shown = (await test.request(reader.cookie, "GET", "/api/people"))
      .json<{ people: Person[] }>()
      .people.find((one) => one.id === id);
    expect(shown?.draft?.changed).toEqual(["preferredName"]);
    expect(shown?.draft?.takesEffect).toBeUndefined();
  });

  it("names no day of a column the role can't see", async () => {
    // Given a Confidential column that changes over time
    const { field: grade } = await ok<{ field: Field }>(
      await test.request(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Grade"),
        type: "text",
        visibility: "confidential",
        dated: true,
      }),
      201,
    );
    await test.approveLists();

    // And a draft changing it and Position from an earlier day
    const id = await person();
    await change(id, {
      positionId: otherTestPosition,
      positionFrom: earlier,
      texts: { [grade.id]: "Fictional G4" },
      valuesFrom: { [grade.id]: earlier },
    });

    // Then a role that sees past values but not Confidential data is told Position's day alone
    const reader = await test.signedIn(personalReader);
    const shown = (await test.request(reader.cookie, "GET", "/api/people"))
      .json<{ people: Person[] }>()
      .people.find((one) => one.id === id);
    expect(shown?.draft?.takesEffect).toEqual({ positionId: earlier });
  });

  it("is refused a day without its change, before the start, or to a role that may not plan", async () => {
    const id = await person();
    const alone = await change(id, { positionFrom: later });
    const beforeStart = await change(id, {
      positionId: otherTestPosition,
      positionFrom: "2023-06-01",
    });
    const leaving = await approvedPerson(test, cookie, approved, {
      positionId: testPosition,
      startDate: "2024-01-01",
      endDate: "2026-08-31",
    });
    const afterEnd = await change(leaving, {
      positionId: otherTestPosition,
      positionFrom: later,
    });
    expect(errorOf(afterEnd)).toBe(
      "Changes to this person cannot be made after Aug 31, 2026, their end date.",
    );
    const reader = await test.signedIn([
      "people:view",
      "people:edit",
      "personal:view",
      "personal:edit",
    ]);
    const unplanned = await change(
      id,
      { isManager: true, isManagerFrom: later },
      reader.cookie,
    );

    expect(
      [alone, beforeStart, unplanned].map((one) => one.statusCode),
    ).toEqual([400, 400, 400]);
    expect(errorOf(alone)).toBe("A day comes only with the change it dates.");
    expect(errorOf(unplanned)).toBe(
      `This role can't change ${named("Has reports")} on a later day.`,
    );
    const undating = await test.signedIn([
      "people:view",
      "people:edit",
      "personal:view",
    ]);
    const earlierChange = await change(
      id,
      { positionId: otherTestPosition, positionFrom: earlier },
      undating.cookie,
    );
    expect(errorOf(earlierChange)).toBe(
      `This role can't change ${named("Position")} on an earlier day.`,
    );
  });
});

describe("a view of planned values", () => {
  // Reads a path as a newly signed-in account of a role, refused nothing, and answers whether its
  // view of planned values was recorded.
  async function viewedReading(
    role: Parameters<typeof test.signedIn>[0],
    path: string,
  ) {
    const reader = await test.signedIn(role);
    const response = await test.request(reader.cookie, "GET", path);
    expect(response.statusCode, response.body).toBe(200);
    const views = await test.connection
      .select({ id: accessHistory.id })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, reader.id),
          eq(accessHistory.action, "planned-values-viewed"),
        ),
      );
    return views.length > 0;
  }

  // A planned change of Position, approved, for each reading below to find.
  async function plannedPosition() {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);
    return id;
  }

  it("is recorded for People today with a coming Position, a later day, the Org chart then, and a timeline", async () => {
    const id = await plannedPosition();

    expect(await viewedReading("workforce-administrator", "/api/people")).toBe(
      true,
    );
    expect(
      await viewedReading("workforce-administrator", `/api/people?on=${later}`),
    ).toBe(true);
    expect(
      await viewedReading(
        "workforce-administrator",
        `/api/org-chart?on=${later}`,
      ),
    ).toBe(true);
    expect(
      await viewedReading(
        "workforce-administrator",
        `/api/people/${id}/timeline`,
      ),
    ).toBe(true);
  });

  it("isn't recorded for readers who don't see planned values", async () => {
    const id = await plannedPosition();

    expect(await viewedReading(personalReader, "/api/people")).toBe(false);
    expect(
      await viewedReading(personalReader, `/api/people/${id}/timeline`),
    ).toBe(false);
  });
});

describe("a drafted Position from another day, after the reviews", () => {
  it("isn't drawn on today's Org chart, nor on People past a later approved plan", async () => {
    const id = await person();
    await change(id, {
      positionId: otherTestPosition,
      positionFrom: "2026-12-01",
    });
    await approved(id);
    await change(id, { positionId: otherTestPosition, positionFrom: later });

    const chart = await test.request(cookie, "GET", "/api/org-chart");
    expect(chart.statusCode, chart.body).toBe(200);
    const card = chart
      .json<{ people: { id: string; draft?: { position?: string } }[] }>()
      .people.find((one) => one.id === id);
    expect(card?.draft?.position).toBeUndefined();
    expect((await on("2027-01-04", id))?.draft).toBeUndefined();
  });

  it("is refused before the value in force today began, and for someone not yet added", async () => {
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: earlier });
    await approved(id);
    const beforeCurrent = await change(id, {
      positionId: testPosition,
      positionFrom: "2026-02-02",
    });
    expect(errorOf(beforeCurrent)).toBe(
      changesNotBefore(named("Position"), dayInWords(earlier)),
    );
    const added = await test.request(cookie, "POST", "/api/people", {
      people: [
        {
          preferredName: unique("Fictional Newcomer"),
          employeeId: unique("FN"),
          positionId: testPosition,
          startDate: "2024-01-01",
        },
      ],
    });
    const [newcomer = ""] = added.json<{ ids: string[] }>().ids;
    const dated = await change(newcomer, {
      positionId: otherTestPosition,
      positionFrom: later,
    });
    expect(errorOf(dated)).toBe(
      "Changes to someone not yet added take effect on their start date.",
    );
  });
});
