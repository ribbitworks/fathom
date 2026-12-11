// SPDX-License-Identifier: Apache-2.0

// Tests for a saved view keeping the day or month its page shows, against a PostgreSQL server of
// its own: which readers are sent the day, which days are refused, and a day kept through a change
// by someone not sent it.

import {
  type Permission,
  type Role,
  roleSchema,
  type SavedView,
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
const earlier = "2001-03-31";
const later = "2099-01-01";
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
    const bothDays = [earlier, later];
    const neither = [undefined, undefined];
    const expected: Partial<Record<Role, readonly (string | undefined)[]>> = {
      "team-member": neither,
      "product-manager": neither,
      "feature-lead": neither,
      "project-manager": bothDays,
      "engineering-manager": bothDays,
      "engineering-director": bothDays,
      "workforce-administrator": bothDays,
      executive: bothDays,
    };
    // When each role that reads People lists its views
    const sent: Partial<Record<Role, (string | undefined)[]>> = {};
    for (const role of roleSchema.options) {
      const { cookie } = await test.signedIn(role);
      const answer = await test.request(cookie, "GET", people.path);
      if (answer.statusCode !== 200) continue;
      // The role is always one of the starting roles, each named once.
      // eslint-disable-next-line security/detect-object-injection
      sent[role] = await Promise.all(
        kept.map(({ id }) => dayOf(people, cookie, id)),
      );
    }
    // Then each is sent both days or neither, as it sees people on other days
    expect(sent).toEqual(expected);
  });

  it("refuses a day its maker's role doesn't see people on", async () => {
    const { cookie } = await test.signedIn(pastDaysChanger);
    expect(
      [
        await people.save(cookie, "Past", { day: earlier }),
        await people.save(cookie, "Later", { day: later }),
      ].map(({ statusCode }) => statusCode),
    ).toEqual([201, 400]);
  });

  it("keeps the day of a view changed by someone not sent it", async () => {
    // Given a shared view kept on a later day, which the changer isn't sent
    const maker = await test.signedIn("engineering-director");
    const { id } = (
      await people.save(maker.cookie, "Reorganized", { day: later }, "shared")
    ).json<Saved>().view;
    const changer = await test.signedIn(pastDaysChanger);
    expect(await dayOf(people, changer.cookie, id)).toBeUndefined();

    // When they update it with a search, then rename it
    const changed = await people.change(changer.cookie, id, {
      definition: { search: "a" },
    });
    const renamed = await people.change(changer.cookie, id, {
      name: "Reorganized again",
    });

    // Then neither answer names the day, and its maker still sees it kept on its day
    expect(
      [changed, renamed].map((answer) => [
        answer.statusCode,
        answer.json<Saved>().view.definition.day,
      ]),
    ).toEqual([
      [200, undefined],
      [200, undefined],
    ]);
    expect(await dayOf(people, maker.cookie, id)).toBe(later);
  });

  it("refuses an update to a day its changer's role doesn't see people on", async () => {
    // Given a shared view with no day
    const maker = await test.signedIn("engineering-director");
    const { id } = (
      await people.save(maker.cookie, "Undated", { search: "a" }, "shared")
    ).json<Saved>().view;
    const changer = await test.signedIn(pastDaysChanger);

    // When someone who sees no later days updates it to a later day
    const changed = await people.change(changer.cookie, id, {
      definition: { day: later },
    });

    // Then it is refused, and the view keeps no day
    expect(changed.statusCode).toBe(400);
    expect(await dayOf(people, maker.cookie, id)).toBeUndefined();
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
