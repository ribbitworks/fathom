// SPDX-License-Identifier: Apache-2.0

// Tests for personal and shared saved views of People, against a PostgreSQL server of their own:
// who may share a view, and who sees it.

import { roleSchema } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generalReader } from "./test-app.ts";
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
    expect(refused.json()).toEqual({ error: notSharedViewMaker });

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

  it("keeps names unique among shared views and among each maker's personal views", async () => {
    const first = await test.signedIn("workforce-administrator");
    const second = await test.signedIn("workforce-administrator");
    const duplicate = { error: "Another view has that name" };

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
    ).toEqual({ error: "Another shared view is named Half" });

    const own = (await share(second.cookie, "Whole", {})).json<Saved>().view;
    expect((await save(second.cookie, "Whole", {})).statusCode).toBe(201);
    expect(
      (await change(second.cookie, own.id, { scope: "personal" })).json(),
    ).toEqual({ error: "Another personal view is named Whole" });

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
    ).toEqual({ error: "Another shared view is named Taken" });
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
    expect(refused.json()).toEqual({ error: notSharer });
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
    expect(
      (await change(other.cookie, view.id, { scope: "personal" })).statusCode,
    ).toBe(403);

    await demote(maker.id);
    expect(
      (await change(maker.cookie, view.id, { scope: "personal" })).statusCode,
    ).toBe(403);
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
    expect(undoShare.json()).toEqual({ error: notSharer });
    const undoDelete = await undo(maker.cookie, deleted.changeSetId);
    expect(undoDelete.statusCode).toBe(403);
    expect(undoDelete.json()).toEqual({ error: notSharedViewMaker });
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
      error: "This has been changed since, so it can no longer be undone.",
    });
  });
});
