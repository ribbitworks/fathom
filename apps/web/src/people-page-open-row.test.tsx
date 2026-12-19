// SPDX-License-Identifier: Apache-2.0

// Tests for the People page's row marked as the person whose details are open beside its table, and
// for details, a menu or an edit drawing only its own row again, with the server's responses simulated.

import { act, fireEvent, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { editor, peopleAnswer } from "./people-note-fixtures.ts";
import { cell, openPeople } from "./test-people-page.tsx";
import { rowMenu } from "./test-projects-page.tsx";
import { recordsRedrawn, typeThenCancel } from "./test-redrawn-rows.ts";
import {
  positions,
  renderApp,
  serverAnswers,
  openDetailsOf,
} from "./test-support.tsx";
import { markedUntilClosed } from "./test-open-row.tsx";

vi.mock("./grid-row.tsx", async (actual) =>
  (await import("./test-redrawn-rows.ts")).countingRows(await actual()),
);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a person's row", () => {
  it("is marked while the person's details are open, until they close", async () => {
    // Given Avery's details open beside a table of two people
    serverAnswers({
      "GET /api/session": editor,
      "GET /api/people": peopleAnswer(),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
    });
    renderApp("/people?open=E1");
    await screen.findByRole("grid", { name: "People" });
    // Then Avery's row alone is marked, until the details close
    await markedUntilClosed("Avery Fictional");
  });
});

describe("People's rows", () => {
  const openDetails = async () => {
    await openDetailsOf("Avery Fictional");
    await screen.findByRole("region", { name: "Avery Fictional" });
  };

  it("are drawn again only where details open, though they read the people again", async () => {
    await openPeople();
    expect(await recordsRedrawn(openDetails)).toEqual(["p1"]);
  });

  it("are drawn again only where details close", async () => {
    await openPeople();
    await openDetails();
    expect(
      await recordsRedrawn(() => markedUntilClosed("Avery Fictional")),
    ).toEqual(["p1"]);
  });

  it("are drawn again only where a menu opens", async () => {
    await openPeople();
    expect(await recordsRedrawn(() => rowMenu("Avery Fictional"))).toEqual([
      "p1",
    ]);
  });

  it("are drawn again only where a menu opens from the keyboard", async () => {
    await openPeople();
    act(() => {
      cell("p1", "preferredName").focus();
    });
    expect(
      await recordsRedrawn(async () => {
        await userEvent.keyboard("{Shift>}{F10}{/Shift}");
        return screen.findByRole("menu");
      }),
    ).toEqual(["p1"]);
  });

  it("are drawn again only where a menu opens from a right-click", async () => {
    await openPeople();
    expect(
      await recordsRedrawn(async () => {
        fireEvent.contextMenu(cell("p1", "preferredName"));
        return screen.findByRole("menu");
      }),
    ).toEqual(["p1"]);
  });

  it("are drawn again only where a cell is edited", async () => {
    await openPeople();
    expect(
      await recordsRedrawn(() => typeThenCancel(cell("p1", "preferredName"))),
    ).toEqual(["p1"]);
  });
});
