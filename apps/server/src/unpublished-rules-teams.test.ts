// SPDX-License-Identifier: Apache-2.0

// Integration tests for publishing private changes to feature teams: each is checked by the rules a
// fresh change goes through, against the data as it is now, and refused with the reason a fresh
// change gets, naming the team.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, unique } from "./test-app.ts";
import { readToday } from "./data/settings.ts";
import {
  approved,
  change,
  changed,
  closeFeatureTeamTests,
  editor,
  liveTeam,
  memberships,
  person,
  send,
  startFeatureTeamTests,
  test,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

describe("publishing a private change to a feature team", () => {
  it("is refused for a name another team has taken since", async () => {
    // Given the editor's private rename of one team, and another editor's rename of another team
    // to the same name, published since
    const name = unique("Fictional Taken");
    const [mine, theirs] = [await liveTeam(), await liveTeam()];
    const renamed = await change(mine, { name }, editor, { publish: false });
    expect(renamed.statusCode, renamed.body).toBe(200);
    const other = await test.signedIn("workforce-administrator");
    await changed(theirs, { name }, other);

    const response = await send(editor, "POST", "/api/unpublished/publish");

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toBe(
      `The feature team ${name}: Another feature team has that name`,
    );
    await send(editor, "POST", "/api/unpublished/discard");
  });

  it.each([
    ["today", undefined],
    ["from a later day", "2099-03-01"],
  ])("%s keeps the day someone approved since joins", async (_, from) => {
    // Given a published draft adding someone from a later day, and another editor's private change
    // adding someone else
    const [joining, mine] = [await person(), await person()];
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [joining], from: "2099-02-01" });
    const other = await test.signedIn("workforce-administrator");
    await ok(
      await change(team, { add: [mine], from }, other, { publish: false }),
    );

    // When the draft is approved, then the private change is published and approved
    await approved(team);
    await ok(await send(other, "POST", "/api/unpublished/publish"));
    await approved(team);

    // Then each joins on their own day
    const joined = await memberships(team);
    expect(joined).toContainEqual({
      personId: joining,
      member: true,
      fromDate: "2099-02-01",
    });
    expect(joined).toContainEqual({
      personId: mine,
      member: true,
      fromDate: from ?? (await readToday(test.connection)),
    });
    expect(joined).toHaveLength(3);
  });
});
