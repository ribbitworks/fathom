// SPDX-License-Identifier: Apache-2.0

// Tests for what the change history calls a planned hire, or a feature team, that another record's
// change names, as drafted and as approved.

import { listItems, lists } from "@fathom/db";
import type { ChangeHistory, Permission } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { actorFor, actorWith } from "./access.ts";
import { nameHires, readFacts } from "./data/history-names.ts";
import { ok, type User } from "./test-app.ts";
import {
  changed,
  closeFeatureTeamTests,
  editor,
  liveTeam,
  planner,
  plannedHire,
  send,
  startFeatureTeamTests,
  test,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);
afterAll(closeFeatureTeamTests);

const historyFor = async (who: User) =>
  JSON.stringify(
    await ok<ChangeHistory>(await send(who, "GET", "/api/changes")),
  );

it("calls a hire by its drafted name only to a role that sees the hiring plan", async () => {
  // Given a hire leading a team in its draft, then a new name drafted for the hire
  const hire = await plannedHire({ name: "Fictional Berth Planner" });
  await changed(await liveTeam(), { leadId: hire });
  await ok(
    await send(editor, "PATCH", `/api/planned-hires/${hire}`, {
      name: "Fictional Harbour Chief",
    }),
  );

  // Then only a role that sees the hiring plan is told the new name
  expect(await historyFor(editor)).toContain("Fictional Harbour Chief");
  const seen = await historyFor(planner);
  expect(seen).toContain("Fictional Berth Planner");
  expect(seen).not.toContain("Fictional Harbour Chief");
});

const reads: Permission[] = ["people:view", "features:view", "plan:view"];

it.each([
  ["neither", reads, "approved", "approved"],
  [
    "feature teams",
    [...reads, "feature-teams:view"] as Permission[],
    "approved",
    "drafted",
  ],
  [
    "the hiring plan",
    [...reads, "hiring-plan:view", "confidential:view"] as Permission[],
    "drafted",
    "approved",
  ],
])(
  "names records by their drafts to a role that sees %s",
  async (_, permissions, hireNamed, teamNamed) => {
    // Given a hire and a team, approved, each with a new name drafted
    const hire = await plannedHire({ name: "Fictional hire, approved" });
    const team = await liveTeam({
      name: `Fictional team, approved ${hire.slice(0, 8)}`,
    });
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${hire}`, {
        name: "Fictional hire, drafted",
      }),
    );
    await changed(team, {
      name: `Fictional team, drafted ${hire.slice(0, 8)}`,
    });

    // Then each is named by its draft only to a role that sees its drafts
    const { names } = await readFacts(
      test.connection,
      actorWith(
        { id: planner.id, name: "Fictional Reader", email: "r@example.test" },
        permissions,
      ),
      [hire, team],
    );
    expect(names.get(hire)).toBe(`Fictional hire, ${hireNamed}`);
    expect(names.get(team)).toBe(
      `Fictional team, ${teamNamed} ${hire.slice(0, 8)}`,
    );
  },
);

it("names a hire by its position as approved, though a new label is drafted for a position never renamed", async () => {
  // Given a position Fathom started with, its label never changed, and a hire in it
  const listId = String(
    (
      await test.connection
        .select({ id: lists.id })
        .from(lists)
        .where(eq(lists.builtIn, "positions"))
    )[0]?.id,
  );
  const [seeded] = await test.connection
    .insert(listItems)
    .values({ listId, label: "Fictional Harbour Pilot" })
    .returning({ id: listItems.id });
  const position = String(seeded?.id);
  const hire = await plannedHire({ name: null, positionId: position });

  // When a new label is drafted for the position
  const configurer = await test.signedIn("workforce-administrator");
  await ok(
    await send(configurer, "PUT", `/api/lists/${listId}/choices/${position}`, {
      label: "Fictional Harbour Master",
    }),
  );

  // Then the hire is named by the position's label as approved, and by its draft only as drafted
  const reader = actorFor(
    { id: configurer.id, name: "Fictional Reader", email: "r@example.test" },
    "workforce-administrator",
  );
  const facts = await readFacts(test.connection, reader, [position]);
  await nameHires(test.connection, reader, [hire], facts);
  expect(facts.approvedNames.get(hire)).toContain("Fictional Harbour Pilot");
  expect(facts.names.get(hire)).toContain("Fictional Harbour Master");
});
