// SPDX-License-Identifier: Apache-2.0

// Tests that a refusal to remove a People column names the column following it only to a role that
// sees that column, and that no other role is sent it, against a migrated PostgreSQL server.

import { named } from "@fathom/shared";
import type { Field, Permission, Role } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, startTestApp, type TestApp, unique } from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

// A role made to change People and its columns that sees only General details.
const generalEditor: readonly Permission[] = ["people:view", "people:edit"];

// A General Date column, and a Confidential calculated date working out from it, both approved.
async function followedByConfidential() {
  const { cookie } = await test.signedIn("workforce-administrator");
  const added = async (column: object) =>
    (
      await ok<{ field: Field }>(
        await test.request(cookie, "POST", "/api/people/columns", column),
        201,
      )
    ).field;
  const raised = await added({
    name: unique("Fictional Raised"),
    type: "date",
    visibility: "general",
  });
  const chaseBy = await added({
    name: unique("Fictional Chase by"),
    type: "calculated_date",
    visibility: "confidential",
    calculation: {
      start: { column: raised.id },
      add: { length: { amount: 2, unit: "wk" } },
    },
  });
  await test.approveLists();
  return { raised, chaseBy };
}

describe("removing a People column a Confidential calculated column works out from", () => {
  it.each<[string, Role | readonly Permission[], boolean]>([
    [
      "the Workforce Administrator, who sees Confidential",
      "workforce-administrator",
      true,
    ],
    ["a role seeing General details alone", generalEditor, false],
  ])(
    "is refused to %s, naming the column only if it sees it",
    async (_, role, sees) => {
      // Given a General column a Confidential calculated column works out from
      const { raised, chaseBy } = await followedByConfidential();

      // When the role removes the General column
      const { cookie } = await test.signedIn(role);
      const removed = await test.request(
        cookie,
        "DELETE",
        `/api/people/columns/${raised.id}`,
      );

      // Then it is refused, naming the follower only to a role that sees it
      expect(removed.statusCode, removed.body).toBe(409);
      expect(errorOf(removed)).toBe(
        sees
          ? `${named(chaseBy.name)} uses ${named(raised.name)}, so change or remove ${named(chaseBy.name)} first.`
          : `A column this role can't see uses ${named(raised.name)}, so ${named(raised.name)} can't be removed.`,
      );
    },
  );
});

describe("a People column a Confidential calculated column works out from", () => {
  it("is sent without its Confidential follower to a role seeing General details alone", async () => {
    // Given a General column a Confidential calculated column works out from
    const { raised, chaseBy } = await followedByConfidential();

    // When a role seeing General details alone reads People
    const { cookie } = await test.signedIn(generalEditor);
    const response = await test.request(cookie, "GET", "/api/people");
    const { fields } = await ok<{ fields: Field[] }>(response);

    // Then it has the column, and nowhere the follower, so nothing it shows can name the follower
    expect(fields.map(({ id }) => id)).toContain(raised.id);
    expect(response.body).not.toContain(chaseBy.id);
    expect(response.body).not.toContain(chaseBy.name);
  });
});
