// SPDX-License-Identifier: Apache-2.0

// Integration tests for what a private change to a feature team sends beside the published draft it
// stands over.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ok, unique } from "./test-app.ts";
import {
  change,
  changed,
  closeFeatureTeamTests,
  liveRow,
  liveTeam,
  onTeam,
  person,
  proposer,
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

  it.each([
    ["choice of another lead", true, false],
    ["choice of no lead, with a rename", true, true],
    ["choice of no lead, with a rename, where nobody leads", false, true],
  ])("names the submitted lead under a %s", async (_, isLed, renames) => {
    const id = await liveTeam({ leadId: isLed ? await person() : null });
    const preferredName = unique("Fictional Submitted Lead");
    const submitted = await person({ preferredName });
    await changed(id, { leadId: submitted });

    const mine = renames
      ? { leadId: null, name: unique("Fictional Renamed Team") }
      : { leadId: await person() };
    await ok(await change(id, mine, proposer, { publish: false }));

    const seen = await teamSeen(id, proposer);
    expect(seen?.draft?.shared).toMatchObject({
      changed: expect.arrayContaining(["leadId"]) as string[],
      fields: { leadId: submitted },
    });
    expect(seen?.names).toMatchObject({ [submitted]: preferredName });
    await ok(await send(proposer, "POST", "/api/unpublished/discard"));
  });

  describe("by a reader who isn't told of later changes of lead", () => {
    const later = "2099-02-01";

    // A live team whose later lead the editor submitted, and the Feature Lead's choice of another lead,
    // still to make.
    const ownLeadOverLater = async (renamed?: string) => {
      const [first, coming, chosen] = [
        await person(),
        await person(),
        await person(),
      ];
      const id = await liveTeam({ leadId: first });
      // On the team already, so the reader knows them by name.
      await onTeam(id, { personId: coming });
      await changed(id, { leadId: coming, from: later });
      if (renamed !== undefined) await changed(id, { name: renamed });
      const choose = async () => {
        await ok(
          await change(id, { leadId: chosen }, proposer, { publish: false }),
        );
      };
      return { id, first, coming, chosen, choose };
    };

    it("shows their own lead and the submitted rename, and not the later lead", async () => {
      const renamed = unique("Fictional Renamed Team");
      const { id, first, coming, chosen, choose } =
        await ownLeadOverLater(renamed);
      const submittedBy = (await teamSeen(id))?.draft?.madeBy;
      await choose();

      const answer = await send(proposer, "GET", "/api/feature-teams");
      expect(answer.body).not.toContain(later);
      const seen = await teamSeen(id, proposer);
      expect(JSON.stringify(seen?.draft)).not.toContain(coming);
      expect(seen).toMatchObject({
        leadId: chosen,
        draft: {
          live: { leadId: first },
          shared: {
            fields: { name: renamed, leadId: first },
            changedBy: { name: submittedBy },
          },
        },
      });
      // While whoever sees the days is still shown the later lead.
      expect((await teamSeen(id))?.draft).toMatchObject({ leadDay: later });
      await ok(await send(proposer, "POST", "/api/unpublished/discard"));
    });

    it("shows them their own submitted rename waiting, marked, and not the later lead", async () => {
      // Given a later lead submitted, and the Feature Lead's rename of the team, submitted too
      const { id, coming } = await ownLeadOverLater();
      const renamed = unique("Fictional Renamed Team");
      await changed(id, { name: renamed }, proposer);

      // Then they see their rename waiting, and nothing of the later lead
      const answer = await send(proposer, "GET", "/api/feature-teams");
      expect(answer.body).not.toContain(later);
      const seen = await teamSeen(id, proposer);
      expect(JSON.stringify(seen?.draft)).not.toContain(coming);
      expect(seen).toMatchObject({
        name: renamed,
        draft: { state: "waiting", changed: ["name"] },
      });
    });

    it("shows nothing waiting where the later lead is all that waits", async () => {
      const { id, coming, chosen, choose } = await ownLeadOverLater();
      await choose();

      const seen = await teamSeen(id, proposer);
      expect(JSON.stringify(seen?.draft)).not.toContain(coming);
      expect(seen).toMatchObject({
        leadId: chosen,
        draft: { changed: ["leadId"] },
      });
      expect(seen?.draft?.editors).toEqual([seen?.draft?.madeBy]);
      expect(seen?.draft).not.toHaveProperty("shared");
      await ok(await send(proposer, "POST", "/api/unpublished/discard"));
    });

    it.each([
      ["lead", async () => ({ leadId: await person() })],
      ["new name", () => ({ name: unique("Fictional Renamed Team") })],
    ])(
      "keeps showing them their own %s once a later lead is submitted",
      async (_, asked) => {
        const [first, coming] = [await person(), await person()];
        const id = await liveTeam({ leadId: first });
        await onTeam(id, { personId: coming });
        const own = await asked();
        await ok(await change(id, own, proposer, { publish: false }));
        const before = await teamSeen(id, proposer);

        await changed(id, { leadId: coming, from: later });

        expect(await teamSeen(id, proposer)).toEqual(before);
        expect(before).toMatchObject({
          ...own,
          draft: { changed: Object.keys(own) },
        });
        await ok(await send(proposer, "POST", "/api/unpublished/discard"));
      },
    );

    it("shows them taking back the submitted rename, and not the later lead", async () => {
      const renamed = unique("Fictional Renamed Team");
      const { id, coming } = await ownLeadOverLater(renamed);
      const live = await liveRow(id);

      await ok(
        await change(id, { name: live?.name }, proposer, { publish: false }),
      );

      const seen = await teamSeen(id, proposer);
      expect(seen).toMatchObject({
        name: live?.name,
        draft: { takesBack: true, shared: { fields: { name: renamed } } },
      });
      expect(JSON.stringify(seen?.draft)).not.toContain(coming);
      await ok(await send(proposer, "POST", "/api/unpublished/discard"));
    });

    it("names nobody as holding their lead where another account only renamed the team", async () => {
      // Given one account's submitted rename and another's submitted later lead
      const { id, choose } = await ownLeadOverLater();
      const other = await test.signedIn("workforce-administrator");
      await changed(id, { name: unique("Fictional Renamed Team") }, other);

      await choose();

      const { changes } = await ok<{
        changes: { heldBy?: { names: string[] } }[];
      }>(await send(proposer, "GET", "/api/unpublished"));
      expect(changes.map(({ heldBy }) => heldBy?.names)).toEqual([[]]);
      await ok(await send(proposer, "POST", "/api/unpublished/discard"));
    });
  });
});
