// SPDX-License-Identifier: Apache-2.0

// Integration tests that rejecting a feature team's draft gives each of its makers their own part
// back, with the reason only where they see the whole draft.

import type { ChangeHistory, Unpublished } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, unique, type User } from "./test-app.ts";
import {
  approver,
  change,
  changed,
  closeFeatureTeamTests,
  discard,
  editor,
  later,
  liveTeam,
  named,
  proposer,
  reject,
  rejectedWhereItStands,
  send,
  startFeatureTeamTests,
  teamSeen,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

const reason = "Fictional reason about who leads";

const privateOf = async (who: User) =>
  (await ok<Unpublished>(await send(who, "GET", "/api/unpublished"))).changes;

// A live team whose draft holds the editor's later lead and the Feature Lead's rename, rejected.
const rejectedTogether = async () => {
  const leading = await named();
  const live = unique("Fictional Feature Team");
  const team = await liveTeam({ name: live });
  await changed(team, { leadId: leading.id, from: later });
  const name = unique("Fictional Renamed");
  await changed(team, { name }, proposer);
  await ok(await reject(team, approver, reason));
  return { team, live, name, leading };
};

describe("a team's draft two accounts made, rejected", () => {
  it("gives the Feature Lead their rename back, rejected, with nothing of the rest", async () => {
    const { team, name, leading } = await rejectedTogether();

    const mine = await teamSeen(team, proposer);
    expect(mine).toMatchObject({
      name,
      draft: { unpublished: true, state: "rejected", changed: ["name"] },
    });
    expect(mine?.draft).not.toHaveProperty("reason");
    const [change, ...others] = await privateOf(proposer);
    expect(others).toEqual([]);
    expect(change).toMatchObject({
      key: `feature-team ${team}`,
      action: "changed",
      rejected: true,
    });
    expect(change).not.toHaveProperty("reason");

    // And nothing they read tells of the later lead or the reason
    for (const path of [
      "/api/feature-teams",
      "/api/unpublished",
      "/api/changes",
    ]) {
      const { body } = await send(proposer, "GET", path);
      for (const hidden of [reason, later]) expect(body).not.toContain(hidden);
    }
    const { entries } = await ok<ChangeHistory>(
      await send(proposer, "GET", "/api/changes"),
    );
    const ofTeam = entries
      .flatMap(({ records }) => records)
      .filter((record) => record.kind === "feature-team");
    expect(JSON.stringify(ofTeam)).not.toContain(leading.preferredName);
    await ok(await discard(team, proposer));
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });

  it("gives the maker who sees all of it their own part back, with the reason", async () => {
    const { team, live, leading } = await rejectedTogether();

    expect(await teamSeen(team)).toMatchObject({
      name: live,
      leadId: leading.id,
      draft: {
        unpublished: true,
        state: "rejected",
        reason,
        leadDay: later,
      },
    });
    expect(await privateOf(editor)).toMatchObject([{ rejected: true, reason }]);
    expect((await teamSeen(team, approver))?.draft).toBeUndefined();
    await ok(await discard(team, proposer));
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });

  it("lets the Feature Lead submit their rename again, a draft of theirs alone", async () => {
    const { team, name } = await rejectedTogether();

    await ok(await send(proposer, "POST", "/api/unpublished/publish"));

    const waiting = await teamSeen(team, approver);
    expect(waiting).toMatchObject({
      name,
      draft: {
        state: "waiting",
        changed: ["name"],
        editors: [expect.any(String)],
      },
    });
    await ok(await discard(team, proposer));
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });

  it("lets the Feature Lead discard their rename, leaving the team as it is live", async () => {
    const { team, live } = await rejectedTogether();

    await ok(await discard(team, proposer));

    const mine = await teamSeen(team, proposer);
    expect(mine?.name).toBe(live);
    expect(mine).not.toHaveProperty("draft");
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });
});

describe("undoing one's own private change to a team whose draft is then rejected", () => {
  // Renames the team privately, twice, over a draft rejected where it stands, which is then rejected
  // again for the same reason. Returns the last rename's change set.
  const renamedThenRejected = async (team: string) => {
    const privately = async () =>
      ok<{ changeSetId: string }>(
        await change(team, { name: unique("Fictional Again") }, proposer, {
          publish: false,
        }),
      );
    await rejectedWhereItStands(team);
    await privately();
    const { changeSetId } = await privately();
    await ok(await reject(team));
    return changeSetId;
  };
  const undo = (changeSetId: string) =>
    send(proposer, "POST", `/api/undo/${changeSetId}`, undefined, {
      publish: false,
    });

  it("is made for someone who made no part of it", async () => {
    const team = await liveTeam();
    await changed(team, { leadId: (await named()).id, from: later });

    await ok(await undo(await renamedThenRejected(team)));

    await ok(await discard(team, proposer));
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });

  it("is refused as changed since for someone given their part back", async () => {
    const team = await liveTeam();
    await changed(team, { leadId: (await named()).id, from: later });
    await changed(team, { name: unique("Fictional Renamed") }, proposer);

    const undone = await undo(await renamedThenRejected(team));

    expect(undone.statusCode, undone.body).toBe(409);
    expect(errorOf(undone)).toBe(
      "This has been changed since, so it can no longer be undone.",
    );
    await ok(await discard(team, proposer));
    await ok(await send(editor, "POST", "/api/unpublished/discard"));
  });
});
