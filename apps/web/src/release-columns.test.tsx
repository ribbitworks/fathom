// SPDX-License-Identifier: Apache-2.0

// Tests for the columns added to Releases, with the server's responses simulated: their values in
// the table and a release's details, changing one there, adding a column, and giving a new release
// values in them.

import type { Field, Permission } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { choose } from "./test-release-dialogs.tsx";
import {
  changeSetId,
  inStream,
  openPage,
  openRelease,
  release,
  releasePanel,
  releasePath,
  rowTexts,
  setUpEachTest,
} from "./test-release-tab.tsx";
import { fictionalRelease, streamsAnswer } from "./test-releases.ts";
import {
  bodyOf,
  detailValue,
  featureDraft,
  fictionalUser,
  noPlanColumns,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

setUpEachTest();

const theme: Field = {
  id: "40000000-0000-4000-8000-000000000001",
  keyNumber: 1,
  name: "Theme",
  type: "text",
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
  table: "releases",
};
const columned = (field: Field = theme) => ({
  canEditReleases: true,
  releaseColumns: { ...noPlanColumns, fields: [field], order: [field.id] },
});
const as = (...permissions: Permission[]) => ({
  "GET /api/session": () => Response.json({ ...fictionalUser, permissions }),
  "GET /api/lists": () => Response.json({ lists: [] }),
});
const titled = fictionalRelease({
  texts: { [theme.id]: "Quieter alerts" },
  draft: featureDraft({
    changed: [theme.id],
    live: { texts: { [theme.id]: "Faster search" } },
  }),
});

describe("a column added to Releases", () => {
  it("shows its value in the table and the details, with the live one under a drafted one", async () => {
    await openRelease(inStream(titled), { can: columned() });

    expect(rowTexts()[0]).toContain(
      "Quieter alerts, Draft: changed from “Faster search”",
    );
    expect(detailValue("Theme", releasePanel())).toBe(
      "Quieter alerts, Draft: changed from “Faster search”Faster search, live",
    );
  });

  it.each([
    ["live", "Faster search"],
    ["drafts", "Quieter alerts"],
  ])("shows its value under %s alone as %s", async (show, value) => {
    await openPage(inStream(titled), {
      path: `/releases?show=${show}`,
      can: columned(),
    });

    expect(rowTexts()).toHaveLength(1);
    expect(rowTexts()[0]).toContain(value);
  });

  it("takes a value from its pencil in a release's details, and not in its cell", async () => {
    let shown = release;
    const { fetch } = await openRelease(inStream(release), {
      answers: {
        "GET /api/release-streams": () =>
          streamsAnswer(inStream(shown), columned())(),
        [`PUT ${releasePath}/values`]: () => {
          shown = titled;
          return Response.json({ stream: inStream(shown)[0], changeSetId });
        },
      },
    });

    await userEvent.click(
      within(releasePanel()).getByRole("button", { name: "Change Theme" }),
    );
    await userEvent.type(
      within(releasePanel()).getByRole("textbox", { name: "Theme" }),
      "Quieter alerts{Enter}",
    );

    const cell = await screen.findByRole("gridcell", {
      name: /Quieter alerts/u,
    });
    expect(cell.getAttribute("aria-readonly")).toBe("true");
    await waitFor(() => {
      expect(bodyOf(fetch, "PUT", `${releasePath}/values`)).toEqual([
        { texts: { [theme.id]: "Quieter alerts" } },
      ]);
    });
  });

  it("shows an effort in the unit chosen, once its conversions can be read", async () => {
    // Given an Effort column shown in person-days, its conversions failing to load
    let fails = true;
    const effort: Field = { ...theme, type: "effort" };
    serverAnswers({
      ...as("features:view", "plan:view"),
      "GET /api/release-streams": streamsAnswer(
        inStream(fictionalRelease({ efforts: { [effort.id]: 20 } })),
        columned(effort),
      ),
      "GET /api/effort-conversions": () =>
        fails
          ? Response.json(
              { worded: true, error: "Fictional failure" },
              { status: 400 },
            )
          : Response.json({ hoursPerDay: 8, daysPerWeek: 5, daysPerMonth: 20 }),
    });
    const units = JSON.stringify({ [effort.id]: "person-days" });
    renderApp(`/releases?units=${encodeURIComponent(units)}`);
    const again = await screen.findByRole("button", { name: "Try again" });

    // When they are read again, then the amount is in person-days
    fails = false;
    await userEvent.click(again);
    expect(
      await screen.findByRole("gridcell", { name: /2\.5 person-days/u }),
    ).toBeDefined();
  });

  it("is asked for in New release, which refuses a required one left empty", async () => {
    const { fetch } = await openPage(inStream(), {
      can: columned({ ...theme, required: true }),
    });
    await userEvent.click(screen.getByRole("button", { name: "New release" }));
    const dialog = await screen.findByRole("dialog", { name: "New release" });
    const make = within(dialog).getByRole("button", { name: "Make release" });
    await choose("Schedule", "Fictional Majors");
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Fictional Two",
    );
    await choose("First cycle", "27.2 (Apr 1 to Jun 30, 2027)");

    await userEvent.click(make);

    const box = within(dialog).getByRole("textbox", { name: "Theme" });
    await waitFor(() => {
      expect(document.activeElement).toBe(box);
    });
    expect(within(dialog).getByText(/Theme/u, { selector: "p" })).toBeDefined();
    await userEvent.type(box, "Quieter alerts");
    await userEvent.click(make);
    await waitFor(() => {
      expect(
        bodyOf(fetch, "POST", releasePath.replace(/\/[^/]+$/u, "")),
      ).toMatchObject([
        {
          name: "Fictional Two",
          texts: { [theme.id]: "Quieter alerts" },
        },
      ]);
    });
  });

  it("offers an effort's units in New release", async () => {
    await openPage(inStream(), {
      can: columned({ ...theme, type: "effort" }),
      answers: {
        "GET /api/effort-conversions": () =>
          Response.json({ hoursPerDay: 8, daysPerWeek: 5, daysPerMonth: 20 }),
      },
    });
    await userEvent.click(screen.getByRole("button", { name: "New release" }));
    const dialog = await screen.findByRole("dialog", { name: "New release" });

    await userEvent.selectOptions(
      await within(dialog).findByRole("combobox", { name: "Theme unit" }),
      "Person-days",
    );
    expect(
      within(dialog).getByRole("textbox", { name: "Theme in person-days" }),
    ).toBeDefined();
  });

  it("is added through New column by those who edit features and see people", async () => {
    let added = false;
    const { fetch } = await openPage(inStream(release), {
      answers: {
        ...as("features:view", "features:edit", "people:view"),
        "GET /api/release-streams": () =>
          streamsAnswer(inStream(release), added ? columned() : {})(),
        "POST /api/releases/columns": () => {
          added = true;
          return Response.json({ field: theme, changeSetId }, { status: 201 });
        },
      },
    });
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: "New column",
    });
    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });

    await userEvent.click(button);
    const dialog = await screen.findByRole("dialog", { name: "New column" });
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Theme",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );

    expect(
      await screen.findByRole("columnheader", { name: /^Theme/u }),
    ).toBeDefined();
    expect(bodyOf(fetch, "POST", "/api/releases/columns")).toMatchObject([
      { name: "Theme", type: "text" },
    ]);
  });

  it("can't be added by a role that edits features but doesn't see people", async () => {
    await openPage(inStream(release), {
      answers: as("features:view", "features:edit"),
    });

    expect(screen.queryByRole("button", { name: "New column" })).toBeNull();
  });

  it("is changed from its heading's menu by those who may", async () => {
    await openPage(inStream(release), {
      can: columned(),
      answers: as("features:view", "features:edit", "people:view"),
    });

    await userEvent.click(
      within(screen.getByRole("columnheader", { name: /^Theme/u })).getByRole(
        "button",
      ),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit column…" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Edit column" }),
    ).toBeDefined();
  });

  it("groups the rows by its choices", async () => {
    const tier = { ...theme, name: "Tier", type: "choice" as const };
    await openPage(inStream(release), {
      path: `/releases?grouping=${theme.id}`,
      can: {
        ...columned({ ...tier, listId: "l1" }),
      },
    });

    expect(
      screen.getByRole("button", { name: "Group by: Tier" }),
    ).toBeDefined();
  });

  it("changes one release's value, leaving the others'", async () => {
    const other = fictionalRelease({
      id: "30000000-0000-4000-8000-000000000009",
      name: "Fictional Nine",
      firstCycle: "2027-07-01",
      lastCycle: "2027-07-01",
      texts: { [theme.id]: "Faster search" },
    });
    await openRelease(inStream(release, other), {
      can: columned(),
      answers: {
        [`PUT ${releasePath}/values`]: () => new Promise<Response>(() => null),
      },
    });

    await userEvent.click(
      within(releasePanel()).getByRole("button", { name: "Change Theme" }),
    );
    await userEvent.type(
      within(releasePanel()).getByRole("textbox", { name: "Theme" }),
      "Quieter alerts{Enter}",
    );

    await waitFor(() => {
      expect(rowTexts()[0]).toContain("Quieter alerts");
    });
    expect(rowTexts()[1]).toContain("Faster search");
  });

  it("closes New release by its ×", async () => {
    await openPage(inStream(), { can: columned() });
    await userEvent.click(screen.getByRole("button", { name: "New release" }));
    const dialog = await screen.findByRole("dialog", { name: "New release" });

    await userEvent.click(
      within(dialog).getAllByRole("button")[0] as HTMLElement,
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("names an empty required value in New release beside the release's own, which take focus first", async () => {
    await openPage(inStream(), { can: columned({ ...theme, required: true }) });
    await userEvent.click(screen.getByRole("button", { name: "New release" }));
    const dialog = await screen.findByRole("dialog", { name: "New release" });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Make release" }),
    );

    expect(await within(dialog).findByText("Choose a schedule")).toBeDefined();
    expect(within(dialog).getByText(/Theme/u, { selector: "p" })).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(dialog).getByRole("combobox", { name: "Schedule" }),
      );
    });
  });

  it("can be added once lists that failed to load are read again", async () => {
    let fails = true;
    serverAnswers({
      ...as("features:view", "features:edit", "people:view"),
      "GET /api/release-streams": streamsAnswer(inStream(release)),
      "GET /api/lists": () =>
        fails
          ? Response.json(
              { worded: true, error: "Fictional failure" },
              { status: 400 },
            )
          : Response.json({ lists: [] }),
    });
    renderApp("/releases");
    const again = await screen.findByRole("button", { name: "Try again" });

    fails = false;
    await userEvent.click(again);

    const button = await screen.findByRole<HTMLButtonElement>("button", {
      name: "New column",
    });
    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });
  });
});
