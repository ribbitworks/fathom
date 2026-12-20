// SPDX-License-Identifier: Apache-2.0

// Tests for People's built-in columns in saved views, against a PostgreSQL server of their own.

import { builtInColumnNames, type List } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generalApprover, generalReader, moveClass } from "./test-app.ts";
import {
  closeViewTests,
  startViewTests,
  test,
  type Saved,
  viewsOf,
  save,
} from "./test-saved-views.ts";

beforeAll(startViewTests);

afterAll(closeViewTests);

describe("built-in columns in saved views", () => {
  it("are each kept in a saved view and read back", async () => {
    const { cookie } = await test.signedIn("workforce-administrator");
    const definition = {
      filters: Object.fromEntries(
        [...builtInColumnNames.keys()].map((key) => [key, { empty: true }]),
      ),
    };
    const { view } = (
      await save(cookie, "Every built-in column", definition)
    ).json<Saved>();
    expect(view.definition).toEqual(definition);
    expect(
      (await viewsOf(cookie)).find(({ id }) => id === view.id)?.definition,
    ).toEqual(definition);
  });

  it("on State are saved and read back by readers who see only General details", async () => {
    const administrator = await test.signedIn("workforce-administrator");
    const states = (
      await test.request(administrator.cookie, "GET", "/api/lists")
    )
      .json<{ lists: List[] }>()
      .lists.find(({ builtIn }) => builtIn === "hiring-states")
      ?.choices.filter(
        ({ meaning }) => meaning === "proposed" || meaning === "open",
      );
    const hiringPlan = {
      filters: { stateId: { any: (states ?? []).map(({ id }) => id) } },
    };
    expect(hiringPlan.filters.stateId.any).not.toHaveLength(0);
    const viewer = await test.signedIn(generalReader);
    const { view } = (
      await save(viewer.cookie, "Hiring plan", hiringPlan)
    ).json<Saved>();
    expect(await viewsOf(viewer.cookie)).toContainEqual({
      ...view,
      definition: hiringPlan,
    });
  });

  it("on managers and teams are saved by readers who see only General details", async () => {
    const viewer = await test.signedIn(generalReader);
    const response = await save(viewer.cookie, "By manager", {
      filters: { isManager: { empty: true } },
      sort: ["managerId"],
      breakdown: ["team"],
    });
    expect(response.statusCode).toBe(201);
  });

  it.each(["teamName", "expected"])(
    "on %s, no longer one of People's columns, are refused",
    async (key) => {
      const { cookie } = await test.signedIn("workforce-administrator");
      expect(
        (await save(cookie, "By a former column", { sort: [key] })).json(),
      ).toEqual({
        worded: true,
        error: "Choose only columns this role can see.",
      });
    },
  );

  it("on Reporting since are kept from readers who do not see Personal details", async () => {
    const administrator = await test.signedIn("workforce-administrator");
    const { view } = (
      await save(administrator.cookie, "Reporting since", {
        sort: ["managerFrom"],
      })
    ).json<Saved>();
    const viewer = await test.signedIn(generalReader);
    expect(
      (await viewsOf(viewer.cookie)).some(({ id }) => id === view.id),
    ).toBe(false);
  });

  it("on Next change are refused to readers who do not see End date, and saved by those who do", async () => {
    const dates = (key: string) => `/api/data-classes/${key}`;
    await moveClass(test, dates("startDate"), "general");
    try {
      const viewer = await test.signedIn(generalApprover);
      const byNext = { sort: ["nextChange"] };
      expect((await save(viewer.cookie, "Next", byNext)).json()).toEqual({
        worded: true,
        error: "Choose only columns this role can see.",
      });
      await moveClass(test, dates("endDate"), "general");
      expect((await save(viewer.cookie, "Next", byNext)).statusCode).toBe(201);
    } finally {
      await moveClass(test, dates("startDate"), "personal");
      await moveClass(test, dates("endDate"), "personal");
    }
  });

  it("on Reporting since are refused to readers who do not see Personal details", async () => {
    const viewer = await test.signedIn(generalReader);
    expect(
      (await save(viewer.cookie, "Since", { sort: ["managerFrom"] })).json(),
    ).toEqual({
      worded: true,
      error: "Choose only columns this role can see.",
    });
  });
});
