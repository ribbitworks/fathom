// SPDX-License-Identifier: Apache-2.0

// Integration tests that discarding a feature team's draft, and undoing that, leaves a later change of
// lead waiting with its maker and tells nothing of it to roles that don't see people's days.

import { type ChangeHistory, draftKey, type Unpublished } from "@fathom/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "./access.ts";
import { refuseOwnDrafts } from "./data/draft-makers.ts";
import { readDraftNow } from "./data/draft-now.ts";
import { errorOf, ok, unique, type User } from "./test-app.ts";
import {
  accessRecords,
  approver,
  change,
  changed,
  closeFeatureTeamTests,
  discard,
  editor,
  historyOf,
  later,
  liveTeam,
  named,
  person,
  plannedHire,
  planner,
  proposer,
  rejectedWhereItStands,
  remove,
  send,
  startFeatureTeamTests,
  teamSeen,
  test,
} from "./test-feature-teams.ts";

// Edits teams, removals included, without seeing people's days.
let editorWithoutDays: User;

beforeAll(async () => {
  await startFeatureTeamTests();
  editorWithoutDays = await test.signedIn([
    "people:view",
    "feature-teams:view",
    "feature-teams:edit",
  ]);
});

afterAll(closeFeatureTeamTests);

// A change another's waiting draft holds stays private, so none is left for the next test to submit.
afterEach(async () => {
  await ok(await send(proposer, "POST", "/api/unpublished/discard"));
});

// A role told of later days discards its private lead alone over a draft only others made, so in the
// tests of undoing, the later lead it takes is its own.
describe("undoing a discard made over one's own lead", () => {
  // Discards the team's draft over another lead chosen privately, and returns how to undo it.
  const discardedOverOwn = async (team: string, who: User) => {
    await ok(
      await change(team, { leadId: await person() }, who, { publish: false }),
    );
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, who),
    );
    return async () => {
      const undo = `/api/undo/${changeSetId}`;
      await ok(await send(who, "POST", undo, undefined, { publish: false }));
      await ok(await send(who, "POST", "/api/unpublished/discard"));
    };
  };

  it("puts back a planned hire submitted to lead later, on its day", async () => {
    const team = await liveTeam();
    const who = await test.signedIn("workforce-administrator");
    await changed(team, { leadId: await plannedHire(), from: later }, who);
    const before = await teamSeen(team);
    expect(before?.draft).toMatchObject({ hireLeadDay: later });

    const undo = await discardedOverOwn(team, who);
    await undo();

    const { leadId, draft } = (await teamSeen(team)) ?? {};
    expect([leadId, draft?.hireLeadDay]).toEqual([before?.leadId, later]);
  });

  it("tells nothing of a later lead whom the discarder had moved to today", async () => {
    const [leads, leading] = [await named(), await named()];
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name, leadId: leads.id });
    const who = await test.signedIn("workforce-administrator");
    await changed(team, { leadId: leading.id, from: later }, who);
    await ok(
      await change(team, { leadId: leading.id }, who, { publish: false }),
    );

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, who),
    );
    const discarded = await historyOf(name, proposer);
    const undo = `/api/undo/${changeSetId}`;
    await ok(await send(who, "POST", undo, undefined, { publish: false }));

    expect([discarded, await historyOf(name, proposer)]).toEqual([[], []]);
    expect((await teamSeen(team))?.draft).toMatchObject({ leadDay: later });
    const mine = (await teamSeen(team, who))?.draft;
    expect(mine).toMatchObject({ unpublished: true });
    expect(mine).not.toHaveProperty("leadDay");
    await ok(await send(who, "POST", "/api/unpublished/discard"));
  });

  it("puts back the discarder's own submitted rename, and names the later lead to nobody who can't see dates", async () => {
    // Given the editor's later lead, and the Feature Lead's submitted rename and private lead
    const [leads, leading] = [await named(), await named()];
    const team = await liveTeam({ leadId: leads.id });
    await changed(team, { leadId: leading.id, from: later });
    const name = unique("Fictional Renamed Team");
    await changed(team, { name }, proposer);
    const mine = await person();
    const privately = { publish: false };
    await ok(await change(team, { leadId: mine }, proposer, privately));
    const submitted = async () => (await teamSeen(team))?.draft;
    const before = await submitted();
    const expectUntold = async () => {
      for (const reader of [proposer, planner]) {
        const { entries } = await ok<ChangeHistory>(
          await send(reader, "GET", "/api/changes"),
        );
        const ofTeams = entries
          .flatMap(({ records }) => records)
          .filter(({ kind }) => kind === "feature-team");
        expect(JSON.stringify(ofTeams)).not.toContain(leading.preferredName);
      }
    };

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, proposer),
    );
    expect((await submitted())?.changed).not.toContain("name");
    await expectUntold();
    const undo = `/api/undo/${changeSetId}`;
    await ok(await send(proposer, "POST", undo, undefined, privately));

    // Then each part is its maker's again, and their own lead is private
    const after = await submitted();
    expect([after?.leadDay, after?.changedBy]).toEqual([
      later,
      before?.changedBy,
    ]);
    expect(await teamSeen(team, proposer)).toMatchObject({
      name,
      leadId: mine,
      draft: { unpublished: true },
    });
    await expectUntold();
  });

  it("keeps a rename, and tells of no later lead, once one's own choice of lead is undone and the rest submitted", async () => {
    const [leads, leading] = [await named(), await named()];
    const team = await liveTeam({ leadId: leads.id });
    await changed(team, { leadId: leading.id, from: later });
    const name = unique("Fictional Renamed Team");
    const privately = { publish: false };
    await ok(await change(team, { name }, proposer, privately));
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await change(team, { leadId: await person() }, proposer, privately),
    );

    const undo = `/api/undo/${changeSetId}`;
    await ok(await send(proposer, "POST", undo, undefined, privately));

    const undone = await teamSeen(team, proposer);
    expect(undone).toMatchObject({ name, leadId: leads.id });
    expect(undone?.draft).toMatchObject({ changed: ["name"] });
    await ok(await send(proposer, "POST", "/api/unpublished/publish"));
    expect(JSON.stringify(await teamSeen(team, proposer))).not.toContain(
      leading.id,
    );
    // And the rename is submitted beside the later lead, still from its day and its maker's
    expect(await teamSeen(team)).toMatchObject({
      name,
      leadId: leading.id,
      draft: {
        leadDay: later,
        changedBy: { name: "Fictional User 3", leadId: "Fictional User 1" },
      },
    });
  });

  it("keeps the later lead's day through a Feature Lead's own rename, discarded, undone and submitted", async () => {
    const team = await liveTeam();
    await changed(team, { leadId: await person(), from: later });
    const name = unique("Fictional Renamed Team");
    await ok(await change(team, { name }, proposer, { publish: false }));

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, proposer),
    );
    await ok(await send(proposer, "POST", `/api/undo/${changeSetId}`));
    await ok(await send(proposer, "POST", "/api/unpublished/publish"));

    expect(await teamSeen(team)).toMatchObject({
      name,
      draft: { leadDay: later },
    });
    const told = (await teamSeen(team, proposer))?.draft;
    expect(told).toMatchObject({ changed: ["name"], needsOtherApprover: true });
    expect(told).not.toHaveProperty("leadDay");
  });

  it("records in the access history whose day the discard took and the undo put back", async () => {
    const leading = await person();
    const team = await liveTeam();
    const who = await test.signedIn("workforce-administrator");
    await changed(team, { leadId: leading, from: later }, who);
    const recorded = async () =>
      (await accessRecords("personal-changed", who.id, leading)).length;

    await ok(
      await change(team, { leadId: await person() }, who, { publish: false }),
    );
    const before = await recorded();

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, who),
    );
    const discarded = await recorded();
    await ok(await send(who, "POST", `/api/undo/${changeSetId}`));
    const undone = await recorded();

    expect([discarded - before, undone - discarded]).toEqual([1, 2]);
    await ok(await send(who, "POST", "/api/unpublished/discard"));
  });
});

describe("discarding a private change that sets a submitted name back", () => {
  it("discards it alone where its role is told of later days, leaving the submitted rename", async () => {
    // Given the editor's submitted rename, which another Workforce Administrator set back privately
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name });
    const renamed = unique("Fictional Renamed");
    await changed(team, { name: renamed });
    const other = await test.signedIn("workforce-administrator");
    await ok(await change(team, { name }, other, { publish: false }));

    // When they discard the team's draft
    await ok(await discard(team, other));

    // Then their change is gone, and the submitted rename waits, for everyone
    for (const reader of [other, editor]) {
      const after = await teamSeen(team, reader);
      expect([after?.name, after?.draft?.state]).toEqual([renamed, "waiting"]);
      expect(after?.draft).not.toHaveProperty("unpublished");
    }
  });

  it("discards it alone where a Feature Lead does, telling them nothing of a later lead the draft holds", async () => {
    // Given the editor's submitted rename and later lead, the rename set back by a Feature Lead
    const leading = await named();
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name });
    const renamed = unique("Fictional Renamed");
    await changed(team, { name: renamed, leadId: leading.id, from: later });
    await ok(await change(team, { name }, proposer, { publish: false }));

    // When they discard the team's draft
    await ok(await discard(team, proposer));

    // Then nothing they are told names the later lead, and the editor's draft waits as it was
    expect(JSON.stringify(await historyOf(name, proposer))).not.toContain(
      leading.preferredName,
    );
    expect(await teamSeen(team, approver)).toMatchObject({
      name: renamed,
      draft: { leadDay: later },
    });
  });
});

describe("a Feature Lead discarding a team's draft", () => {
  // What someone who sees people's days is shown of a team and its draft.
  const shown = async (team: string) => {
    const seen = await teamSeen(team);
    const { changed: fields, leadDay } = seen?.draft ?? {};
    return { name: seen?.name, leadId: seen?.leadId, fields, leadDay };
  };

  it("takes the whole draft over their own change, though only others made it, giving each maker their part back", async () => {
    // Given the editor's submitted later lead, another's submitted rename, and the Feature Lead's own
    // private rename over them
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name });
    await changed(team, { leadId: await person(), from: later });
    const other = await test.signedIn("workforce-administrator");
    const renamed = unique("Fictional Renamed");
    await changed(team, { name: renamed }, other);
    const privately = { publish: false };
    await ok(
      await change(
        team,
        { name: unique("Fictional Lead's Name") },
        proposer,
        privately,
      ),
    );
    expect((await teamSeen(team, proposer))?.draft?.shared).not.toHaveProperty(
      "othersOnly",
    );

    // When they discard the team's draft
    await ok(await discard(team, proposer));

    // Then the later lead waits with the editor, and the other has the rename back as their own
    // private change
    expect(await teamSeen(team, approver)).toMatchObject({
      name,
      draft: { leadDay: later },
    });
    expect(await teamSeen(team, other)).toMatchObject({
      name: renamed,
      draft: { unpublished: true },
    });
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });

  it.each([
    ["starts leading", false, (one: string) => ({ leadId: one })],
    ["stops leading", true, () => ({ leadId: null })],
  ] as const)(
    "keeps who %s later, and discards the rest",
    async (_, leadsNow, asked) => {
      const moving = await person();
      const team = await liveTeam({ leadId: leadsNow ? moving : null });
      await changed(team, { ...asked(moving), from: later });
      const before = await shown(team);
      await changed(team, { name: unique("Fictional Renamed") }, proposer);

      await ok(await discard(team, proposer));

      expect(await shown(team)).toEqual(before);
    },
  );

  it("keeps a later change of lead, though they chose another lead", async () => {
    const [leading, mine] = [await person(), await person()];
    const team = await liveTeam({ leadId: leading });
    await changed(team, { leadId: null, from: later });
    const before = await shown(team);
    await changed(team, { leadId: mine }, proposer);

    await ok(await discard(team, proposer));

    expect(await shown(team)).toEqual(before);
  });

  it("keeps the later part where another made it, giving them the rest back", async () => {
    // Given the editor's later lead and rename, and the Feature Lead's lead of today
    const teamName = unique("Fictional Feature Team");
    const team = await liveTeam({ name: teamName });
    await changed(team, { leadId: await person(), from: later });
    const before = await shown(team);
    const name = unique("Fictional Renamed");
    await changed(team, { name });
    const made = (await teamSeen(team, approver))?.draft;
    const mine = await named();
    await changed(team, { leadId: mine.id }, proposer);

    // When the Feature Lead discards the draft
    const answer = await discard(team, proposer);
    await ok(answer);

    // Then the later lead stays waiting for others, and the rename is the editor's alone
    const others = (await teamSeen(team, approver))?.draft;
    expect(others).toMatchObject({
      changed: before.fields,
      leadDay: before.leadDay,
      changedBy: {
        leadId: made?.changedBy?.leadId,
        leadFrom: made?.changedBy?.leadFrom,
      },
      madeBy: made?.madeBy,
      editors: made?.editors,
    });
    // And nobody else reads the lead the Feature Lead chose and never submitted
    const read = await historyOf(teamName, approver);
    expect(read).not.toEqual([]);
    expect(JSON.stringify(read)).not.toContain(mine.preferredName);
    const own = await teamSeen(team);
    expect(own?.draft?.unpublished).toBe(true);
    expect(own?.draft?.changed).toContain("name");
    expect(await shown(team)).toMatchObject({
      leadId: before.leadId,
      leadDay: before.leadDay,
    });
    // And the Feature Lead is told nothing of what stays
    expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
    expect(answer.body).not.toContain(later);

    // When the editor submits it again, then the draft waits with both
    await ok(await send(editor, "POST", "/api/unpublished/publish"));
    expect((await teamSeen(team, approver))?.draft).toMatchObject({
      changed: expect.arrayContaining([
        "name",
        ...(before.fields ?? []),
      ]) as string[],
      leadDay: before.leadDay,
    });
  });

  it("gives a rename back to a maker who isn't told of the later part either", async () => {
    const team = await liveTeam();
    await changed(team, { leadId: await person(), from: later });
    const before = await shown(team);
    const renamer = await test.signedIn("feature-lead");
    const name = unique("Fictional Renamed");
    await changed(team, { name }, renamer);
    await changed(team, { leadId: await person() }, proposer);

    await ok(await discard(team, proposer));

    const own = await send(renamer, "GET", "/api/unpublished");
    expect(own.json()).toMatchObject({
      changes: [{ key: `feature-team ${team}`, action: "changed" }],
    });
    expect(own.body).not.toContain(later);
    await ok(await send(renamer, "POST", "/api/unpublished/publish"));
    const now = (await teamSeen(team))?.draft;
    expect(now?.leadDay).toBe(before.leadDay);
    expect(now?.changed).toContain("name");
  });

  it.each([
    ["with a later lead waiting", true],
    ["with none", false],
  ])("gives another's removal back to them, %s", async (_, leadsLater) => {
    const team = await liveTeam();
    if (leadsLater) {
      await changed(team, { leadId: await person(), from: later });
    }
    await changed(team, { name: unique("Fictional Renamed") }, proposer);
    await ok(await remove(team, editorWithoutDays));

    await ok(await discard(team, proposer));

    const { changes } = await ok<Unpublished>(
      await send(editorWithoutDays, "GET", "/api/unpublished"),
    );
    expect(changes).toMatchObject([
      { key: `feature-team ${team}`, action: "deleted" },
    ]);
    await ok(await send(editorWithoutDays, "POST", "/api/unpublished/discard"));
  });

  it("counts for nothing in who made what stays", async () => {
    // Given the editor's later lead and rename, and the Feature Lead's private lead
    const team = await liveTeam();
    await changed(team, { leadId: await person(), from: later });
    await changed(team, { name: unique("Fictional Renamed") });
    const mine = await person();
    await changed(team, { leadId: mine }, proposer);
    await ok(await discard(team, proposer));

    // Then what the draft now holds never had the Feature Lead's choice, and they may approve it
    await test.connection.transaction(async (transaction) => {
      const draftNow = await readDraftNow(transaction, "feature-team", [team]);
      expect(JSON.stringify(draftNow.changesOf(team))).not.toContain(mine);
      const asApprover = (who: User) =>
        refuseOwnDrafts(
          transaction,
          { user: { id: who.id }, permissions: [] } as unknown as Actor,
          [draftKey("feature-team", team)],
        );
      await asApprover(proposer);
      await expect(asApprover(editor)).rejects.toThrow("another approver");
    });
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });

  it("leaves nobody a maker of what stays through a part that went", async () => {
    // Given the editor's later lead, then the Feature Lead's submitted rename, discarded
    const team = await liveTeam();
    await changed(team, { leadId: await person(), from: later });
    const made = (await teamSeen(team, approver))?.draft;
    await changed(team, { name: unique("Fictional Renamed") }, proposer);
    await ok(await discard(team, proposer));

    // Then the draft is the editor's alone, as before the rename
    expect((await teamSeen(team, approver))?.draft).toEqual(made);

    // And what the editor submits next isn't the Feature Lead's to discard
    await changed(team, { name: unique("Fictional Renamed") });
    const again = await discard(team, proposer);
    expect(again.statusCode, again.body).toBe(403);
  });

  it("gives a rename back though the draft once held a later part", async () => {
    const leading = await person();
    const team = await liveTeam({ leadId: leading });
    await changed(team, { leadId: null, from: later });
    const renamer = await test.signedIn("feature-lead");
    await changed(team, { name: unique("Fictional Renamed") }, renamer);
    await changed(team, { leadId: leading });
    expect((await teamSeen(team))?.draft?.changed).toEqual(["name"]);
    await ok(
      await change(team, { leadId: await person() }, proposer, {
        publish: false,
      }),
    );

    await ok(await discard(team, proposer));

    expect((await teamSeen(team, renamer))?.draft).toMatchObject({
      unpublished: true,
      changed: ["name"],
    });
    await ok(await send(renamer, "POST", "/api/unpublished/discard"));
  });

  it("leaves a rejected draft with a later part as it stands, and is undone as with none", async () => {
    // Given a later lead and another Feature Lead's rename rejected together, staying where they are
    const live = unique("Fictional Feature Team");
    const team = await liveTeam({ name: live });
    await changed(team, { leadId: await person(), from: later });
    const renamer = await test.signedIn("feature-lead");
    await changed(team, { name: unique("Fictional Renamed") }, renamer);
    await rejectedWhereItStands(team);
    const before = (await teamSeen(team, approver))?.draft;
    expect(before?.state).toBe("rejected");

    // When a Feature Lead discards a private rename of their own, and undoes that
    await ok(
      await change(team, { name: unique("Fictional Private") }, proposer, {
        publish: false,
      }),
    );
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, proposer),
    );

    // Then their history says the name went back to the live one, as with no draft under it
    const { entries } = await ok<ChangeHistory>(
      await send(proposer, "GET", "/api/changes"),
    );
    const told = entries
      .filter(({ id }) => id === changeSetId)
      .flatMap(({ records }) => records.flatMap(({ fields }) => fields));
    expect(told).toMatchObject([{ field: "name", newValue: live }]);
    // And the rejected draft stands unchanged throughout
    expect((await teamSeen(team, approver))?.draft).toEqual(before);
    await ok(
      await send(proposer, "POST", `/api/undo/${changeSetId}`, undefined, {
        publish: false,
      }),
    );
    expect((await teamSeen(team, approver))?.draft).toEqual(before);
  });

  it.each([
    ["who changed the team", true],
    ["who didn't", false],
  ])(
    "finds no draft where only a later part waits, for one %s",
    async (_, madePart) => {
      const team = await liveTeam();
      await changed(team, { leadId: await person(), from: later });
      if (madePart) {
        await changed(team, { name: unique("Fictional Renamed") }, proposer);
        await ok(await discard(team, proposer));
      }
      const before = (await teamSeen(team))?.draft;

      const again = await discard(team, proposer);

      expect(again.statusCode).toBe(404);
      expect(errorOf(again)).toBe("This feature team has no draft.");
      expect((await teamSeen(team))?.draft).toEqual(before);
    },
  );

  it.each([
    ["a later part stays, over a name of their own", true, false],
    ["a later part stays, over a lead of their own", true, true],
    ["none does, over a name of their own", false, false],
    ["none does, over a lead of their own", false, true],
  ])(
    "answers the discard and its undo alike where %s",
    async (_, staysLater, choosesLead) => {
      const leading = await named();
      const team = await liveTeam();
      if (staysLater) {
        await changed(team, { leadId: leading.id, from: later });
      }
      const renamed = unique("Fictional Renamed");
      await changed(team, { name: renamed });
      const mine = choosesLead
        ? { leadId: await person() }
        : { name: unique("Fictional Private") };
      await ok(await change(team, mine, proposer, { publish: false }));

      const discarded = await discard(team, proposer);
      const { changeSetId } = await ok<{ changeSetId: string }>(discarded);
      expect(discarded.body).not.toContain(later);
      expect(discarded.body).not.toContain(leading.preferredName);
      expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
      // And the rename is its maker's again, and only theirs
      expect(await teamSeen(team)).toMatchObject({
        name: renamed,
        draft: { unpublished: true },
      });
      expect((await teamSeen(team, approver))?.name).not.toBe(renamed);
      const undone = await send(proposer, "POST", `/api/undo/${changeSetId}`);
      expect(undone.statusCode).toBe(409);
      expect(errorOf(undone)).toBe(
        "Its other makers have their parts back, so this can no longer be undone.",
      );
      await ok(await send(editor, "POST", "/api/unpublished/discard"));
    },
  );

  it.each([
    ["an unpublished change of lead", true],
    ["an unpublished removal of the team", false],
  ] as const)("keeps who leads later under %s", async (_, changesLead) => {
    const leading = await person();
    const team = await liveTeam();
    await changed(team, { leadId: leading, from: later });
    const before = await shown(team);
    const url = `/api/feature-teams/${team}`;
    await ok(
      changesLead
        ? await change(team, { leadId: await person() }, proposer, {
            publish: false,
          })
        : await send(editorWithoutDays, "DELETE", url, undefined, {
            publish: false,
          }),
    );

    const who = changesLead ? proposer : editorWithoutDays;
    await ok(await send(who, "DELETE", `${url}/draft`));

    expect(await shown(team)).toEqual(before);
  });

  it.each([
    ["a later lead stays", true],
    ["none does", false],
  ])(
    "gives back a rename the discarder had set back to the live name, where %s",
    async (_, staysLater) => {
      // Given the editor's submitted rename, and the Feature Lead's private lead and live name over it
      const [leads, leading] = [await named(), await named()];
      const live = unique("Fictional Feature Team");
      const team = await liveTeam({ name: live, leadId: leads.id });
      if (staysLater) {
        await changed(team, { leadId: leading.id, from: later });
      }
      const renamed = unique("Fictional Renamed");
      await changed(team, { name: renamed });
      const mine = { name: live, leadId: await person() };
      await ok(await change(team, mine, proposer, { publish: false }));

      const answer = await discard(team, proposer);
      const { changeSetId } = await ok<{ changeSetId: string }>(answer);

      // Then they hold nothing, and are told of no later lead
      const seen = await send(proposer, "GET", "/api/feature-teams");
      for (const { body } of [answer, seen]) {
        expect(body).not.toContain(leading.id);
      }
      const now = await teamSeen(team, proposer);
      expect(now).toMatchObject({ name: live, leadId: leads.id });
      expect(now?.draft).toBeUndefined();
      expect((await send(proposer, "GET", "/api/unpublished")).json()).toEqual({
        changes: [],
      });
      // And the rename is its maker's alone, while the later lead still waits for others
      expect(await teamSeen(team)).toMatchObject({
        name: renamed,
        draft: { unpublished: true },
      });
      const others = await teamSeen(team, approver);
      expect([others?.name, others?.draft?.leadDay]).toEqual([
        live,
        staysLater ? later : undefined,
      ]);
      const undone = await send(proposer, "POST", `/api/undo/${changeSetId}`);
      expect(undone.statusCode).toBe(409);
      expect(errorOf(undone)).toBe(
        "Its other makers have their parts back, so this can no longer be undone.",
      );
      await ok(await send(editor, "POST", "/api/unpublished/discard"));
    },
  );

  it.each([
    ["a later lead stays", true],
    ["none does", false],
  ])(
    "puts back the discarder's own submitted rename they had set back, where %s",
    async (_, staysLater) => {
      const [leads, leading] = [await named(), await named()];
      const live = unique("Fictional Feature Team");
      const team = await liveTeam({ name: live, leadId: leads.id });
      if (staysLater) {
        await changed(team, { leadId: leading.id, from: later });
      }
      const renamed = unique("Fictional Renamed");
      await changed(team, { name: renamed }, proposer);
      const mine = { name: live, leadId: await person() };
      await ok(await change(team, mine, proposer, { publish: false }));

      const { changeSetId } = await ok<{ changeSetId: string }>(
        await discard(team, proposer),
      );
      expect((await teamSeen(team, approver))?.name).toBe(live);
      const undo = `/api/undo/${changeSetId}`;
      const undone = await send(proposer, "POST", undo, undefined, {
        publish: false,
      });
      await ok(undone);

      expect((await teamSeen(team, approver))?.name).toBe(renamed);
      expect(await teamSeen(team, proposer)).toMatchObject(mine);
      // And the history says what the undo did, with no change from a name to itself
      const { entries } = await ok<ChangeHistory>(
        await send(proposer, "GET", "/api/changes"),
      );
      const names = entries
        .flatMap(({ records }) => records)
        .flatMap(({ fields }) => fields)
        .filter(({ field, newValue }) => field === "name" && newValue === live);
      expect(names.map(({ oldValue }) => oldValue)).toContain(renamed);
      expect(names.map(({ oldValue }) => oldValue)).not.toContain(live);
      const seen = await send(proposer, "GET", "/api/feature-teams");
      expect(seen.body).not.toContain(leading.id);
      expect((await teamSeen(team, approver))?.draft?.leadDay).toBe(
        staysLater ? later : undefined,
      );
      await ok(await send(proposer, "POST", "/api/unpublished/discard"));
    },
  );

  it("discards all of it where nothing in it is from later", async () => {
    const team = await liveTeam();
    await changed(team, { name: unique("Fictional Renamed") });
    await changed(team, { leadId: await person() }, proposer);

    await ok(await discard(team, proposer));

    // The rename goes back to the editor who made it, privately
    expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
    expect((await teamSeen(team))?.draft).toMatchObject({
      unpublished: true,
      changed: ["name"],
    });
    await send(editor, "POST", "/api/unpublished/discard");
  });
});
