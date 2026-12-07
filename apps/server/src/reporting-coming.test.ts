// SPDX-License-Identifier: Apache-2.0

// Tests for a person's coming manager on today's People, against a migrated PostgreSQL server: the
// first line planned for a later day, live and drafted, sent only to readers who see future
// reorganizations, and the views of planned reorganizations the access history records.

import { accessHistory } from "@fathom/db";
import { type Person, startingRoles } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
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

const change = (id: string, body: object) =>
  test.request(cookie, "PATCH", `/api/people/${id}`, body);

async function today(as = cookie): Promise<Map<string, Person>> {
  const response = await test.request(as, "GET", "/api/people");
  expect(response.statusCode, response.body).toBe(200);
  return new Map(
    response.json<{ people: Person[] }>().people.map((one) => [one.id, one]),
  );
}

// Someone reporting to one manager since 2024, with another manager to plan a move to.
async function report(details: object = {}) {
  const first = await person();
  const second = await person();
  const id = await person({ isManager: false, ...details });
  await change(id, { managerId: first, managerFrom: "2024-01-01" });
  await approved(id);
  return { first, second, id };
}

describe("a person's coming manager on today", () => {
  it("follows today's manager once a plan is approved", async () => {
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);

    const shown = (await today()).get(id);

    expect(shown?.manager?.id).toBe(first);
    expect(shown?.comingManager?.id).toBe(second);
    expect(shown?.comingFrom).toBe(later);
    expect(shown?.draft).toBeUndefined();
  });

  it("shows a drafted plan as a change to the coming manager, leaving today's", async () => {
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });

    const shown = (await today()).get(id);

    expect(shown?.manager?.id).toBe(first);
    expect(shown?.comingManager?.id).toBe(second);
    expect(shown?.draft?.changed.toSorted()).toEqual([
      "comingFrom",
      "comingManagerId",
      "nextChange",
    ]);
    expect(shown?.draft?.live).toMatchObject({
      comingManagerId: null,
      comingFrom: null,
    });
    expect(shown?.draft?.changedBy?.comingManagerId).not.toBeNull();
    expect(shown?.draft?.changedBy?.comingFrom).toBe(
      shown?.draft?.changedBy?.comingManagerId,
    );
  });

  it("shows taking back an approved plan as no coming manager in the draft", async () => {
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    await change(id, { managerId: first, managerFrom: later });

    const shown = (await today()).get(id);

    expect(shown?.comingManager).toBeUndefined();
    expect(shown?.draft?.live).toMatchObject({
      comingManagerId: second,
      comingFrom: later,
    });
  });

  it("credits taking back an approved plan to who took it back", async () => {
    // Given a plan approved to move to another manager on a later day
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);

    // When today's manager is chosen again on its day
    await change(id, { managerId: first, managerFrom: later });

    // Then the draft names who made it, for the coming manager it changes
    const draft = (await today()).get(id)?.draft;
    expect(draft?.madeAs).toBe(startingRoles["workforce-administrator"].name);
    expect(draft?.madeAt).toEqual(expect.any(String));
    expect(draft?.changedBy?.comingManagerId).toBe(draft?.madeBy);
    expect(draft?.editors).toEqual([draft?.madeBy]);
  });

  it("shows a plan after the coming one as its own line, so its draft stays", async () => {
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    await change(id, { managerId: first, managerFrom: "2026-12-01" });

    const shown = (await today()).get(id);

    expect(shown?.comingManager?.id).toBe(first);
    expect(shown?.comingFrom).toBe("2026-12-01");
    expect(shown?.draft?.live).toMatchObject({
      comingManagerId: second,
      comingFrom: later,
    });
  });

  it("names no manager for a plan to report to nobody, and leaves a person drafted to be added as drafted", async () => {
    const { id } = await report();
    await change(id, { managerId: null, managerFrom: later });
    const added = await test.request(cookie, "POST", "/api/people", {
      people: [
        {
          preferredName: unique("Coming Fictional"),
          employeeId: unique("CF"),
          positionId: testPosition,
          startDate: "2024-01-01",
        },
      ],
    });
    expect(added.statusCode, added.body).toBe(201);
    const [addedId] = added.json<{ ids: string[] }>().ids;

    const everyone = [...(await today()).values()];
    const shown = everyone.find((one) => one.id === id);

    expect(shown?.comingManager).toBeNull();
    expect(shown?.comingFrom).toBe(later);
    expect(everyone.find((one) => one.id === addedId)?.draft?.action).toBe(
      "created",
    );
  });

  it("is kept from readers who don't see future reorganizations", async () => {
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    const reader = await test.signedIn(personalReader);

    const shown = (await today(reader.cookie)).get(id);

    expect(shown).toBeDefined();
    expect(shown).not.toHaveProperty("comingManager");
    expect(shown).not.toHaveProperty("comingFrom");
  });
});

describe("a view of planned reorganizations", () => {
  // Whether the access history records the account viewing planned reorganizations.
  const viewed = async (actorId: string) =>
    (
      await test.connection
        .select({ id: accessHistory.id })
        .from(accessHistory)
        .where(
          and(
            eq(accessHistory.actorId, actorId),
            eq(accessHistory.action, "reorganizations-viewed"),
          ),
        )
    ).length > 0;

  // A plan approved, for each reading below to find.
  async function planned() {
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    return id;
  }

  // Reads a path as a newly signed-in account of a role, refused nothing, and answers whether its
  // view of planned reorganizations was recorded.
  async function viewedReading(
    role: Parameters<typeof test.signedIn>[0],
    path: string,
  ) {
    const reader = await test.signedIn(role);
    const response = await test.request(reader.cookie, "GET", path);
    expect(response.statusCode, response.body).toBe(200);
    return viewed(reader.id);
  }

  it("is recorded for People today with a coming manager, and on a later day", async () => {
    await planned();

    expect(await viewedReading("workforce-administrator", "/api/people")).toBe(
      true,
    );
    expect(
      await viewedReading("workforce-administrator", `/api/people?on=${later}`),
    ).toBe(true);
  });

  it("is recorded for a plan only drafted, shown as a change to the coming manager", async () => {
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });

    expect(await viewedReading("workforce-administrator", "/api/people")).toBe(
      true,
    );
  });

  it("is recorded for the Org chart on a later day, a timeline with a planned manager, and later months by manager", async () => {
    const id = await planned();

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
    expect(
      await viewedReading(
        "engineering-director",
        "/api/feature-teams/months?from=2026-06&to=2026-09",
      ),
    ).toBe(true);
  });

  it("isn't recorded for today's Org chart, which draws today's managers, or this month by manager", async () => {
    await planned();

    expect(
      await viewedReading("workforce-administrator", "/api/org-chart"),
    ).toBe(false);
    expect(
      await viewedReading(
        "engineering-director",
        "/api/feature-teams/months?from=2026-05&to=2026-06",
      ),
    ).toBe(false);
  });

  it("isn't recorded for readers who don't see future reorganizations", async () => {
    const id = await planned();

    expect(await viewedReading(personalReader, "/api/people")).toBe(false);
    expect(
      await viewedReading(personalReader, `/api/people/${id}/timeline`),
    ).toBe(false);
  });
});
