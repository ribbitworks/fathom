// SPDX-License-Identifier: Apache-2.0

// Integration tests for the rows feature team saves answer with, against a migrated PostgreSQL
// server: every team a save changed, as the table now shows it, the teams it no longer shows named
// as gone, and a view of Personal details recorded as the teams it sends show one.

import type { SavedFeatureTeams } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ok, unique } from "./test-app.ts";
import {
  accessRecords,
  approved,
  changed,
  closeFeatureTeamTests,
  drafted,
  editor,
  liveTeam,
  person,
  rejectedWhereItStands,
  send,
  startFeatureTeamTests,
  teamsSeen,
  test,
} from "./test-feature-teams.ts";
import {
  answeredFrom,
  idsOf,
  sorted,
  unpublishedSaves,
} from "./test-saved-rows.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

const save = unpublishedSaves(send, () => editor);

const answered = answeredFrom(() => teamsSeen());

// A team drafted to be added, unpublished.
const added = async () => (await drafted({}, editor, { publish: false })).id;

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

  it("answers changing someone's teams in no way with no rows", async () => {
    // Given a team someone isn't on
    const id = await added();
    const member = await person();

    // When they leave it, then nothing is saved or answered
    const answer = await answered(() =>
      save("PATCH", `/api/feature-teams/members/${member}`, { remove: [id] }),
    );
    expect(answer).toEqual({
      changeSetId: null,
      rows: { changed: [], gone: [] },
    });
  });

  it("answers discarding a live team's draft with its row as it is live", async () => {
    // Given a live team with a draft renaming it
    const id = await liveTeam();
    await ok(
      await save("PATCH", `/api/feature-teams/${id}`, {
        name: unique("Fictional Draft"),
      }),
    );

    // When the draft is discarded, then the answer holds its row without it
    const answer = await answered(() =>
      save("DELETE", `/api/feature-teams/${id}/draft`),
    );
    expect(idsOf(answer)).toEqual([id]);
    expect(answer.rows.changed[0]?.draft).toBeUndefined();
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

  it("answers sending a rejected draft again with its row", async () => {
    // Given a team whose draft was rejected
    const { id } = await drafted();
    await rejectedWhereItStands(id);

    // When it is sent for approval again, then the answer holds its row
    const answer = await answered(() =>
      save("DELETE", `/api/feature-teams/${id}/draft/rejection`),
    );
    expect(idsOf(answer)).toEqual([id]);
  });
});

describe("the views feature team saves record", () => {
  // A published team, and someone added to it by a fresh account in the role given, from the day
  // given or from today.
  async function joined(
    role: "workforce-administrator" | "feature-lead",
    from?: string,
  ) {
    const { id } = await drafted();
    const member = await person();
    const reader = await test.signedIn(role);
    await ok(
      await save(
        "PATCH",
        `/api/feature-teams/${id}`,
        { add: [member], ...(from === undefined ? {} : { from }) },
        reader,
      ),
    );
    return reader;
  }

  it("records a view of Personal details for a change showing its days, as reading the table does", async () => {
    // When a Workforce Administrator, who hasn't read the table today, adds someone from a day
    const reader = await joined("workforce-administrator", "2025-02-03");

    // Then the view is recorded
    expect(await accessRecords("personal-viewed", reader.id)).toHaveLength(1);
  });

  it("records no view from a team the answer doesn't send", async () => {
    // Given a team that has disbanded, and another
    const member = await person();
    const disbanded = await liveTeam({ members: [member], from: "2025-01-15" });
    await changed(disbanded, { remove: [member], from: "2025-03-15" });
    await approved(disbanded);
    const id = await liveTeam();

    // When an Engineering Director, who sees when a team disbands, renames the other
    const reader = await test.signedIn("engineering-director");
    await ok(
      await save(
        "PATCH",
        `/api/feature-teams/${id}`,
        { name: unique("Fictional Renamed") },
        reader,
      ),
    );

    // Then no view is recorded
    expect(await accessRecords("personal-viewed", reader.id)).toEqual([]);
  });

  it("records no view for a change showing no days", async () => {
    // When a Feature Lead, who can't give a day, adds someone
    const reader = await joined("feature-lead");

    // Then no view is recorded
    expect(await accessRecords("personal-viewed", reader.id)).toEqual([]);
  });
});
