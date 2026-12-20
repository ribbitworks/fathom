// SPDX-License-Identifier: Apache-2.0

// Integration tests for private changes to feature teams, and their drafts, as the data under them
// changes: each is checked on publishing by the rules a fresh change goes through, refused with the
// reason a fresh change gets, naming the team, and keeps the lead its makers chose.

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { sessions } from "@fathom/db";
import { permissionSchema, unpublishedSchema } from "@fathom/shared";
import { errorOf, ok, unique } from "./test-app.ts";
import { readToday } from "./data/settings.ts";
import {
  approved,
  change,
  changed,
  closeFeatureTeamTests,
  discard,
  editor,
  leads,
  liveTeam,
  person,
  proposer,
  send,
  startFeatureTeamTests,
  teamSeen,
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
      `The feature team ${name}: Another feature team has that name.`,
    );
    await send(editor, "POST", "/api/unpublished/discard");
  });

  it("keeps the day of a lead approved since", async () => {
    // Given a published draft of a later lead, and another editor's private rename
    const [lead, next] = [await person(), await person()];
    const team = await liveTeam({ leadId: lead });
    await changed(team, { leadId: next, from: "2099-02-01" });
    const other = await test.signedIn("workforce-administrator");
    const name = unique("Fictional Renamed");
    await ok(await change(team, { name }, other, { publish: false }));

    // When the draft is approved, then the private change is published and approved
    await approved(team);
    await ok(await send(other, "POST", "/api/unpublished/publish"));
    await approved(team);

    // Then the later lead keeps their day, and the team its new name
    expect(await leads(team)).toContainEqual({
      leadId: next,
      leadPlannedHireId: null,
      fromDate: "2099-02-01",
    });
    expect((await teamSeen(team))?.name).toBe(name);
  });
});

describe("a later lead moved to today over another's waiting draft", () => {
  it.each([
    ["chosen at once", false],
    ["chosen after someone else", true],
  ])("leads from today once that draft is approved, %s", async (_, after) => {
    // Given a waiting draft of a later lead, whom another editor privately has lead from today
    const next = await person();
    const team = await liveTeam({ leadId: await person() });
    await changed(team, { leadId: next, from: "2099-02-01" });
    const other = await test.signedIn("workforce-administrator");
    for (const leadId of [...(after ? [await person()] : []), next]) {
      await ok(await change(team, { leadId }, other, { publish: false }));
    }

    const list = await send(other, "GET", "/api/unpublished");
    expect(unpublishedSchema.parse(list.json()).changes).toMatchObject([
      { action: "changed" },
    ]);

    // When the draft is approved, then the private change is submitted and approved
    await approved(team);
    const submit = await send(other, "POST", "/api/unpublished/publish");
    expect(submit.json()).toEqual({ total: 1, left: 0 });
    await approved(team);

    // Then they lead from today
    expect(await leads(team)).toContainEqual({
      leadId: next,
      leadPlannedHireId: null,
      fromDate: await readToday(test.connection),
    });
  });
});

describe("a name set back over another's waiting draft", () => {
  it("leaves a lead that draft is given afterwards in view", async () => {
    const live = unique("Fictional Live");
    const team = await liveTeam({ name: live });
    await changed(team, { name: unique("Fictional Theirs") });
    const other = await test.signedIn("workforce-administrator");
    await ok(await change(team, { name: live }, other, { publish: false }));
    const lead = await person();

    await changed(team, { leadId: lead });

    const seen = await teamSeen(team, other);
    expect(seen).toMatchObject({ name: live, leadId: lead });
    expect(seen?.draft?.takesBack).toBeUndefined();
  });
});

describe("a private change made over a draft its maker can't see", () => {
  it("reads as set back whether or not the draft holds a part they can't see", async () => {
    // Given two drafts of a new name, one with a later lead too, and a Feature Lead who sets each back
    const listed = async (more: object) => {
      const live = unique("Fictional Live");
      const team = await liveTeam({ name: live, leadId: await person() });
      await changed(team, { name: unique("Fictional Theirs"), ...more });
      await ok(
        await change(team, { name: live }, proposer, { publish: false }),
      );
      const list = await send(proposer, "GET", "/api/unpublished");
      await send(proposer, "POST", "/api/unpublished/discard");
      return unpublishedSchema
        .parse(list.json())
        .changes.map(({ action, discarded, setBack, heldBy }) => ({
          action,
          discarded,
          setBack,
          held: heldBy !== undefined,
        }));
    };

    // Then the list tells them the same of both
    const plain = await listed({});
    expect(plain).toEqual([{ discarded: true, setBack: true, held: true }]);
    expect(
      await listed({ leadId: await person(), from: "2099-02-01" }),
    ).toEqual(plain);
  });

  it.each([
    ["discarded", async (team: string) => ok(await discard(team))],
    [
      "taken back",
      (team: string, lead: string) => changed(team, { leadId: lead }),
    ],
  ])(
    "makes only the lead its maker chose, from today, once the draft is %s",
    async (_, decide) => {
      // Given a team with a published draft of a later lead, which a Feature Lead can't see, and the
      // Feature Lead's private change of lead
      const [lead, later, mine] = [
        await person(),
        await person(),
        await person(),
      ];
      const team = await liveTeam({ leadId: lead });
      await changed(team, { leadId: later, from: "2099-02-01" });
      expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
      await ok(
        await change(team, { leadId: mine }, proposer, { publish: false }),
      );

      // When the draft is decided, and the Feature Lead's change published and approved
      await decide(team, lead);
      const published = await send(
        proposer,
        "POST",
        "/api/unpublished/publish",
      );
      expect(published.json()).toEqual({ total: 1, left: 0 });
      await approved(team);

      // Then the lead they chose leads from today, and no one later
      const records = await leads(team);
      expect(records).toContainEqual({
        leadId: mine,
        leadPlannedHireId: null,
        fromDate: await readToday(test.connection),
      });
      expect(records.map(({ leadId }) => leadId)).not.toContain(later);
    },
  );
});

describe("a team's changes waiting while a later day comes", () => {
  // A team with a lead approved to take over later.
  const teamWithLaterLead = async () => {
    const taking = await person();
    const team = await liveTeam({ leadId: await person() });
    await changed(team, { leadId: taking, from: "2099-02-01" });
    await approved(team);
    return { team, taking };
  };

  // Moves the clock past that day, keeping everyone signed in, with someone to edit and approve.
  const dayCome = async () => {
    await test.connection
      .update(sessions)
      .set({ expiresAt: new Date("2100-01-01T00:00:00.000Z") });
    const now = new Date();
    vi.setSystemTime(new Date("2099-02-02T12:00:00.000Z"));
    onTestFinished(() => {
      vi.setSystemTime(now);
    });
    return test.signedIn([...permissionSchema.options]);
  };

  it("leave alone a lead who takes over then, once a rename is approved", async () => {
    const { team, taking } = await teamWithLaterLead();
    const name = unique("Fictional Renamed");
    await changed(team, { name });

    const later = await dayCome();
    await approved(team, later);

    expect(await teamSeen(team, later)).toMatchObject({
      name,
      leadId: taking,
    });
  });

  it("ask nothing about a lead who takes over then, on publishing", async () => {
    const { team, taking } = await teamWithLaterLead();
    const who = await test.signedIn([...permissionSchema.options]);
    const name = unique("Fictional Renamed");
    await ok(await change(team, { name }, who, { publish: false }));

    await dayCome();
    await ok(await send(who, "POST", "/api/unpublished/publish"));

    expect((await teamSeen(team, who))?.leadId).toBe(taking);
  });

  it("leave alone a lead who takes over then, when undone", async () => {
    const { team, taking } = await teamWithLaterLead();
    const who = await test.signedIn([...permissionSchema.options]);
    const changeSetId = await changed(
      team,
      { name: unique("Fictional Renamed") },
      who,
    );

    await dayCome();
    await ok(await send(who, "POST", `/api/undo/${String(changeSetId)}`));

    const seen = await teamSeen(team, who);
    expect(seen?.leadId).toBe(taking);
    expect(seen?.draft).toBeUndefined();
  });
});
