// SPDX-License-Identifier: Apache-2.0

// Integration tests for the rows feature team saves answer with, against a migrated PostgreSQL
// server: every team a save changed, as the table now shows it, the teams it no longer shows named
// as gone, and a view of Personal details recorded as reading the table records one.

import type { FeatureTeam, SavedFeatureTeams } from "@fathom/shared";
import { isDeepStrictEqual } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type InjectedResponse, ok, unique } from "./test-app.ts";
import {
  accessRecords,
  closeFeatureTeamTests,
  editor,
  person,
  send,
  startFeatureTeamTests,
  test,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

// Saves as the editor, or the account given, leaving the change unpublished, as the page does.
const save = (
  method: "PATCH" | "POST" | "DELETE",
  url: string,
  body?: object,
  who: { cookie: string } = editor,
) => send(who, method, url, body, { publish: false });

const tableNow = async (): Promise<FeatureTeam[]> =>
  (
    await ok<{ teams: FeatureTeam[] }>(
      await send(editor, "GET", "/api/feature-teams"),
    )
  ).teams;

const sorted = (ids: readonly string[]) => [...ids].sort();

// Makes the save given, and checks its answer against the table read before and after it: every
// team it changed or added is answered as the table now shows it, every team it took off is gone,
// and nothing else is gone.
async function answered<Answer extends SavedFeatureTeams>(
  saving: () => Promise<InjectedResponse>,
  status = 200,
): Promise<Answer> {
  const before = new Map((await tableNow()).map((team) => [team.id, team]));
  const answer = await ok<Answer>(await saving(), status);
  const after = await tableNow();
  const now = new Map(after.map((team) => [team.id, team]));
  const differing = after
    .filter((team) => !isDeepStrictEqual(team, before.get(team.id)))
    .map(({ id }) => id);
  expect(answer.rows.changed.map(({ id }) => id)).toEqual(
    expect.arrayContaining(differing),
  );
  for (const team of answer.rows.changed) {
    expect(team).toEqual(now.get(team.id));
  }
  const takenOff = [...before.keys()].filter((id) => !now.has(id));
  expect(sorted(answer.rows.gone)).toEqual(sorted(takenOff));
  return answer;
}

const idsOf = (answer: SavedFeatureTeams) =>
  sorted(answer.rows.changed.map(({ id }) => id));

const added = async () =>
  (
    await ok<{ id: string }>(
      await save("POST", "/api/feature-teams", {
        name: unique("Fictional Team"),
      }),
      201,
    )
  ).id;

describe("the rows feature team saves answer with", () => {
  it("answers adding a team with its row", async () => {
    // When a team is added, then the answer holds its row
    const answer = await answered<SavedFeatureTeams & { id: string }>(
      () =>
        save("POST", "/api/feature-teams", { name: unique("Fictional Team") }),
      201,
    );
    expect(idsOf(answer)).toEqual([answer.id]);
  });

  it("answers a change to a team with its row", async () => {
    // Given a team
    const id = await added();

    // When it is renamed, then the answer holds its row
    const answer = await answered(() =>
      save("PATCH", `/api/feature-teams/${id}`, {
        name: unique("Fictional Renamed"),
      }),
    );
    expect(idsOf(answer)).toEqual([id]);
  });

  it("answers changing someone's teams with the row of each team changed", async () => {
    // Given two teams and someone on neither
    const first = await added();
    const second = await added();
    const member = await person();

    // When they join both, then the answer holds both teams' rows
    const answer = await answered(() =>
      save("PATCH", `/api/feature-teams/members/${member}`, {
        add: [first, second],
      }),
    );
    expect(idsOf(answer)).toEqual(sorted([first, second]));
  });

  it("answers discarding a team only drafted to be added with it gone", async () => {
    // Given a team drafted to be added, unpublished
    const id = await added();

    // When its draft is discarded, then the answer names it as gone
    const answer = await answered(() =>
      save("DELETE", `/api/feature-teams/${id}/draft`),
    );
    expect(answer.rows).toEqual({ changed: [], gone: [id] });
  });

  it("records a view of Personal details as reading the table does", async () => {
    // Given a published team, someone to join it, and a Workforce Administrator who hasn't read the
    // table today
    const { id } = await ok<{ id: string }>(
      await send(editor, "POST", "/api/feature-teams", {
        name: unique("Fictional Team"),
      }),
      201,
    );
    const member = await person();
    const reader = await test.signedIn("workforce-administrator");

    // When they add the person from a day, which the team's draft shows
    await ok(
      await save(
        "PATCH",
        `/api/feature-teams/${id}`,
        { add: [member], from: "2025-02-03" },
        reader,
      ),
    );

    // Then the view is recorded, as reading the table records it
    expect(await accessRecords("personal-viewed", reader.id)).toHaveLength(1);
  });
});
