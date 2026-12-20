// SPDX-License-Identifier: Apache-2.0

// Tests for saved views of People, against a PostgreSQL server of their own: saving, changing and
// deleting them, who may do each, and undoing each change.

import {
  type Choice,
  type Field,
  type List,
  roleSchema,
  type SavedView,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generalReader, unique } from "./test-app.ts";
import {
  closeViewTests,
  startViewTests,
  test,
  type Saved,
  viewsOf,
  save,
  share,
  change,
  demote,
  undo,
} from "./test-saved-views.ts";

beforeAll(startViewTests);

afterAll(closeViewTests);

describe("saved views", () => {
  it("are saved, renamed, updated, and deleted, with names unique regardless of case, and each change undone", async () => {
    const { cookie } = await test.signedIn(generalReader);
    const made = await save(cookie, "  By name  ", {
      search: "fictional",
      sort: ["-preferredName"],
      filters: { employeeId: { contains: "E" } },
    });
    expect(made.statusCode).toBe(201);
    const { view, changeSetId } = made.json<Saved>();
    expect(view).toEqual({
      id: view.id,
      name: "By name",
      scope: "personal",
      definition: {
        search: "fictional",
        sort: ["-preferredName"],
        filters: { employeeId: { contains: "E" } },
      },
      canChange: true,
      canShare: false,
    });
    expect(await viewsOf(cookie)).toContainEqual(view);
    expect((await save(cookie, "BY NAME", {})).json()).toEqual({
      worded: true,
      error: "Another view has that name.",
    });

    const renamed = await test.request(
      cookie,
      "PUT",
      `/api/views/people/${view.id}`,
      { name: "Names", definition: { sort: ["employeeId"] } },
    );
    expect(renamed.statusCode).toBe(200);
    const changed = renamed.json<Saved>();
    expect(changed.view).toMatchObject({
      name: "Names",
      definition: { sort: ["employeeId"] },
    });
    const same = await test.request(
      cookie,
      "PUT",
      `/api/views/people/${view.id}`,
      { name: "Names" },
    );
    expect(same.json<Saved>().changeSetId).toBeNull();

    expect((await undo(cookie, changed.changeSetId)).statusCode).toBe(200);
    expect(
      (await viewsOf(cookie)).find((other) => other.id === view.id)?.name,
    ).toBe("By name");

    const deleted = await test.request(
      cookie,
      "DELETE",
      `/api/views/people/${view.id}`,
    );
    expect(deleted.statusCode).toBe(200);
    expect((await viewsOf(cookie)).some((other) => other.id === view.id)).toBe(
      false,
    );
    const { changeSetId: deletion } = deleted.json<{
      changeSetId: string | null;
    }>();
    expect((await undo(cookie, deletion)).statusCode).toBe(200);
    expect(await viewsOf(cookie)).toContainEqual(view);

    expect((await test.historyOf(view.id)).map(({ action }) => action)).toEqual(
      expect.arrayContaining(["created", "changed", "deleted"]),
    );
    expect(changeSetId).not.toBeNull();
  });

  it("may be changed, when shared, only by their maker or by someone who may share views on its table", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const other = await test.signedIn(generalReader);
    const administrator = await test.signedIn("workforce-administrator");
    const { view } = (
      await share(maker.cookie, "Shared", { search: "a" })
    ).json<Saved>();
    const theirs = (await viewsOf(other.cookie)).find(
      ({ id }) => id === view.id,
    );
    expect(theirs?.canChange).toBe(false);

    const refused = await test.request(
      other.cookie,
      "PUT",
      `/api/views/people/${view.id}`,
      { name: "Mine now" },
    );
    expect(refused.statusCode).toBe(403);
    expect(
      (
        await test.request(
          other.cookie,
          "DELETE",
          `/api/views/people/${view.id}`,
        )
      ).statusCode,
    ).toBe(403);

    const renamed = await test.request(
      administrator.cookie,
      "PUT",
      `/api/views/people/${view.id}`,
      { name: "Shared by all" },
    );
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json<Saved>().view.canChange).toBe(true);

    // Undoing needs the same right, so one who has since lost it cannot undo.
    const { changeSetId } = renamed.json<Saved>();
    await demote(administrator.id);
    expect((await undo(administrator.cookie, changeSetId)).json()).toEqual({
      worded: true,
      error:
        "Only the view's maker, or a role that shares views on its table, can change it.",
    });
    const accounts = await test.signedIn("administrator");
    expect((await save(accounts.cookie, "No", {})).statusCode).toBe(403);
    expect(
      (
        await test.request(
          maker.cookie,
          "PUT",
          "/api/views/people/00000000-0000-4000-8000-000000000000",
          { name: "Gone" },
        )
      ).statusCode,
    ).toBe(404);
  });

  it("are kept from readers who may not see a column they use, who cannot save such a view either", async () => {
    const manager = await test.signedIn("engineering-manager");
    const maker = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const { view } = (
      await share(maker.cookie, "Leaving soon", {
        filters: { endDate: { from: "2026-11-01" } },
      })
    ).json<Saved>();
    expect(
      (await test.historyOf(view.id)).every(({ tier }) => tier === "personal"),
    ).toBe(true);
    expect(
      (await viewsOf(viewer.cookie)).some(({ id }) => id === view.id),
    ).toBe(false);
    expect(
      (
        await test.request(
          viewer.cookie,
          "DELETE",
          `/api/views/people/${view.id}`,
        )
      ).statusCode,
    ).toBe(404);
    expect(
      (await save(viewer.cookie, "Mine", { sort: ["startDate"] })).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
    expect(
      (await save(viewer.cookie, "Unknown", { sort: ["nothing"] })).statusCode,
    ).toBe(400);
    // A maker who sees Personal details without editing them may undo saving a view on them, but
    // not once they no longer see them.
    const { changeSetId } = (
      await save(manager.cookie, "Leaving later", {
        filters: { endDate: { from: "2026-11-01" } },
      })
    ).json<Saved>();
    expect((await undo(manager.cookie, changeSetId)).statusCode).toBe(200);
    const starting = (
      await save(manager.cookie, "Starting soon", {
        filters: { startDate: { from: "2026-11-01" } },
      })
    ).json<Saved>();
    await demote(manager.id);
    expect((await undo(manager.cookie, starting.changeSetId)).statusCode).toBe(
      403,
    );
  });

  it("keep their columns' widths, sending each reader only those of columns they may see", async () => {
    const sharer = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const widths = { preferredName: 240, startDate: 120, gone: 300 };
    const { view } = (
      await share(sharer.cookie, "Wide names", { widths })
    ).json<Saved>();
    expect(view.definition).toEqual({ widths });
    expect(
      (await viewsOf(viewer.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ widths: { preferredName: 240, gone: 300 } });
  });

  it("keep the unit and decimal places each column is shown in, sending them to every reader", async () => {
    const sharer = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const shown = {
      units: { effort: "person-weeks" },
      places: { effort: 1 },
    };
    const { view } = (
      await share(sharer.cookie, "In weeks", shown)
    ).json<Saved>();
    expect(view.definition).toEqual(shown);
    expect(
      (await viewsOf(viewer.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual(shown);
  });

  it("keep whether retired records show, sending it to every reader", async () => {
    const sharer = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const { view } = (
      await share(sharer.cookie, "With retired", { retired: true })
    ).json<Saved>();
    expect(view.definition).toEqual({ retired: true });
    expect(
      (await viewsOf(viewer.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ retired: true });
  });

  it("keep the widths of columns a reader may not see when that reader updates them", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { view } = (
      await share(maker.cookie, "Wide start", {
        widths: { preferredName: 240, startDate: 120 },
      })
    ).json<Saved>();
    await demote(maker.id);
    expect(
      (
        await test.request(
          maker.cookie,
          "PUT",
          `/api/views/people/${view.id}`,
          {
            definition: { widths: { preferredName: 300 } },
          },
        )
      ).statusCode,
    ).toBe(200);
    const other = await test.signedIn("engineering-manager");
    expect(
      (await viewsOf(other.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ widths: { preferredName: 300, startDate: 120 } });
  });

  it("keep the order of their columns, sending each reader only the places of columns they may see", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const order = ["startDate", "preferredName", "gone"];
    const { view } = (
      await share(maker.cookie, "Moved round", { order })
    ).json<Saved>();
    expect(view.definition).toEqual({ order });
    expect(
      (await viewsOf(viewer.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ order: ["preferredName", "gone"] });
  });

  it("keep Start's place for a reader who sees the hiring plan but not Personal data", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const planner = await test.signedIn([
      "people:view",
      "hiring-plan:view",
      "confidential:view",
    ]);
    const order = ["startDate", "endDate", "preferredName"];
    const { view } = (
      await share(maker.cookie, "Start for the plan", { order })
    ).json<Saved>();
    expect(
      (await viewsOf(planner.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ order: ["startDate", "preferredName"] });
  });

  it("keep the places of columns a reader may not see when that reader updates them", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const { view } = (
      await share(maker.cookie, "Start first", {
        order: ["startDate", "preferredName", "employeeId"],
      })
    ).json<Saved>();
    await demote(maker.id);
    expect(
      (
        await change(maker.cookie, view.id, {
          definition: { order: ["employeeId", "preferredName"] },
        })
      ).statusCode,
    ).toBe(200);
    const other = await test.signedIn("engineering-manager");
    expect(
      (await viewsOf(other.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ order: ["startDate", "employeeId", "preferredName"] });
  });

  it("take an order of columns when updated without one before", async () => {
    const { cookie } = await test.signedIn(generalReader);
    const { view } = (await save(cookie, "Plain order", {})).json<Saved>();
    const updated = await change(cookie, view.id, {
      definition: { order: ["employeeId", "preferredName"] },
    });
    expect(updated.json<Saved>().view.definition).toEqual({
      order: ["employeeId", "preferredName"],
    });
  });

  it("keep what they show and the columns they break down by, and are kept from readers who may not see those columns", async () => {
    const sharer = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const general = (
      await save(viewer.cookie, "Metrics open", {
        show: "drafts",
        breakdown: [],
        frozen: 0,
      })
    ).json<Saved>().view;
    expect(general.definition).toEqual({
      show: "drafts",
      breakdown: [],
      frozen: 0,
    });
    expect(
      (await viewsOf(viewer.cookie)).find(({ id }) => id === general.id)
        ?.definition,
    ).toEqual({ show: "drafts", breakdown: [], frozen: 0 });

    const { view } = (
      await share(sharer.cookie, "By start", {
        breakdown: ["startDate", "employeeId"],
      })
    ).json<Saved>();
    expect(
      (await test.historyOf(view.id)).every(({ tier }) => tier === "personal"),
    ).toBe(true);
    expect(
      (await viewsOf(viewer.cookie)).some(({ id }) => id === view.id),
    ).toBe(false);
    expect(
      (await save(viewer.cookie, "Mine", { breakdown: ["endDate"] })).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
    expect(
      (await save(viewer.cookie, "Unknown", { breakdown: ["nothing"] }))
        .statusCode,
    ).toBe(400);
    expect(
      (
        await save(viewer.cookie, "Repeated", {
          breakdown: ["employeeId", "employeeId"],
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await save(viewer.cookie, "By draft", { breakdown: ["draft"] })).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
    expect(
      (
        await save(viewer.cookie, "Three", {
          breakdown: ["employeeId", "preferredName", "draft"],
        })
      ).statusCode,
    ).toBe(400);
  });

  it("keep the column their metrics add up, or nothing, and are kept from readers who may not see it", async () => {
    const sharer = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const adding = { breakdown: ["employeeId"], sum: "employeeId" };
    const mine = (
      await save(viewer.cookie, unique("Adding"), adding)
    ).json<Saved>().view;
    expect(mine.definition).toEqual(adding);
    expect(
      (await viewsOf(viewer.cookie)).find(({ id }) => id === mine.id)
        ?.definition,
    ).toEqual(adding);
    const nothing = { breakdown: ["employeeId"], sum: "" };
    expect(
      (await save(viewer.cookie, unique("Nothing"), nothing)).json<Saved>().view
        .definition,
    ).toEqual(nothing);

    expect(
      (
        await save(viewer.cookie, unique("Unknown"), {
          breakdown: ["employeeId"],
          sum: "nothing",
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await save(viewer.cookie, unique("Unseen"), {
          breakdown: ["employeeId"],
          sum: "endDate",
        })
      ).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
    const { view } = (
      await share(sharer.cookie, unique("Adding ends"), {
        breakdown: ["employeeId"],
        sum: "endDate",
      })
    ).json<Saved>();
    expect(
      (await viewsOf(viewer.cookie)).some(({ id }) => id === view.id),
    ).toBe(false);
  });

  it("may filter on drafts, which every reader may see, since each is sent only the drafts they may see", async () => {
    const viewer = await test.signedIn(generalReader);
    const maker = await test.signedIn("workforce-administrator");
    const { view } = (
      await share(maker.cookie, "Drafts waiting", {
        filters: { draft: { any: ["waiting"], empty: true } },
      })
    ).json<Saved>();
    expect(view.definition).toEqual({
      filters: { draft: { any: ["waiting"], empty: true } },
    });
    expect(
      (await test.historyOf(view.id)).every(({ tier }) => tier === "general"),
    ).toBe(true);
    // Every role that sees people sees the view, however little it sees of them.
    let readers = 0;
    for (const role of roleSchema.options) {
      const { cookie } = await test.signedIn(role);
      const answer = await test.request(cookie, "GET", "/api/views/people");
      if (answer.statusCode !== 200) continue;
      readers += 1;
      expect(
        answer.json<SavedView[]>().find(({ id }) => id === view.id)?.definition,
        role,
      ).toEqual(view.definition);
    }
    expect(readers).toBeGreaterThan(1);
    // Drafts are filtered on, but not sorted on.
    expect(
      (await save(viewer.cookie, "By draft", { sort: ["-draft"] })).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
  });

  it("ignore columns deleted since they were saved", async () => {
    const { cookie } = await test.signedIn("workforce-administrator");
    const list = (
      await test.request(cookie, "POST", "/api/lists", {
        name: "Fictional Levels",
        visibility: "confidential",
      })
    ).json<{ list: List }>().list;
    const [choice] = (
      await test.request(cookie, "POST", `/api/lists/${list.id}/choices`, {
        choices: [{ label: "Fictional Level" }],
      })
    ).json<{ choices: Choice[] }>().choices;
    await test.approveLists();
    const field = (
      await test.request(cookie, "POST", "/api/people/columns", {
        name: "Level",
        listId: list.id,
      })
    ).json<{ field: Field }>().field;
    await test.approveLists();
    const { view } = (
      await share(cookie, "Levels", {
        filters: { [field.id]: { any: [String(choice?.id)] } },
        sort: [field.id],
        breakdown: [field.id],
        grouping: "employeeId",
        thenBy: field.id,
      })
    ).json<Saved>();
    expect(
      (await test.historyOf(view.id)).every(
        ({ tier }) => tier === "confidential",
      ),
    ).toBe(true);
    expect(
      (await test.request(cookie, "DELETE", `/api/people/columns/${field.id}`))
        .statusCode,
    ).toBe(200);
    await test.approveLists();
    // Readers are sent the view without the deleted column, which is not shown to them, though its
    // metrics still show, and the rows are still grouped by the column that's left.
    const viewer = await test.signedIn(generalReader);
    expect(
      (await viewsOf(viewer.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ breakdown: [], grouping: "employeeId" });
    // Its deleted column cannot be saved into it again.
    expect(
      (
        await test.request(cookie, "PUT", `/api/views/people/${view.id}`, {
          definition: view.definition,
        })
      ).statusCode,
    ).toBe(400);
  });

  it("are undone only by those who still see the columns they use, as sensitive as they are now", async () => {
    const administrator = await test.signedIn("workforce-administrator");
    const list = (
      await test.request(administrator.cookie, "POST", "/api/lists", {
        name: "Fictional Teams",
      })
    ).json<{ list: List }>().list;
    await test.approveLists();
    const field = (
      await test.request(administrator.cookie, "POST", "/api/people/columns", {
        name: "Team",
        listId: list.id,
      })
    ).json<{ field: Field }>().field;
    await test.approveLists();
    const viewer = await test.signedIn(generalReader);
    const { view, changeSetId } = (
      await save(viewer.cookie, "By team", { sort: [field.id] })
    ).json<Saved>();
    expect(
      (
        await test.request(
          administrator.cookie,
          "PUT",
          `/api/lists/${list.id}/class`,
          { dataClass: "personal" },
        )
      ).statusCode,
    ).toBe(200);
    expect(
      (await viewsOf(viewer.cookie)).find(({ id }) => id === view.id),
    ).toEqual({
      id: view.id,
      name: "By team",
      missing: { columns: ["Team"], groupings: [] },
    });
    expect((await undo(viewer.cookie, changeSetId)).statusCode).toBe(403);
  });

  it("keep a filter on a release, chosen by its schedule's identifier and its own", async () => {
    const maker = await test.signedIn("product-manager");
    const release =
      "10000000-0000-4000-8000-000000000001 30000000-0000-4000-8000-000000000001";
    const definition = { filters: { release: { any: [release] } } };

    const saved = await test.request(
      maker.cookie,
      "POST",
      "/api/views/features",
      { name: unique("By release"), scope: "personal", definition },
    );

    expect([saved.statusCode, saved.json<Saved>().view.definition]).toEqual([
      201,
      definition,
    ]);
  });

  it("refuses names and views that do not fit", async () => {
    const { cookie } = await test.signedIn(generalReader);
    const refusals = [
      await save(cookie, "   ", {}),
      await save(cookie, "n".repeat(81), {}),
      await save(cookie, "Not a view", "name"),
      await save(cookie, "Bad filter", {
        filters: { employeeId: { from: "2026-02-30" } },
      }),
      await save(cookie, "Bad sort", { sort: ["a b"] }),
      await test.request(cookie, "PUT", "/api/views/people/not-a-view", {
        name: "Fictional",
      }),
    ];
    expect(refusals.map(({ statusCode }) => statusCode)).toEqual([
      400, 400, 400, 400, 400, 400,
    ]);
  });
});
