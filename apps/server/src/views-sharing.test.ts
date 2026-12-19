// SPDX-License-Identifier: Apache-2.0

// Tests for personal and shared saved views of People, against a PostgreSQL server of their own:
// who may share a view, who sees it, and which names a saver may take.

import { savedViews } from "@fathom/db";
import { roleSchema } from "@fathom/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { generalReader } from "./test-app.ts";
import { waitLimit } from "./test-people.ts";
import {
  closeViewTests,
  startViewTests,
  test,
  type Saved,
  viewsOf,
  save,
  share,
  change,
  remove,
  demote,
  notSharer,
  notSharedViewMaker,
  sharers,
  undo,
} from "./test-saved-views.ts";

beforeAll(startViewTests);

afterAll(closeViewTests);

describe("personal and shared views", () => {
  const namesSeen = async (cookie: string) =>
    (await viewsOf(cookie)).map(({ name }) => name);

  it("keeps a personal view from everyone but its maker, whatever their role", async () => {
    // Given a personal view
    const maker = await test.signedIn(generalReader);
    const { view } = (
      await save(maker.cookie, "Only mine", { search: "a" })
    ).json<Saved>();
    expect(await namesSeen(maker.cookie)).toContain("Only mine");

    // Then every role that sees people neither sees nor reaches it
    let readers = 0;
    for (const role of roleSchema.options) {
      const { cookie } = await test.signedIn(role);
      const answer = await test.request(cookie, "GET", "/api/views/people");
      if (answer.statusCode !== 200) continue;
      readers += 1;
      expect(await namesSeen(cookie), role).not.toContain("Only mine");
      expect(
        (await change(cookie, view.id, { name: "Taken" })).statusCode,
        role,
      ).toBe(404);
      expect((await remove(cookie, view.id)).statusCode, role).toBe(404);
    }
    expect(readers).toBeGreaterThan(1);
  });

  it("lets every role that may change planning configuration save, share, and take back, and refuses every other", async () => {
    let tried = 0;
    for (const role of roleSchema.options) {
      // Given someone in the role who sees people
      const { cookie } = await test.signedIn(role);
      const answer = await test.request(cookie, "GET", "/api/views/people");
      if (answer.statusCode !== 200) continue;
      tried += 1;
      const allowed = sharers.includes(role);
      const name = `Role view ${role}`;

      // When they save a shared view
      const saved = await share(cookie, name, {});

      // Then only those who may are allowed to
      expect(saved.statusCode, role).toBe(allowed ? 201 : 403);
      const own = (await save(cookie, `${name} own`, {})).json<Saved>().view;
      expect(own.canShare, role).toBe(allowed);
      expect(
        (await change(cookie, own.id, { scope: "shared" })).statusCode,
        role,
      ).toBe(allowed ? 200 : 403);
      if (allowed) {
        expect(
          (await change(cookie, own.id, { scope: "personal" })).statusCode,
          role,
        ).toBe(200);
      }
    }
    expect(tried).toBeGreaterThan(sharers.length);
  });

  it("lets only those who may change planning configuration save a shared view", async () => {
    const planner = await test.signedIn(generalReader);
    const refused = await share(planner.cookie, "For everyone", {});
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toEqual({ worded: true, error: notSharedViewMaker });

    const administrator = await test.signedIn("workforce-administrator");
    const { view } = (
      await share(administrator.cookie, "For everyone", {})
    ).json<Saved>();
    expect(view).toMatchObject({
      scope: "shared",
      canChange: true,
      canShare: true,
    });
    expect(
      (await viewsOf(planner.cookie)).find(({ id }) => id === view.id),
    ).toMatchObject({ scope: "shared", canChange: false, canShare: false });
  });

  it("keeps names unique among the shared views one sees and among each maker's personal views", async () => {
    const first = await test.signedIn("workforce-administrator");
    const second = await test.signedIn("workforce-administrator");
    const duplicate = { worded: true, error: "Another view has that name" };

    expect((await save(first.cookie, "Quarter", {})).statusCode).toBe(201);
    expect((await save(second.cookie, "QUARTER", {})).statusCode).toBe(201);
    expect((await save(first.cookie, "quarter", {})).json()).toEqual(duplicate);

    expect((await share(first.cookie, "Quarter", {})).statusCode).toBe(201);
    expect((await share(second.cookie, "quarter", {})).json()).toEqual(
      duplicate,
    );

    const { view } = (await save(second.cookie, "Half", {})).json<Saved>();
    expect((await share(first.cookie, "Half", {})).statusCode).toBe(201);
    expect(
      (await change(second.cookie, view.id, { scope: "shared" })).json(),
    ).toEqual({ worded: true, error: "Another shared view is named Half" });

    const own = (await share(second.cookie, "Whole", {})).json<Saved>().view;
    expect((await save(second.cookie, "Whole", {})).statusCode).toBe(201);
    expect(
      (await change(second.cookie, own.id, { scope: "personal" })).json(),
    ).toEqual({ worded: true, error: "Another personal view is named Whole" });

    // A view renamed as it is shared is refused under its new name.
    await share(first.cookie, "Taken", {});
    const renaming = (await save(second.cookie, "Free", {})).json<Saved>().view;
    expect(
      (
        await change(second.cookie, renaming.id, {
          name: "Taken",
          scope: "shared",
        })
      ).json(),
    ).toEqual({ worded: true, error: "Another shared view is named Taken" });
  });

  it("keeps a shared view kept from a saver out of their name check, so a refusal never names it", async () => {
    // Given a shared view filtering by Start, kept from a role that doesn't see Personal details
    const director = await test.signedIn("engineering-director");
    const hidden = { filters: { startDate: { from: "2026-11-01" } } };
    expect((await share(director.cookie, "Starters", hidden)).statusCode).toBe(
      201,
    );
    const saver = await test.signedIn(["people:view", "people:edit"]);
    expect((await viewsOf(saver.cookie)).map(({ name }) => name)).not.toContain(
      "Starters",
    );

    // When that role saves a shared view under the same name
    const saved = await share(saver.cookie, "starters", {});

    // Then it is saved, and the director sees both
    expect(saved.statusCode, saved.body).toBe(201);
    expect(
      (await viewsOf(director.cookie)).filter(
        ({ name }) => name.toLowerCase() === "starters",
      ),
    ).toHaveLength(2);
  });

  it("lets a saver share or rename a view under a name only views kept from it have", async () => {
    // Given two shared views kept from a role that doesn't see Personal details
    const director = await test.signedIn("engineering-director");
    const hidden = { filters: { startDate: { from: "2026-11-01" } } };
    await share(director.cookie, "Leavers", hidden);
    await share(director.cookie, "Joiners", hidden);
    const saver = await test.signedIn(["people:view", "people:edit"]);
    const shared = (await share(saver.cookie, "Mine", {})).json<Saved>().view;
    const personal = (await save(saver.cookie, "Leavers", {})).json<Saved>()
      .view;

    // When it shares a personal view, or renames a shared one, under a hidden view's name
    // Then each is done
    expect(
      (await change(saver.cookie, personal.id, { scope: "shared" })).statusCode,
    ).toBe(200);
    expect(
      (await change(saver.cookie, shared.id, { name: "Joiners" })).statusCode,
    ).toBe(200);
  });

  it("undoes making a shared view whose name a view kept from someone else has too", async () => {
    // Given a shared view, and one of its name since saved by a role it is kept from
    const director = await test.signedIn("engineering-director");
    const saver = await test.signedIn(["people:view", "people:edit"]);
    const { changeSetId } = (
      await share(director.cookie, "Pair", {
        filters: { startDate: { from: "2026-11-01" } },
      })
    ).json<Saved>();
    expect((await share(saver.cookie, "Pair", {})).statusCode).toBe(201);

    // When its maker undoes making it
    // Then it is undone
    expect((await undo(director.cookie, changeSetId)).statusCode).toBe(200);
  });

  it("checks a shared view's name only once a rival saving one has finished", async () => {
    // Given a rival holding the table's shared names, saving a shared view everyone sees
    const director = await test.signedIn("engineering-director");
    let release = () => undefined as unknown;
    const held = new Promise((resolve) => {
      release = resolve as () => unknown;
    });
    let locked = () => undefined as unknown;
    const isLocked = new Promise((resolve) => {
      locked = resolve as () => unknown;
    });
    const rival = test.connection.transaction(async (transaction) => {
      await transaction.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended('fathom.shared-views:people', 0))`,
      );
      await transaction.insert(savedViews).values({
        tableName: "people",
        name: "Raced",
        scope: "shared",
        definition: {},
        createdBy: director.id,
      });
      locked();
      await held;
    });
    await isLocked;

    // When someone saves a shared view of that name meanwhile
    const saving = share(director.cookie, "Raced", {});

    // Then it waits for the rival, and is refused once the rival's view is in
    await vi.waitFor(async () => {
      const waiting = await test.connection.execute<{ total: string }>(
        sql`SELECT count(*) AS total FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`,
      );
      expect(Number(waiting.rows[0]?.total)).toBeGreaterThan(0);
    }, waitLimit);
    release();
    await rival;
    expect((await saving).json()).toEqual({
      worded: true,
      error: "Another view has that name",
    });
  });

  it("lets a maker who may share a view share it and take it back", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const planner = await test.signedIn(generalReader);
    const { view } = (
      await save(maker.cookie, "Passing round", {})
    ).json<Saved>();
    expect(view).toMatchObject({ scope: "personal", canShare: true });

    const shared = await change(maker.cookie, view.id, { scope: "shared" });
    expect(shared.statusCode).toBe(200);
    expect(shared.json<Saved>().view.scope).toBe("shared");
    expect(await namesSeen(planner.cookie)).toContain("Passing round");

    const taken = await change(maker.cookie, view.id, { scope: "personal" });
    expect(taken.json<Saved>().view.scope).toBe("personal");
    expect(await namesSeen(planner.cookie)).not.toContain("Passing round");
  });

  it("refuses sharing to a maker who may not, and taking back to anyone but the maker", async () => {
    const planner = await test.signedIn(generalReader);
    const own = (await save(planner.cookie, "Staying", {})).json<Saved>().view;
    const refused = await change(planner.cookie, own.id, { scope: "shared" });
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toEqual({ worded: true, error: notSharer });
    // Sending the scope a view already has shares nothing, so needs no right to share.
    expect(
      (
        await change(planner.cookie, own.id, { scope: "personal" })
      ).json<Saved>().changeSetId,
    ).toBeNull();

    const maker = await test.signedIn("workforce-administrator");
    const other = await test.signedIn("workforce-administrator");
    const { view } = (
      await share(maker.cookie, "Staying shared", {})
    ).json<Saved>();
    expect(
      (await viewsOf(other.cookie)).find(({ id }) => id === view.id),
    ).toMatchObject({ canChange: true, canShare: false });
    const notTheirs = await change(other.cookie, view.id, {
      scope: "personal",
    });
    expect([
      notTheirs.statusCode,
      notTheirs.json<{ error: string }>().error,
    ]).toEqual([403, "Only the view's maker can share it or stop sharing it."]);

    await demote(maker.id);
    const notSharing = await change(maker.cookie, view.id, {
      scope: "personal",
    });
    expect([
      notSharing.statusCode,
      notSharing.json<{ error: string }>().error,
    ]).toEqual([403, "This role can't share views on this table."]);
    expect(
      (await change(maker.cookie, view.id, { name: "Still mine" })).statusCode,
    ).toBe(200);
  });

  it("undoes sharing and taking back", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const planner = await test.signedIn(generalReader);
    const { view } = (
      await save(maker.cookie, "Back and forth", {})
    ).json<Saved>();

    const shared = (
      await change(maker.cookie, view.id, { scope: "shared" })
    ).json<Saved>();
    expect((await undo(maker.cookie, shared.changeSetId)).statusCode).toBe(200);
    expect(await namesSeen(planner.cookie)).not.toContain("Back and forth");

    const again = (
      await change(maker.cookie, view.id, { scope: "shared" })
    ).json<Saved>();
    expect(await namesSeen(planner.cookie)).toContain("Back and forth");
    const taken = (
      await change(maker.cookie, view.id, { scope: "personal" })
    ).json<Saved>();
    expect(again.changeSetId).not.toBeNull();
    expect((await undo(maker.cookie, taken.changeSetId)).statusCode).toBe(200);
    expect(await namesSeen(planner.cookie)).toContain("Back and forth");
  });

  it("refuses undoing what the actor may no longer do to a view's scope", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { view } = (await save(maker.cookie, "Was mine", {})).json<Saved>();
    const shared = (
      await change(maker.cookie, view.id, { scope: "shared" })
    ).json<Saved>();
    const gone = (await share(maker.cookie, "Was everyone's", {})).json<Saved>()
      .view;
    const deleted = (await remove(maker.cookie, gone.id)).json<{
      changeSetId: string;
    }>();

    await demote(maker.id);
    const undoShare = await undo(maker.cookie, shared.changeSetId);
    expect(undoShare.statusCode).toBe(403);
    expect(undoShare.json()).toEqual({ worded: true, error: notSharer });
    const undoDelete = await undo(maker.cookie, deleted.changeSetId);
    expect(undoDelete.statusCode).toBe(403);
    expect(undoDelete.json()).toEqual({
      worded: true,
      error: notSharedViewMaker,
    });
  });

  it("puts back a deleted shared view for someone who may still save one", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { view } = (await share(maker.cookie, "Returning", {})).json<Saved>();
    const deleted = (await remove(maker.cookie, view.id)).json<{
      changeSetId: string;
    }>();
    expect((await undo(maker.cookie, deleted.changeSetId)).statusCode).toBe(
      200,
    );
    expect(
      (await viewsOf(maker.cookie)).find(({ id }) => id === view.id)?.scope,
    ).toBe("shared");
  });

  it("puts back a deleted shared view whose name only a view kept from the undoer has since taken", async () => {
    // Given two shared views deleted by a role that doesn't see Personal details, and their names
    // since taken by a view kept from it and by one it sees
    const saver = await test.signedIn(["people:view", "people:edit"]);
    const director = await test.signedIn("engineering-director");
    const deleted = async (name: string) => {
      const { view } = (await share(saver.cookie, name, {})).json<Saved>();
      return (await remove(saver.cookie, view.id)).json<{
        changeSetId: string;
      }>().changeSetId;
    };
    const behindHidden = await deleted("Away");
    const behindSeen = await deleted("Around");
    await share(director.cookie, "Away", {
      filters: { startDate: { from: "2026-11-01" } },
    });
    await share(director.cookie, "Around", {});

    // When it undoes each deletion
    // Then only the one whose name a view it sees has taken is refused
    expect((await undo(saver.cookie, behindHidden)).statusCode).toBe(200);
    expect((await undo(saver.cookie, behindSeen)).json()).toEqual({
      worded: true,
      error: "This has been changed since, so it can no longer be undone.",
    });
  });

  it("renames a shared view back to a name only a view kept from the undoer has since taken", async () => {
    // Given a shared view renamed by a role that doesn't see Personal details, and its old name
    // since taken by a view kept from it
    const saver = await test.signedIn(["people:view", "people:edit"]);
    const director = await test.signedIn("engineering-director");
    const { view } = (await share(saver.cookie, "Earlier", {})).json<Saved>();
    const renamed = (
      await change(saver.cookie, view.id, { name: "Later" })
    ).json<Saved>();
    await share(director.cookie, "Earlier", {
      filters: { startDate: { from: "2026-11-01" } },
    });

    // When it undoes the rename
    // Then the view has its old name back
    expect((await undo(saver.cookie, renamed.changeSetId)).statusCode).toBe(
      200,
    );
    expect(
      (await viewsOf(saver.cookie)).find(({ id }) => id === view.id)?.name,
    ).toBe("Earlier");
  });

  it("undoes a change to a shared view's filters while another view the undoer sees has its name", async () => {
    // Given two shared views of one name, saved by a role from which the first is kept, and a change
    // to the second's filters by someone who sees both
    const director = await test.signedIn("engineering-director");
    const saver = await test.signedIn(["people:view", "people:edit"]);
    await share(director.cookie, "Twin", {
      filters: { startDate: { from: "2026-11-01" } },
    });
    const { view } = (await share(saver.cookie, "Twin", {})).json<Saved>();
    const filtered = (
      await change(director.cookie, view.id, { definition: { search: "a" } })
    ).json<Saved>();

    // When they undo it
    // Then it is undone
    expect((await undo(director.cookie, filtered.changeSetId)).statusCode).toBe(
      200,
    );
  });

  it("refuses undoing a change to a view its maker has since taken back", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const other = await test.signedIn("workforce-administrator");
    const { view } = (await share(maker.cookie, "Borrowed", {})).json<Saved>();
    const renamed = (
      await change(other.cookie, view.id, { name: "Borrowed again" })
    ).json<Saved>();
    await change(maker.cookie, view.id, { scope: "personal" });
    const refused = await undo(other.cookie, renamed.changeSetId);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({
      worded: true,
      error: "This has been changed since, so it can no longer be undone.",
    });
  });
});
