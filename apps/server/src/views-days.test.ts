// SPDX-License-Identifier: Apache-2.0

// Tests for a saved view keeping the day or month its page shows, against a PostgreSQL server of
// its own: which readers are sent the day, which days are refused, and a day kept through a change
// by someone not sent it.

import {
  daysSeenBy,
  dayIn,
  defaultClasses,
  defaultTimeZone,
  keptDaySent,
  type Permission,
  roleSchema,
  type SavedView,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  closeViewTests,
  onTable,
  type Saved,
  startViewTests,
  test,
} from "./test-saved-views.ts";

beforeAll(startViewTests);

afterAll(closeViewTests);

const people = onTable("people");
const capacity = onTable("capacity");
const features = onTable("features");
const earlier = "2001-03-31";
const later = "2099-01-01";
const month = "2099-03-01";
// Changes people, so may change shared views of People, and sees past days but not later ones.
const pastDaysChanger: Permission[] = [
  "people:view",
  "people:edit",
  "personal:view",
];

const dayOf = async (
  table: ReturnType<typeof onTable>,
  cookie: string,
  id: string,
) =>
  (
    (await table.list(cookie)).find((view) => view.id === id) as
      SavedView | undefined
  )?.definition.day;

describe("a saved view keeping its day", () => {
  it("sends each starting role a People view's day only where its role sees people then", async () => {
    // Given shared views of People kept on an earlier and a later day
    const maker = await test.signedIn("engineering-director");
    const kept = await Promise.all(
      [earlier, later].map(async (day) => ({
        day,
        id: (
          await people.save(maker.cookie, `Kept on ${day}`, { day }, "shared")
        ).json<Saved>().view.id,
      })),
    );
    const today = dayIn(defaultTimeZone);

    let readers = 0;
    for (const role of roleSchema.options) {
      const { cookie } = await test.signedIn(role);
      const answer = await test.request(cookie, "GET", people.path);
      if (answer.statusCode !== 200) continue;
      readers += 1;
      const sees = daysSeenBy({
        // The role is always one of the starting roles.
        // eslint-disable-next-line security/detect-object-injection
        permissions: withImplied(startingRoles[role].permissions),
        dataClasses: defaultClasses,
      });
      for (const { day, id } of kept) {
        // Then the day is sent only where the role sees people that day
        expect(await dayOf(people, cookie, id), `${role} ${day}`).toBe(
          keptDaySent("people", day, today, sees),
        );
      }
    }
    expect(readers).toBeGreaterThan(1);
  });

  it("refuses a day its maker's role doesn't see people on, and a day on a page showing none", async () => {
    const { cookie } = await test.signedIn(pastDaysChanger);
    expect(
      [
        await people.save(cookie, "Past", { day: earlier }),
        await people.save(cookie, "Later", { day: later }),
      ].map(({ statusCode }) => statusCode),
    ).toEqual([201, 400]);
    const director = await test.signedIn("engineering-director");
    expect(
      (await features.save(director.cookie, "Dated", { day: later }))
        .statusCode,
    ).toBe(400);
  });

  it("keeps a month on Capacity for every reader", async () => {
    const maker = await test.signedIn("engineering-director");
    const { id } = (
      await capacity.save(maker.cookie, "From March", { day: month }, "shared")
    ).json<Saved>().view;
    const reader = await test.signedIn("engineering-manager");
    expect(await dayOf(capacity, reader.cookie, id)).toBe(month);
  });

  it("keeps the day of a view changed by someone not sent it", async () => {
    // Given a shared view kept on a later day, which the changer isn't sent
    const maker = await test.signedIn("engineering-director");
    const { id } = (
      await people.save(maker.cookie, "Reorganized", { day: later }, "shared")
    ).json<Saved>().view;
    const changer = await test.signedIn(pastDaysChanger);
    expect(await dayOf(people, changer.cookie, id)).toBeUndefined();

    // When they update it with a search
    const changed = await people.change(changer.cookie, id, {
      definition: { search: "a" },
    });

    // Then its maker still sees it kept on its day
    expect(changed.statusCode).toBe(200);
    expect(await dayOf(people, maker.cookie, id)).toBe(later);
  });

  it("takes the day from a view changed without one by someone sent it", async () => {
    // Given a view kept on an earlier day, which its maker is sent
    const maker = await test.signedIn("engineering-director");
    const { id } = (
      await people.save(maker.cookie, "Earlier", { day: earlier })
    ).json<Saved>().view;

    // When they update it with no day
    const changed = await people.change(maker.cookie, id, {
      definition: { search: "a" },
    });

    // Then it keeps no day
    expect(changed.statusCode).toBe(200);
    expect(await dayOf(people, maker.cookie, id)).toBeUndefined();
  });
});
