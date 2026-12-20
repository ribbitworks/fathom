// SPDX-License-Identifier: Apache-2.0

// Tests for saved views of every table besides People, and every starting role on each, against a
// PostgreSQL server of their own.

import {
  type ListedView,
  type Role,
  roleSchema,
  viewPageOf,
  type ViewTable,
  fixedViewTableSchema,
} from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generalReader, missingRecord, unique } from "./test-app.ts";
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
  undo,
  features,
  capacityViews,
  accounts,
  chart,
  nameOf,
  onTable,
  capacityReader,
} from "./test-saved-views.ts";

beforeAll(startViewTests);

afterAll(closeViewTests);

describe("views of every table", () => {
  it("are saved, listed, renamed, updated, and deleted on a table besides People", async () => {
    const { cookie } = await test.signedIn(generalReader);
    const definition = {
      search: "fictional",
      grouping: "status",
      hidden: ["size"],
      choices: { hide: ["status"] },
      onTimeline: ["F-2.0", "F-1.1"],
    };
    const made = await features.save(cookie, unique("Board"), definition);
    expect(made.statusCode).toBe(201);
    const { view } = made.json<Saved>();
    expect(view.definition).toEqual(definition);
    expect(await features.list(cookie)).toContainEqual(view);

    const renamed = await features.change(cookie, view.id, { name: "Ours" });
    expect(renamed.statusCode).toBe(200);
    const updated = await features.change(cookie, view.id, {
      definition: { choices: { hide: ["size"] } },
    });
    expect(updated.json<Saved>().view).toMatchObject({
      name: "Ours",
      definition: { choices: { hide: ["size"] } },
    });

    expect((await features.remove(cookie, view.id)).statusCode).toBe(200);
    expect((await features.list(cookie)).some(({ id }) => id === view.id)).toBe(
      false,
    );
  });

  it("answers that a table keeping no views is no such page", async () => {
    const { cookie } = await test.signedIn("administrator");
    for (const [method, url] of [
      ["GET", "/api/views/settings"],
      ["POST", "/api/views/settings"],
      ["DELETE", `/api/views/settings/${missingRecord}`],
    ] as const) {
      const response = await test.request(cookie, method, url, {
        name: "Mine",
        scope: "personal",
        definition: {},
      });
      expect(response.statusCode, url).toBe(404);
      expect(response.json(), url).toEqual({
        worded: true,
        error: "There is no such page.",
      });
    }
  });

  it("are kept from a role that doesn't open their page, and named only on their own table", async () => {
    const { cookie } = await test.signedIn(generalReader);
    expect((await test.request(cookie, "GET", accounts.path)).statusCode).toBe(
      403,
    );
    expect((await accounts.save(cookie, "Mine", {})).statusCode).toBe(403);

    const { view } = (await save(cookie, unique("People's"), {})).json<Saved>();
    expect(
      (await features.change(cookie, view.id, { name: "Moved" })).statusCode,
    ).toBe(404);
    expect((await features.remove(cookie, view.id)).statusCode).toBe(404);
    expect((await features.list(cookie)).some(({ id }) => id === view.id)).toBe(
      false,
    );
  });

  it("refuse choices their page doesn't offer", async () => {
    const { cookie } = await test.signedIn(generalReader);
    for (const [table, choices] of [
      ["features", { from: "2026-01-01" }],
      ["features", { mode: "timeline" }],
      ["people", { mode: "board" }],
    ] as const) {
      const response = await onTable(table).save(cookie, "Choices", {
        choices,
      });
      expect(response.json(), table).toEqual({
        worded: true,
        error: "Choose only what this page offers.",
      });
    }
  });

  it("keep the Org chart's teams, levels and team shown alone, refusing a team by Employee ID", async () => {
    const { cookie } = await test.signedIn("engineering-manager");
    const choices = {
      teams: "feature",
      levels: "all",
      team: "6a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d",
    };
    const response = await chart.save(cookie, unique("Chart"), { choices });
    expect(response.statusCode).toBe(201);
    const { view } = response.json<Saved>();
    expect(view.definition).toEqual({ choices });
    expect(await chart.list(cookie)).toContainEqual(view);

    expect(
      (
        await chart.save(cookie, unique("By ID"), {
          choices: { team: "E-1042" },
        })
      ).json(),
    ).toEqual({ worded: true, error: "Choose only what this page offers." });
  });

  it("keep each of Drafts' tabs, reading each back, and refuse any other choice", async () => {
    const { cookie } = await test.signedIn("engineering-director");
    const drafts = onTable("drafts");
    for (const tab of ["decide", "unpublished", "all"]) {
      const response = await drafts.save(cookie, unique("Drafts"), {
        choices: { tab },
      });
      expect(response.statusCode, tab).toBe(201);
      const { view } = response.json<Saved>();
      expect(view.definition).toEqual({ choices: { tab } });
      expect(await drafts.list(cookie)).toContainEqual(view);
    }
    for (const choices of [{ decide: "mine" }, { tab: "mine" }]) {
      expect(
        (await drafts.save(cookie, unique("Old"), { choices })).json(),
      ).toEqual({ worded: true, error: "Choose only what this page offers." });
    }
  });

  it("keep whether Releases shows shipped releases, and nothing else in its place", async () => {
    // Given someone who sees the plan
    const { cookie } = await test.signedIn(generalReader);
    const releases = onTable("releases");

    // When views are saved with shipped releases shown, and set some other way
    const shown = await releases.save(cookie, unique("Shipped"), {
      choices: { shipped: "shown" },
    });
    const other = await releases.save(cookie, unique("Other"), {
      choices: { shipped: "hidden" },
    });

    // Then the first is kept as asked, and the second refused
    expect([shown.json<Saved>().view.definition, other.json()]).toEqual([
      { choices: { shipped: "shown" } },
      { worded: true, error: "Choose only what this page offers." },
    ]);
  });

  it("keep whether Cycles shows past and later cycles, and nothing else in its place", async () => {
    // Given someone who sees the plan
    const { cookie } = await test.signedIn(generalReader);
    const cycles = onTable("cycles");

    // When views are saved with past cycles shown, and with shipped releases, which Cycles doesn't
    // keep
    const shown = await cycles.save(cookie, unique("Past"), {
      choices: { past: "shown", later: "shown" },
    });
    const other = await cycles.save(cookie, unique("Other"), {
      choices: { shipped: "shown" },
    });

    // Then the first is kept as asked, and the second refused
    expect([shown.json<Saved>().view.definition, other.json()]).toEqual([
      { choices: { past: "shown", later: "shown" } },
      { worded: true, error: "Choose only what this page offers." },
    ]);
  });

  it("keep names unique within each table, allowing one name on two tables", async () => {
    const { cookie } = await test.signedIn(generalReader);
    const name = unique("Mine");
    expect((await save(cookie, name, {})).statusCode).toBe(201);
    expect((await features.save(cookie, name, {})).statusCode).toBe(201);
    expect(
      (await features.save(cookie, name.toUpperCase(), {})).json(),
    ).toEqual({ worded: true, error: "Another view has that name." });
  });

  it("keep their grouping and send it, and are kept from readers who can't see the column grouped by", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const { view } = (
      await share(maker.cookie, unique("By end"), { grouping: "endDate" })
    ).json<Saved>();
    expect(view.definition).toEqual({ grouping: "endDate" });
    expect(await viewsOf(maker.cookie)).toContainEqual(view);
    expect(
      (await test.historyOf(view.id)).every(({ tier }) => tier === "personal"),
    ).toBe(true);
    expect(
      (await viewsOf(viewer.cookie)).some(({ id }) => id === view.id),
    ).toBe(false);
    expect(
      (await save(viewer.cookie, "By end", { grouping: "endDate" })).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
    expect(
      (await save(maker.cookie, "Unknown", { grouping: "nothing" })).statusCode,
    ).toBe(400);
  });

  it("keep a second grouping and the groups' order and send them, and are kept from readers who can't see the column it groups by", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const viewer = await test.signedIn(generalReader);
    const definition = {
      grouping: "employeeId",
      thenBy: "endDate",
      groupsReversed: true as const,
    };
    const { view } = (
      await share(maker.cookie, unique("Then by end"), definition)
    ).json<Saved>();
    expect(view.definition).toEqual(definition);
    expect(
      (await test.historyOf(view.id)).every(({ tier }) => tier === "personal"),
    ).toBe(true);
    expect(
      (await viewsOf(viewer.cookie)).some(({ id }) => id === view.id),
    ).toBe(false);
    expect(
      (await save(viewer.cookie, "Then by end", definition)).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
    expect(
      (
        await save(maker.cookie, "Unknown", {
          grouping: "employeeId",
          thenBy: "nothing",
        })
      ).statusCode,
    ).toBe(400);
  });

  it("group Capacity's people by manager under another grouping only for readers who see the data it needs", async () => {
    const maker = await test.signedIn([
      ...capacityReader,
      "confidential:view",
      "allocations:edit",
    ]);
    const viewer = await test.signedIn(capacityReader);
    const definition = { grouping: "feature-team", thenBy: "manager" };
    const shared = (
      await capacityViews.save(
        maker.cookie,
        unique("Shared teams then managers"),
        definition,
        "shared",
      )
    ).json<Saved>().view;
    expect(
      (await capacityViews.list(viewer.cookie)).some(
        ({ id }) => id === shared.id,
      ),
    ).toBe(false);
    const { view } = (
      await capacityViews.save(
        maker.cookie,
        unique("Teams then managers"),
        definition,
      )
    ).json<Saved>();
    expect(
      (await test.historyOf(view.id)).every(
        ({ tier }) => tier === "confidential",
      ),
    ).toBe(true);
    expect(
      (
        await capacityViews.save(viewer.cookie, "Then by manager", definition)
      ).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
    await test.holdOnly(maker.id, capacityReader);
    expect(await capacityViews.list(maker.cookie)).toContainEqual({
      id: view.id,
      name: view.name,
      missing: { columns: [], groupings: ["Manager"] },
    });
  });

  it("group Capacity's people by manager only for readers who see the data it needs", async () => {
    const maker = await test.signedIn([
      ...capacityReader,
      "confidential:view",
      "allocations:edit",
    ]);
    const viewer = await test.signedIn(capacityReader);
    const { view } = (
      await capacityViews.save(
        maker.cookie,
        unique("By manager"),
        { grouping: "manager" },
        "shared",
      )
    ).json<Saved>();
    expect(await capacityViews.list(maker.cookie)).toContainEqual(view);
    expect(
      (await test.historyOf(view.id)).every(
        ({ tier }) => tier === "confidential",
      ),
    ).toBe(true);
    expect(
      (await capacityViews.list(viewer.cookie)).some(
        ({ id }) => id === view.id,
      ),
    ).toBe(false);
    expect(
      (
        await capacityViews.save(viewer.cookie, "By manager", {
          grouping: "manager",
        })
      ).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
  });

  it("send each reader only the hidden columns they can see, keeping the others when that reader updates them", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const sharer = await test.signedIn([...generalReader, "people:edit"]);
    const { view } = (
      await share(maker.cookie, unique("Hiding"), {
        hidden: ["endDate", "employeeId"],
      })
    ).json<Saved>();
    const sent = (await viewsOf(sharer.cookie)).find(
      ({ id }) => id === view.id,
    );
    expect(sent?.definition).toEqual({ hidden: ["employeeId"] });

    await change(sharer.cookie, view.id, {
      definition: { hidden: ["preferredName"] },
    });
    expect(
      (await viewsOf(maker.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ hidden: ["endDate", "preferredName"] });
  });

  it("send each reader only the columns shown that they can see, keeping the others when that reader updates them", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const sharer = await test.signedIn([...generalReader, "people:edit"]);
    const { view } = (
      await share(maker.cookie, unique("Showing"), {
        shown: ["endDate", "employeeId"],
      })
    ).json<Saved>();
    const sent = (await viewsOf(sharer.cookie)).find(
      ({ id }) => id === view.id,
    );
    expect(sent?.definition).toEqual({ shown: ["employeeId"] });

    await change(sharer.cookie, view.id, {
      definition: { shown: ["preferredName"] },
    });
    expect(
      (await viewsOf(maker.cookie)).find(({ id }) => id === view.id)
        ?.definition,
    ).toEqual({ shown: ["endDate", "preferredName"] });
  });

  it("send their maker a personal view they can no longer use by name and what's missing, to rename or delete alone", async () => {
    // Given a maker who saves views on Personal columns, and another's shared view on one
    const maker = await test.signedIn([...generalReader, "personal:view"]);
    const other = await test.signedIn("workforce-administrator");
    const filtered = (
      await save(maker.cookie, unique("Starting"), {
        filters: { startDate: { from: "2026-11-01" } },
        sort: ["endDate"],
      })
    ).json<Saved>().view;
    const grouped = (
      await save(maker.cookie, unique("Grouped"), { grouping: "endDate" })
    ).json<Saved>().view;
    const theirs = (
      await share(other.cookie, unique("Theirs"), { sort: ["endDate"] })
    ).json<Saved>().view;

    // When the maker's role no longer sees Personal data
    await test.holdOnly(maker.id, generalReader);

    // Then their own views come by name and what's missing, and the other's not at all
    const listed = await viewsOf(maker.cookie);
    expect(listed).toContainEqual({
      id: filtered.id,
      name: filtered.name,
      missing: {
        columns: [nameOf("startDate"), nameOf("endDate")],
        groupings: [],
      },
    });
    expect(listed).toContainEqual({
      id: grouped.id,
      name: grouped.name,
      missing: { columns: [], groupings: [nameOf("endDate")] },
    });
    expect(listed.some(({ id }) => id === theirs.id)).toBe(false);

    // And they may rename or delete one, but not change or share it
    for (const body of [{ definition: {} }, { scope: "shared" }]) {
      expect(
        (await change(maker.cookie, filtered.id, body)).statusCode,
        JSON.stringify(body),
      ).toBe(404);
    }
    const renamed = await change(maker.cookie, filtered.id, {
      name: "Renamed",
    });
    expect(renamed.json<{ view: ListedView }>().view).toEqual({
      id: filtered.id,
      name: "Renamed",
      missing: {
        columns: [nameOf("startDate"), nameOf("endDate")],
        groupings: [],
      },
    });
    // Its history holds the columns the role can't see, so renaming it can't be undone
    expect(
      (
        await undo(
          maker.cookie,
          renamed.json<{ changeSetId: string }>().changeSetId,
        )
      ).statusCode,
    ).toBe(403);
    expect((await remove(maker.cookie, filtered.id)).statusCode).toBe(200);
    expect((await remove(other.cookie, grouped.id)).statusCode).toBe(404);
  });

  it("keep a view on Feature teams from readers who don't see feature teams, naming it as what's missing", async () => {
    // Given a maker who sees feature teams, with a view grouped by them and one filtering them
    const maker = await test.signedIn(generalReader);
    const grouped = (
      await save(maker.cookie, unique("By feature team"), {
        grouping: "featureTeams",
      })
    ).json<Saved>().view;
    const filtered = (
      await save(maker.cookie, unique("Sorted by feature team"), {
        sort: ["featureTeams"],
      })
    ).json<Saved>().view;
    expect(await viewsOf(maker.cookie)).toContainEqual(grouped);

    // When the maker's role no longer sees feature teams
    await test.holdOnly(
      maker.id,
      generalReader.filter((permission) => permission !== "feature-teams:view"),
    );

    // Then each comes by name with Feature teams missing, and none can be saved on them
    const listed = await viewsOf(maker.cookie);
    expect(listed).toContainEqual({
      id: grouped.id,
      name: grouped.name,
      missing: { columns: [], groupings: ["Feature teams"] },
    });
    expect(listed).toContainEqual({
      id: filtered.id,
      name: filtered.name,
      missing: { columns: ["Feature teams"], groupings: [] },
    });
    expect(
      (
        await save(maker.cookie, unique("Again"), { grouping: "featureTeams" })
      ).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
  });

  it("name a grouping whose data the maker no longer sees as what's missing", async () => {
    const maker = await test.signedIn([...capacityReader, "confidential:view"]);
    const { view } = (
      await capacityViews.save(maker.cookie, unique("Managers"), {
        grouping: "manager",
      })
    ).json<Saved>();
    await test.holdOnly(maker.id, capacityReader);
    expect(await capacityViews.list(maker.cookie)).toContainEqual({
      id: view.id,
      name: view.name,
      missing: { columns: [], groupings: ["Manager"] },
    });
  });

  it("are shared on Accounts by those who may edit administration, not by those who may change configuration", async () => {
    const administrator = await test.signedIn("administrator");
    expect(
      (
        await accounts.save(
          administrator.cookie,
          unique("Deactivated"),
          {},
          "shared",
        )
      ).statusCode,
    ).toBe(201);
    const configurer = await test.signedIn([
      "administration:view",
      "configuration:edit",
    ]);
    expect(
      (await accounts.save(configurer.cookie, "Ours", {}, "shared")).json(),
    ).toEqual({
      worded: true,
      error: "This role can't save shared views on this table.",
    });
    expect(
      (await accounts.save(configurer.cookie, unique("Mine"), {})).statusCode,
    ).toBe(201);
  });
});

describe("every starting role on every view table", () => {
  const everyoneButAdministrator = roleSchema.options.filter(
    (role) => role !== "administrator",
  );
  const seesConfiguration: readonly Role[] = [
    "product-manager",
    "feature-lead",
    "project-manager",
    "engineering-manager",
    "engineering-director",
    "workforce-administrator",
    "executive",
  ];
  // Who shares each table's views: those who edit its records, as the Roles page sets out.
  const configurers: readonly Role[] = [
    "engineering-director",
    "workforce-administrator",
  ];
  const peopleEditors = configurers;
  const featureEditors: readonly Role[] = [
    "product-manager",
    "feature-lead",
    "project-manager",
    "engineering-manager",
    "engineering-director",
  ];
  const planEditors: readonly Role[] = [
    "product-manager",
    "project-manager",
    "engineering-manager",
    "engineering-director",
  ];
  // Schedules are edited with Edit Plan or Edit Configuration.
  const scheduleEditors: readonly Role[] = [
    ...planEditors,
    "workforce-administrator",
  ];
  const teamEditors: readonly Role[] = [
    "feature-lead",
    "engineering-manager",
    "engineering-director",
    "workforce-administrator",
  ];
  const allocationEditors: readonly Role[] = [
    "engineering-manager",
    "engineering-director",
  ];
  const classifiers: readonly Role[] = [
    "engineering-director",
    "workforce-administrator",
  ];
  // Who opens each table's page, and who of them shares its views.
  const expected: Record<
    ViewTable,
    { opens: readonly Role[]; shares: readonly Role[] }
  > = {
    people: { opens: everyoneButAdministrator, shares: peopleEditors },
    features: { opens: everyoneButAdministrator, shares: featureEditors },
    activities: { opens: everyoneButAdministrator, shares: featureEditors },
    projects: { opens: everyoneButAdministrator, shares: planEditors },
    proposals: { opens: everyoneButAdministrator, shares: planEditors },
    customers: { opens: everyoneButAdministrator, shares: planEditors },
    milestones: { opens: everyoneButAdministrator, shares: planEditors },
    releases: { opens: everyoneButAdministrator, shares: featureEditors },
    cycles: { opens: everyoneButAdministrator, shares: scheduleEditors },
    "release-streams": {
      opens: everyoneButAdministrator,
      shares: scheduleEditors,
    },
    lists: { opens: seesConfiguration, shares: configurers },
    "feature-assignments": {
      opens: everyoneButAdministrator,
      shares: teamEditors,
    },
    capacity: {
      opens: everyoneButAdministrator,
      shares: allocationEditors,
    },
    "org-chart": { opens: everyoneButAdministrator, shares: peopleEditors },
    drafts: { opens: everyoneButAdministrator, shares: configurers },
    accounts: {
      opens: ["engineering-director", "executive", "administrator"],
      shares: ["administrator"],
    },
    roles: {
      opens: ["engineering-director", "executive", "administrator"],
      shares: ["administrator"],
    },
    "data-classes": { opens: classifiers, shares: classifiers },
  };

  it.each(
    roleSchema.options.flatMap((role) =>
      fixedViewTableSchema.options.map((table) => [role, table] as const),
    ),
  )(
    "%s on %s reads, saves, shares, changes, and deletes only as its page and sharing allow",
    async (role, table) => {
      // Given someone in the role, and what it opens and shares
      const { cookie } = await test.signedIn(role);
      // The table is always one of the fixed tables.
      // eslint-disable-next-line security/detect-object-injection
      const { opens: openers, shares: tableSharers } = expected[table];
      const opens = openers.includes(role);
      const sharing = tableSharers.includes(role);
      const views = onTable(table);

      // When they read, save, share, change, and delete
      const read = await test.request(cookie, "GET", views.path);
      const saved = await views.save(cookie, unique("Mine"), {});
      const shared = await views.save(cookie, unique("Ours"), {}, "shared");
      const remembered = await test.request(
        cookie,
        "PUT",
        `/api/last-views/${viewPageOf(table)}`,
        { table, definition: {} },
      );

      // Then each is allowed only as the page and sharing allow, and so is keeping its last view
      expect(read.statusCode).toBe(opens ? 200 : 403);
      expect(saved.statusCode).toBe(opens ? 201 : 403);
      expect(shared.statusCode).toBe(sharing ? 201 : 403);
      expect(remembered.statusCode).toBe(opens ? 204 : 403);
      if (!opens) return;
      const { view } = saved.json<Saved>();
      expect(
        (await views.change(cookie, view.id, { name: unique("Renamed") }))
          .statusCode,
      ).toBe(200);
      expect(
        (await views.change(cookie, view.id, { scope: "shared" })).statusCode,
      ).toBe(sharing ? 200 : 403);
      expect((await views.remove(cookie, view.id)).statusCode).toBe(200);

      // And someone else's shared view is renamed or deleted only by those who share the table's
      // views; every table has someone who does.
      const other = await test.signedIn(tableSharers[0] as Role);
      const { view: theirs } = (
        await views.save(other.cookie, unique("Theirs"), {}, "shared")
      ).json<Saved>();
      expect(
        (await views.change(cookie, theirs.id, { name: unique("Renamed") }))
          .statusCode,
      ).toBe(sharing ? 200 : 403);
      expect((await views.remove(cookie, theirs.id)).statusCode).toBe(
        sharing ? 200 : 403,
      );
    },
  );
});
