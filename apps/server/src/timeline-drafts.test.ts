// SPDX-License-Identifier: Apache-2.0

// Tests for a person's draft on their timeline, against a migrated PostgreSQL server: a drafted plan
// marked as its draft to readers who see its class, and recorded as viewed; a plan a draft takes
// back marked as removed; and an unpublished draft shown to its maker alone.

import { accessHistory } from "@fathom/db";
import type { Timeline, TimelineChange, TimelineField } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  otherTestPosition,
  personalReader,
  testPosition,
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
  approvedPerson(test, cookie, approved, {
    positionId: testPosition,
    startDate: "2024-01-01",
    ...details,
  });

const change = (id: string, body: object, publish = true) =>
  test.request(cookie, "PATCH", `/api/people/${id}`, body, { publish });

// A field's changes on a day of a person's timeline, as a reader sees it.
async function changesOn(
  id: string,
  field: TimelineField,
  day: string,
  as = cookie,
): Promise<TimelineChange[]> {
  const response = await test.request(as, "GET", `/api/people/${id}/timeline`);
  expect(response.statusCode, response.body).toBe(200);
  return (
    response
      .json<Timeline>()
      .days.find((held) => held.day === day)
      ?.changes.filter((change) => change.field === field) ?? []
  );
}

// Whether the access history records an account's view of a kind of plan.
const viewed = async (
  actorId: string,
  action: "reorganizations-viewed" | "planned-values-viewed",
) =>
  (
    await test.connection
      .select({ id: accessHistory.id })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, actorId),
          eq(accessHistory.action, action),
        ),
      )
  ).length > 0;

describe("a person's draft on their timeline", () => {
  it("shows a drafted Position on its day, marked as its draft and recorded as viewed, to readers who see planned values", async () => {
    // Given a Position drafted for a later day
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });

    // Then another reader who sees planned values is shown it as a waiting draft, and the view kept
    const reader = await test.signedIn("workforce-administrator");
    expect(await changesOn(id, "position", later, reader.cookie)).toMatchObject(
      [
        {
          value: { id: otherTestPosition },
          was: { id: testPosition },
          draft: { state: "waiting", unpublished: false },
        },
      ],
    );
    expect(await viewed(reader.id, "planned-values-viewed")).toBe(true);
    // And a reader who doesn't see planned values isn't shown it, nor is the view kept
    const other = await test.signedIn(personalReader);
    expect(await changesOn(id, "position", later, other.cookie)).toEqual([]);
    expect(await viewed(other.id, "planned-values-viewed")).toBe(false);
  });

  it("shows a drafted planned manager to readers who see future reorganizations, recorded as viewed", async () => {
    // Given someone reporting to one manager since they started, and another drafted for a later day
    const first = await person({ isManager: true });
    const manager = await person({ isManager: true });
    const id = await person();
    await change(id, { managerId: first, managerFrom: "2024-01-01" });
    await approved(id);
    await change(id, { managerId: manager, managerFrom: later });

    // Then a reader who sees future reorganizations is shown it as a draft, and the view kept
    const reader = await test.signedIn("workforce-administrator");
    expect(await changesOn(id, "manager", later, reader.cookie)).toMatchObject([
      { value: { id: manager }, draft: { state: "waiting" } },
    ]);
    expect(await viewed(reader.id, "reorganizations-viewed")).toBe(true);
    // And one who doesn't isn't shown it, nor is the view kept
    const other = await test.signedIn(personalReader);
    expect(await changesOn(id, "manager", later, other.cookie)).toEqual([]);
    expect(await viewed(other.id, "reorganizations-viewed")).toBe(false);
  });

  it("marks an approved plan that a draft takes back as removed by it", async () => {
    // Given an approved plan, and a draft choosing the Position before it again on its day
    const id = await person();
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);
    await change(id, { positionId: testPosition, positionFrom: later });

    // Then the plan stays on the timeline, marked as taken away by the draft
    expect(await changesOn(id, "position", later)).toMatchObject([
      {
        value: { id: otherTestPosition },
        draft: { state: "waiting", removed: true },
      },
    ]);
  });

  it("shows an unpublished draft to its maker alone, as unpublished", async () => {
    // Given a Position drafted for a later day and not published
    const id = await person();
    await change(
      id,
      { positionId: otherTestPosition, positionFrom: later },
      false,
    );

    // Then its maker sees it as their own unpublished change, and nobody else sees it
    expect(await changesOn(id, "position", later)).toMatchObject([
      { draft: { state: "waiting", unpublished: true } },
    ]);
    const other = await test.signedIn("workforce-administrator");
    expect(await changesOn(id, "position", later, other.cookie)).toEqual([]);
    await test.request(cookie, "POST", "/api/unpublished/discard");
  });

  it("leaves a timeline unmarked by a draft changing nothing it shows, or removing the person", async () => {
    const renamed = await person();
    await change(renamed, { preferredName: "Fictional Renamed" });
    const removed = await person();
    const removal = await test.request(
      cookie,
      "DELETE",
      `/api/people/${removed}`,
    );
    expect(removal.statusCode, removal.body).toBeLessThan(300);

    for (const id of [renamed, removed]) {
      const response = await test.request(
        cookie,
        "GET",
        `/api/people/${id}/timeline`,
      );
      expect(response.statusCode, response.body).toBe(200);
      expect(
        response
          .json<Timeline>()
          .days.flatMap(({ changes }) => changes)
          .some((change) => change.draft !== undefined),
      ).toBe(false);
    }
  });
});
