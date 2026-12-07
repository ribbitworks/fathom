// SPDX-License-Identifier: Apache-2.0

// Tests for People's Next change against a migrated PostgreSQL server: the next day a person's
// timeline changes after the day shown, approved and drafted, sent only to readers who see planned
// values.

import { accessHistory, lists } from "@fathom/db";
import { nextChangeDay, type Person, type Timeline } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  approvedPerson,
  generalApprover,
  moveClass,
  otherTestPosition,
  personalReader,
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
const latest = "2026-11-01";

const person = (details: object = {}) =>
  approvedPerson(test, cookie, approved, { isManager: true, ...details });

const change = (id: string, body: object) =>
  test.request(cookie, "PATCH", `/api/people/${id}`, body);

async function shownOn(query = "", as = cookie): Promise<Map<string, Person>> {
  const response = await test.request(as, "GET", `/api/people${query}`);
  expect(response.statusCode, response.body).toBe(200);
  return new Map(
    response.json<{ people: Person[] }>().people.map((one) => [one.id, one]),
  );
}

// Someone reporting to one manager since 2024, with another manager to plan a move to.
async function report() {
  const first = await person();
  const second = await person();
  const id = await person({ isManager: false });
  await change(id, { managerId: first, managerFrom: "2024-01-01" });
  await approved(id);
  return { first, second, id };
}

async function timelineNext(id: string): Promise<string | undefined> {
  const response = await test.request(
    cookie,
    "GET",
    `/api/people/${id}/timeline`,
  );
  expect(response.statusCode, response.body).toBe(200);
  const { days } = response.json<Timeline>();
  return nextChangeDay(days, today)?.day;
}

describe("People's Next change", () => {
  it("is the next day the person's timeline changes, counted from the day shown", async () => {
    // Given a move approved for a later day and an end after it
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    await change(id, { endDate: latest });
    await approved(id);

    // When People is read today, on the move's day and after the end
    const today = (await shownOn()).get(id);
    const onMove = (await shownOn(`?on=${later}`)).get(id);

    // Then each reads the next day after the one shown
    expect(today?.nextChange).toBe(later);
    expect(onMove?.nextChange).toBe(latest);
  });

  it("reads each person's own timeline when People reads many at once", async () => {
    // Given a report moving between two managers, and another leaving a third manager later
    const { first, second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    const third = await report();
    await change(third.id, { managerId: third.second, managerFrom: latest });
    await approved(third.id);

    // When People reads them all at once
    const shown = await shownOn();

    // Then each one's Next change is the one their own timeline gives
    for (const one of [
      first,
      second,
      id,
      third.first,
      third.second,
      third.id,
    ]) {
      expect(shown.get(one)?.nextChange ?? undefined).toBe(
        await timelineNext(one),
      );
    }
    expect(shown.get(first)?.nextChange).toBe(later);
    expect(shown.get(third.first)?.nextChange).toBe(latest);
  });

  it("is empty for someone with nothing planned", async () => {
    const id = await person();

    expect((await shownOn()).get(id)?.nextChange).toBeNull();
  });

  it("follows a draft, with the approved day live and credited to who drafted it", async () => {
    // Given a move only drafted
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });

    // When People is read
    const shown = (await shownOn()).get(id);

    // Then the drafted day shows, changed from none, by whoever drafted the move
    expect(shown?.nextChange).toBe(later);
    expect(shown?.draft?.changed).toContain("nextChange");
    expect(shown?.draft?.live.nextChange).toBeNull();
    expect(shown?.draft?.changedBy?.nextChange).not.toBeNull();
    expect(shown?.draft?.changedBy?.nextChange).toBe(
      shown?.draft?.changedBy?.comingManagerId,
    );
    expect(shown?.nextChangeDrafted).toMatchObject({
      day: later,
      change: { field: "manager", draft: { state: "waiting" } },
    });
  });

  it("moves later with a drafted day moved later, and to none with one taken back", async () => {
    // Given an end approved for a later day
    const id = await person();
    await change(id, { endDate: later });
    await approved(id);

    // When the end is drafted for a day after it, then taken back
    await change(id, { endDate: latest });
    const moved = (await shownOn()).get(id);
    await change(id, { endDate: null });
    const cleared = (await shownOn()).get(id);

    // Then each shows its own day, credited to whoever drafted it, with the approved one live
    expect(moved?.nextChange).toBe(latest);
    expect(moved?.draft?.live.nextChange).toBe(later);
    expect(moved?.draft?.changedBy?.nextChange).toBe(
      moved?.draft?.changedBy?.endDate,
    );
    expect(cleared?.nextChange).toBeNull();
    expect(cleared?.draft?.changed).toContain("nextChange");
    expect(cleared?.draft?.live.nextChange).toBe(later);
  });

  it("isn't changed by a draft that leaves its day", async () => {
    // Given a move approved, and a later end drafted after it
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    await change(id, { endDate: latest });

    // When People is read
    const shown = (await shownOn()).get(id);

    // Then the draft leaves Next change as it was
    expect(shown?.nextChange).toBe(later);
    expect(shown?.draft?.changed).not.toContain("nextChange");
    expect(shown).not.toHaveProperty("nextChangeDrafted");
  });

  it("is recorded as planned values viewed when its day is a planned position's", async () => {
    // Given a position change approved for a later day
    const id = await person({ isManager: false });
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    await approved(id);
    const reader = await test.signedIn("engineering-director");

    // When People is read on an earlier day, where nothing else reveals planned values
    const shown = (await shownOn("?on=2026-06-01", reader.cookie)).get(id);

    // Then its Next change is the planned day, and reading it is recorded
    expect(shown?.nextChange).toBe(later);
    const viewed = await test.connection
      .select({ id: accessHistory.id })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, reader.id),
          eq(accessHistory.action, "planned-values-viewed"),
        ),
      );
    expect(viewed).not.toEqual([]);
  });

  it("is the next change a reader's classes show, passing over one they hide", async () => {
    // Given a planned move, which Future reorganizations keeps, and a later end
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    await change(id, { endDate: latest });
    await approved(id);
    await moveClass(test, "/api/data-classes/plannedValues", "personal");
    try {
      // When a reader who sees planned values but not future reorganizations reads People
      const reader = await test.signedIn(personalReader);
      const shown = (await shownOn("", reader.cookie)).get(id);

      // Then their Next change is the end
      expect(shown?.nextChange).toBe(latest);
    } finally {
      await moveClass(test, "/api/data-classes/plannedValues", "confidential");
    }
  });

  it("passes over a drafted Position from a list the reader doesn't see", async () => {
    // Given an end approved, and a position change drafted before it
    const id = await person({ isManager: false });
    await change(id, { endDate: latest });
    await approved(id);
    await change(id, { positionId: otherTestPosition, positionFrom: later });
    const [positions] = await test.connection
      .select({ id: lists.id })
      .from(lists)
      .where(eq(lists.builtIn, "positions"));
    const url = `/api/lists/${String(positions?.id)}/class`;
    const dates = ["startDate", "endDate"].map(
      (key) => `/api/data-classes/${key}`,
    );
    await moveClass(test, url, "personal");
    for (const date of dates) await moveClass(test, date, "general");
    try {
      // When a reader who sees drafts and dates, but not Personal data, reads People
      const reader = await test.signedIn(generalApprover);
      const shown = (await shownOn("", reader.cookie)).get(id);

      // Then the drafted position's day neither shows nor marks Next change drafted
      expect(shown?.nextChange).toBe(latest);
      expect(shown?.draft?.changed ?? []).not.toContain("nextChange");
      expect((await shownOn()).get(id)?.nextChange).toBe(later);
    } finally {
      await moveClass(test, url, "general");
      for (const date of dates) await moveClass(test, date, "personal");
    }
  });

  it("is kept from readers who don't see planned values, and their access isn't recorded", async () => {
    const { second, id } = await report();
    await change(id, { managerId: second, managerFrom: later });
    await approved(id);
    const reader = await test.signedIn("feature-lead");

    const shown = (await shownOn("", reader.cookie)).get(id);

    expect(shown).toBeDefined();
    expect(shown).not.toHaveProperty("nextChange");
    const viewed = await test.connection
      .select({ id: accessHistory.id })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, reader.id),
          eq(accessHistory.action, "planned-values-viewed"),
        ),
      );
    expect(viewed).toEqual([]);
  });
});
