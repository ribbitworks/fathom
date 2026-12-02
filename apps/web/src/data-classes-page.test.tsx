// SPDX-License-Identifier: Apache-2.0

// Tests for the Data classes page, with the server's responses simulated: who reaches it, the one
// table of built-in details, columns and lists, each item's menu and details, and changing a class
// from either, which every page then follows.

import { defaultClasses } from "@fathom/shared";
import { heldWords } from "./draft-details.tsx";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifierPermissions,
  draftedList,
  profile,
  removedList,
  site,
  sites,
  sizes,
  unused,
} from "./test-data-classes.ts";
import {
  bodyOf,
  detailValue,
  findRowActions,
  fictionalUser,
  recordCell,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

type Answers = Parameters<typeof serverAnswers>[0];

const session =
  (dataClasses = defaultClasses, permissions = classifierPermissions) =>
  () =>
    Response.json({
      ...fictionalUser,
      permissions,
      settings: { ...fictionalUser.settings, dataClasses },
    });

const people = (fields: object[]) => () => Response.json({ fields, order: [] });

function openPage(answers: Answers = {}, path = "/data-classes") {
  const fetch = serverAnswers({
    "GET /api/session": session(),
    "GET /api/people/columns": people([site, profile]),
    "GET /api/lists": () =>
      Response.json({
        lists: [sites, sizes, unused, draftedList, removedList],
      }),
    ...answers,
  });
  const history = renderApp(path);
  return { fetch, history };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const table = () => screen.findByRole("grid", { name: "Data classes" });

const text = (id: string, key: string) => recordCell(id, key)?.textContent;

const cellsOf = (id: string) =>
  ["name", "kind", "visibility", "about"].map((key) => text(id, key));

async function menuOf(name: string) {
  await userEvent.click(await findRowActions(name));
  return screen.findByRole("menu");
}

const itemNames = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole("menuitem")
    .map(({ textContent }) => textContent);

async function changeClass(name: string) {
  await userEvent.click(
    within(await menuOf(name)).getByRole("menuitem", { name: "Change class…" }),
  );
  return screen.findByRole("dialog", { name: `Change the class of ${name}` });
}

async function openDetails(name: string) {
  await userEvent.click(
    await screen.findByRole("button", { name: `Show details of ${name}` }),
  );
  return screen.findByRole("region", { name });
}

async function choose(dialog: HTMLElement, dataClass: RegExp) {
  await userEvent.click(within(dialog).getByRole("radio", { name: dataClass }));
  await userEvent.click(within(dialog).getByRole("button", { name: "Change" }));
}

describe("who reaches the Data classes page", () => {
  it("is not in the menu of a role without Classify data", async () => {
    serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: ["plan:view", "features:view"],
        }),
    });
    renderApp("/");
    await screen.findByRole("link", { name: "Overview" });
    expect(screen.queryByRole("link", { name: "Data classes" })).toBe(null);
  });
});

describe("the table of data classes", () => {
  it("shows a built-in detail, a column and a list in one table", async () => {
    openPage();
    await table();
    await waitFor(() => {
      expect(text(sites.id, "name")).toBe("Sites");
    });
    expect(cellsOf("startDate")).toEqual([
      "Start date",
      "Built-in detail",
      "Personal",
      "These need it: People on other dates, Org chart on other dates, People on future dates, Org chart on future dates, Feature teams, Feature teams grouped by manager, Allocations grouped by manager, Allocations, People's Start.",
    ]);
    expect(cellsOf(profile.id)).toEqual([
      "Profile",
      "Column",
      "Personal",
      "People shows it.",
    ]);
    expect(cellsOf(sizes.id)).toEqual([
      "Sizes",
      "List",
      "General",
      "Activities: Size, Features: Size",
    ]);
    expect(screen.queryByText("Drafted")).toBeNull();
    expect(screen.queryByText("Removed")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Change class/ })).toBeNull();
    expect(screen.getByText("11 items")).toBeDefined();
  });

  it("shows a class as its symbol and its name, read once", async () => {
    openPage();
    await table();
    const cell = recordCell("startDate", "visibility") as HTMLElement;
    expect(cell.querySelector("[class*='classSymbol'] svg")).not.toBeNull();
    expect(cell.textContent).toBe("Personal");
  });

  it("offers Group by: Kind, with a heading for each kind", async () => {
    openPage();
    await table();
    await userEvent.click(screen.getByRole("button", { name: "Group by" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^Kind/u }),
    );
    await waitFor(() => {
      expect(
        screen.getAllByRole("rowheader").map(({ textContent }) => textContent),
      ).toEqual([
        expect.stringMatching(/^Built-in details/u),
        expect.stringMatching(/^Columns/u),
        expect.stringMatching(/^Lists/u),
      ]);
    });
  });

  it("shows a loading indicator until the columns and lists are read", async () => {
    openPage({ "GET /api/lists": () => new Promise<never>(() => undefined) });
    expect(await screen.findByLabelText("Loading")).toBeDefined();
    expect(screen.queryByRole("grid", { name: "Data classes" })).toBeNull();
  });

  it("shows only the built-in details to a role reading neither people nor lists", async () => {
    serverAnswers({
      "GET /api/session": session(defaultClasses, [
        "plan:view",
        "features:view",
        "personal:view",
        "data:classify",
      ]),
    });
    renderApp("/data-classes");
    await table();
    expect(text("startDate", "kind")).toBe("Built-in detail");
    expect(screen.getByText("6 items")).toBeDefined();
  });

  it("gives a column its list's class, for a role that doesn't see the lists", async () => {
    openPage({
      "GET /api/session": session(
        defaultClasses,
        classifierPermissions.filter(
          (permission) => permission !== "configuration:view",
        ),
      ),
      "GET /api/lists": () =>
        Response.json({ lists: [{ ...sites, visibility: "personal" }] }),
    });
    await table();
    expect(text(site.id, "visibility")).toBe("Personal");
    expect(recordCell(sites.id, "name")).toBeUndefined();
  });

  it("says when the columns or lists can't be loaded, and tries again", async () => {
    let failing = true;
    const answer = (ok: () => Response) => () =>
      failing ? Response.json({}, { status: 500 }) : ok();
    openPage({
      "GET /api/people/columns": answer(people([site, profile])),
      "GET /api/lists": answer(() => Response.json({ lists: [sites] })),
    });
    expect(
      await screen.findByText("Fathom could not load the columns."),
    ).toBeTruthy();
    expect(screen.getByText("Fathom could not load the lists.")).toBeTruthy();
    expect(text("startDate", "name")).toBe("Start date");
    failing = false;
    const retry = (what: string) =>
      userEvent.click(
        within(
          screen
            .getByText(`Fathom could not load ${what}.`)
            .closest("[role='alert']") as HTMLElement,
        ).getByRole("button", { name: "Try again" }),
      );
    // The lists first, since trying the columns again reads the lists too.
    await retry("the lists");
    await waitFor(() => {
      expect(text(sites.id, "name")).toBe("Sites");
    });
    await retry("the columns");
    await waitFor(() => {
      expect(text(profile.id, "name")).toBe("Profile");
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("an item's menu", () => {
  it("offers a list's details, its link, then Change class…", async () => {
    openPage();
    await table();
    expect(itemNames(await menuOf("Sites"))).toEqual([
      "Show details",
      "Copy link",
      "Change class…",
    ]);
  });

  it("offers a built-in detail's details, then Change class…, with no link", async () => {
    openPage();
    await table();
    expect(itemNames(await menuOf("End date"))).toEqual([
      "Show details",
      "Change class…",
    ]);
  });

  it("turns Change class… off for a role that can't see the item's class, saying why", async () => {
    openPage();
    await table();
    const menu = await menuOf("Future reorganizations");
    const item = within(menu).getByRole("menuitem", { name: "Change class…" });
    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(
      within(menu).getByText("This role can't see Confidential data"),
    ).toBeDefined();
    await userEvent.click(item);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("locks a list someone else is changing, and turns its Change class… off, saying who once", async () => {
    openPage({
      "GET /api/lists": () =>
        Response.json({ lists: [{ ...sites, heldBy: "Fictional Editor" }] }),
    });
    await table();
    await waitFor(() => {
      expect(
        recordCell(sites.id, "name")?.querySelector(
          "[data-tip='Being changed by Fictional Editor']",
        ) ?? null,
      ).not.toBeNull();
    });
    const menu = await menuOf("Sites");
    const item = within(menu).getByRole("menuitem", { name: "Change class…" });
    expect(item.getAttribute("aria-disabled")).toBe("true");
    // The menu says who holds it once, and Change class… gives that line as its reason.
    expect(
      within(menu).getAllByText(/^Being changed by Fictional Editor/u),
    ).toHaveLength(1);
    expect(
      document.getElementById(item.getAttribute("aria-describedby") ?? "")
        ?.textContent,
    ).toMatch(/^Being changed by Fictional Editor/u);
  });
});

describe("changing a class", () => {
  it("changes a detail's class at once, to a class the role sees", async () => {
    let dataClasses = defaultClasses;
    const { fetch } = openPage({
      "GET /api/session": () => session(dataClasses)(),
      "PUT /api/data-classes/endDate": () => {
        dataClasses = { ...dataClasses, endDate: "general" };
        return Response.json(dataClasses);
      },
    });
    await table();
    const dialog = await changeClass("End date");
    expect(
      within(dialog).getByRole<HTMLInputElement>("radio", {
        name: /^Confidential/,
      }).disabled,
    ).toBe(true);
    await choose(dialog, /^General/);
    expect(bodyOf(fetch, "PUT", "/api/data-classes/endDate")).toEqual([
      { dataClass: "general" },
    ]);
    await waitFor(() => {
      expect(text("endDate", "visibility")).toBe("General");
    });
  });

  it("changes a column's and a list's class, reloading what holds them", async () => {
    let shownSites = sites;
    let shownProfile = profile;
    const { fetch } = openPage({
      "GET /api/people/columns": () => people([site, shownProfile])(),
      "GET /api/lists": () => Response.json({ lists: [shownSites, sizes] }),
      [`PUT /api/columns/${profile.id}/class`]: () => {
        shownProfile = { ...profile, visibility: "general" };
        return Response.json({ changeSetId: null });
      },
      [`PUT /api/lists/${sites.id}/class`]: () => {
        shownSites = { ...sites, visibility: "personal" };
        return Response.json({ changeSetId: null });
      },
    });
    await table();
    await choose(await changeClass("Profile"), /^General/);
    expect(bodyOf(fetch, "PUT", `/api/columns/${profile.id}/class`)).toEqual([
      { dataClass: "general" },
    ]);
    await waitFor(() => {
      expect(text(profile.id, "visibility")).toBe("General");
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBe(null);
    });
    await choose(await changeClass("Sites"), /^Personal/);
    await waitFor(() => {
      expect(text(sites.id, "visibility")).toBe("Personal");
    });
    await waitFor(() => {
      expect(text(site.id, "visibility")).toBe("Personal");
    });
  });

  it("puts focus back on the item's name once the dialog closes", async () => {
    openPage();
    await table();
    await changeClass("Start date");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell("startDate", "name"));
    });
  });

  it("keeps a list a column on Features draws on General, saying why", async () => {
    openPage();
    await table();
    const dialog = await changeClass("Sizes");
    expect(
      within(dialog).getByRole<HTMLInputElement>("radio", {
        name: /^Personal/,
      }).disabled,
    ).toBe(true);
    expect(
      within(dialog).getAllByText(
        "A column on Features, Activities or Proposals uses this list, so it stays General",
      ),
    ).toHaveLength(1);
  });

  it("closes without a change when the class stays the same", async () => {
    const { fetch } = openPage();
    await table();
    const dialog = await changeClass("Start date");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Change" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBe(null);
    });
    expect(bodyOf(fetch, "PUT", "/api/data-classes/startDate")).toEqual([]);
  });

  it("keeps the dialog open with the server's refusal, and can't be closed while saving", async () => {
    let refuse: (() => void) | undefined;
    openPage({
      "PUT /api/data-classes/startDate": () =>
        new Promise<Response>((resolve) => {
          refuse = () => {
            resolve(Response.json({ error: "Refused" }, { status: 400 }));
          };
        }),
    });
    await table();
    const dialog = await changeClass("Start date");
    await choose(dialog, /^General/);
    await waitFor(() => {
      expect(refuse).toBeDefined();
    });
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeTruthy();
    refuse?.();
    expect(await within(dialog).findByRole("alert")).toBeTruthy();
  });
});

describe("an item's details", () => {
  it("offer Change class… at their foot, before the link", async () => {
    openPage();
    await table();
    const panel = await openDetails("Sizes");
    const button = within(panel).getByRole("button", {
      name: "Change class…",
    });
    expect(
      button.compareDocumentPosition(
        within(panel).getByRole("link", { name: "Show on Lists" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("put focus back on Change class… at their foot once its dialog closes", async () => {
    // Given
    openPage();
    await table();
    const panel = await openDetails("Sizes");
    const button = within(panel).getByRole("button", {
      name: "Change class…",
    });
    await userEvent.click(button);
    await screen.findByRole("dialog", { name: "Change the class of Sizes" });
    // When
    await userEvent.keyboard("{Escape}");
    // Then
    await waitFor(() => {
      expect(document.activeElement).toBe(button);
    });
  });

  it("offer no Change class… at their foot for a column taking its list's class", async () => {
    openPage();
    await table();
    const panel = await openDetails("Site");
    expect(
      within(panel).queryByRole("button", { name: "Change class…" }),
    ).toBeNull();
  });

  it("turn Change class… at their foot off, saying who, while someone else is changing the item", async () => {
    openPage({
      "GET /api/lists": () =>
        Response.json({ lists: [{ ...sites, heldBy: "Fictional Editor" }] }),
    });
    await table();
    const panel = await openDetails("Sites");
    const button = within(panel).getByRole<HTMLButtonElement>("button", {
      name: "Change class…",
      description: heldWords("Fictional Editor"),
    });
    expect(button.disabled).toBe(true);
  });

  it("shows a list's key, its columns' values, its uses one to a line, and a link to it on Lists", async () => {
    openPage();
    await table();
    const panel = await openDetails("Sizes");
    expect(within(panel).getByText("#LIST-4")).toBeDefined();
    expect(
      ["Name", "Kind", "Class", "About"].map((label) =>
        detailValue(label, panel),
      ),
    ).toEqual(["Sizes", "List", "General", "Activities: SizeFeatures: Size"]);
    expect(
      within(panel)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ).toEqual(["Activities: Size", "Features: Size"]);
    expect(
      within(panel)
        .getByRole("link", { name: "Show on Lists" })
        .getAttribute("href"),
    ).toBe("/go/list/4");
  });

  it("shows no key or link for a built-in detail, and every page and view needing it one to a line", async () => {
    openPage();
    await table();
    const panel = await openDetails("Hiring plan");
    expect(within(panel).queryByText(/^#/u)).toBeNull();
    expect(
      within(panel)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ).toEqual(["Planned hires' target dates, drafts and history"]);
    expect(within(panel).queryByRole("link", { name: /^Show on/u })).toBeNull();
  });

  it("offers the row's menu, less Show details, in the panel's ⋯", async () => {
    openPage();
    await table();
    let panel = await openDetails("Sites");
    await userEvent.click(
      within(panel).getByRole("button", { name: "Actions for Sites" }),
    );
    expect(itemNames(await screen.findByRole("menu"))).toEqual([
      "Copy link",
      "Change class…",
    ]);
    await userEvent.keyboard("{Escape}");
    panel = await openDetails("Start date");
    await userEvent.click(
      within(panel).getByRole("button", { name: "Actions for Start date" }),
    );
    expect(itemNames(await screen.findByRole("menu"))).toEqual([
      "Change class…",
    ]);
  });

  it("changes the class from the panel's menu, keeping the panel open on the new class", async () => {
    let dataClasses = defaultClasses;
    openPage({
      "GET /api/session": () => session(dataClasses)(),
      "PUT /api/data-classes/endDate": () => {
        dataClasses = { ...dataClasses, endDate: "general" };
        return Response.json(dataClasses);
      },
    });
    await table();
    const panel = await openDetails("End date");
    await userEvent.click(
      within(panel).getByRole("button", { name: "Actions for End date" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Change class…" }),
    );
    await choose(
      await screen.findByRole("dialog", {
        name: "Change the class of End date",
      }),
      /^General/,
    );
    await waitFor(() => {
      expect(detailValue("Class", panel)).toBe("General");
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(panel).getByRole("button", { name: "Actions for End date" }),
      );
    });
  });

  it("opens from the address, and closes back to the item's name", async () => {
    const { history } = openPage({}, `/data-classes?open=${sites.id}`);
    const panel = await screen.findByRole("region", { name: "Sites" });
    await userEvent.click(
      within(panel).getByRole("button", { name: "Close details" }),
    );
    await waitFor(() => {
      expect(new URLSearchParams(history.location.search).get("open")).toBe(
        null,
      );
    });
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Sites");
    });
  });
});
