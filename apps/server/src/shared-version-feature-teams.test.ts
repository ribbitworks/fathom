// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a feature team sends beside the published draft it
// stands over.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ok, unique } from "./test-app.ts";
import {
  change,
  changed,
  closeFeatureTeamTests,
  liveTeam,
  person,
  send,
  startFeatureTeamTests,
  teamSeen,
  test,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

describe("a private change to a feature team over a published draft", () => {
  it("shows another's submitted rename under a private change setting the name back to live", async () => {
    // Given the editor's submitted rename of a live team
    const name = unique("Fictional Feature Team");
    const id = await liveTeam({ name });
    const renamed = unique("Fictional Renamed Team");
    await changed(id, { name: renamed });

    // When another puts the name back as it is live and gives the team a lead, privately
    const other = await test.signedIn("workforce-administrator");
    const lead = await person();
    await ok(
      await change(id, { name, leadId: lead }, other, { publish: false }),
    );

    // Then the submitted rename still comes beside the private change
    const shared = (await teamSeen(id, other))?.draft?.shared;
    expect([shared?.changed, shared?.fields]).toEqual([
      expect.arrayContaining(["name", "leadId"]),
      expect.objectContaining({ name: renamed }),
    ]);
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it("shows a submitted rename to a reader whose private change holds only a lead they can't see", async () => {
    // Given a submitted rename of a live team giving it a lead who has not started, and an editor
    // who doesn't see Personal details
    const name = unique("Fictional Feature Team");
    const id = await liveTeam({ name });
    const renamed = unique("Fictional Renamed Team");
    const starting = await person({ startDate: "2099-01-01" });
    await changed(id, { name: renamed, leadId: starting });
    const other = await test.signedIn(["people:edit", "feature-teams:edit"]);

    // When that editor puts the name back as it is live, privately
    await ok(await change(id, { name }, other, { publish: false }));

    // Then the submitted rename still comes beside the private change, and the lead doesn't
    expect((await teamSeen(id, other))?.draft).toMatchObject({
      changed: [],
      shared: { changed: ["name"], fields: { name: renamed } },
    });
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });
});
