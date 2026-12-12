// SPDX-License-Identifier: Apache-2.0

// Tests for drafting releases: making one, removing and deciding one from its row's menu, and
// acting on its draft from its details or row.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  fictionalRelease,
  fictionalStream,
  streamId,
} from "./test-releases.ts";
import {
  bodyOf,
  changesSent,
  detailValue,
  fictionalUser,
  recordDraft,
  confirmDiscard,
} from "./test-support.tsx";
import { turnedOffItem } from "./test-menus.tsx";
import { activity, plan } from "./test-projects-page.tsx";
import {
  setUpEachTest,
  changeSetId,
  release,
  releasePath,
  editsReleases,
  openPage,
  inStream,
  searchOf,
  chooseRowAction,
  openRelease,
  rowTexts,
  releasePanel,
} from "./test-release-tab.tsx";

setUpEachTest();

const savedAs = () => Response.json({ changeSetId });

const approver = () =>
  Response.json({
    ...fictionalUser,
    permissions: [
      "plan:view",
      "features:view",
      "plan:approve",
      "features:approve",
      "configuration:approve",
    ],
  });

describe("a release's row menu", () => {
  it("drafts removing the release, saying so", async () => {
    const { fetch } = await openPage(inStream(release), {
      can: editsReleases,
      answers: { [`DELETE ${releasePath}`]: savedAs },
    });
    await chooseRowAction("Fictional One", "Remove release");
    expect(
      await screen.findByText("Drafted removing Fictional One."),
    ).toBeDefined();
    expect(
      fetch.mock.calls
        .filter(([, init]) => init?.method === "DELETE")
        .map(([url]) => url),
    ).toEqual([releasePath]);
  });

  it("turns Remove release off while an activity names it, saying which", async () => {
    await openPage(inStream(release), {
      can: editsReleases,
      answers: {
        "GET /api/projects": () =>
          Response.json(
            plan({
              activities: [
                activity({ releaseId: release.id, projectId: null }),
              ],
            }),
          ),
      },
    });
    const [more] = within(
      screen.getByRole("grid", { name: "Releases" }),
    ).getAllByRole("button", { name: "Actions for Fictional One" });
    await userEvent.click(more as HTMLElement);
    const menu = await screen.findByRole("menu");
    await waitFor(() => {
      expect(
        turnedOffItem(
          menu,
          "Remove release",
          "Fictional Migration names this release.",
        ),
      ).toBeDefined();
    });
  });

  const draftPath = `/api/records/release/${release.id}/draft`;

  it("discards the release's draft, saying so with no Undo", async () => {
    const { fetch } = await openPage(
      inStream(fictionalRelease({ draft: recordDraft() })),
      { can: editsReleases, answers: { [`DELETE ${draftPath}`]: savedAs } },
    );
    await chooseRowAction("Fictional One", "Discard draft…");
    await confirmDiscard();
    await waitFor(() => {
      expect(changesSent(fetch, "DELETE").map(([url]) => url)).toEqual([
        draftPath,
      ]);
    });
    expect(
      await screen.findByText("Discarded the draft of Fictional One."),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("says so on discarding the user's private draft adding a release, which goes", async () => {
    await openPage(
      inStream(
        fictionalRelease({
          draft: recordDraft({ action: "created", unpublished: true }),
        }),
      ),
      { can: editsReleases, answers: { [`DELETE ${draftPath}`]: savedAs } },
    );
    await chooseRowAction("Fictional One", "Discard private change");
    expect(
      await screen.findByText("Discarded the draft adding Fictional One."),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("resubmits the release's rejected draft", async () => {
    await openPage(
      inStream(
        fictionalRelease({
          draft: recordDraft({ state: "rejected", reason: "Fictional reason" }),
        }),
      ),
      {
        can: editsReleases,
        answers: { [`DELETE ${draftPath}/rejection`]: savedAs },
      },
    );
    await chooseRowAction("Fictional One", "Resubmit");
    expect(await screen.findByText("Resubmitted the draft.")).toBeDefined();
  });

  it("approves the release's draft", async () => {
    const { fetch } = await openPage(
      inStream(fictionalRelease({ draft: recordDraft() })),
      {
        answers: {
          "GET /api/session": approver,
          "POST /api/drafts/approval": savedAs,
        },
      },
    );
    await chooseRowAction("Fictional One", "Approve draft…");
    const dialog = await screen.findByRole("dialog", {
      name: "Approve 1 draft?",
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/drafts/approval")).toEqual([
        expect.objectContaining({
          records: [{ type: "release", id: release.id }],
        }),
      ]);
    });
  });
});

describe("making a release", () => {
  const added = fictionalRelease({
    id: "30000000-0000-4000-8000-000000000003",
    name: "Fictional New",
    firstCycle: "2027-04-01",
    lastCycle: "2027-04-01",
  });

  it("makes a release in the schedule chosen, opening it once drafted", async () => {
    // Given a schedule that takes releases
    const { fetch, history } = await openPage(inStream(release), {
      can: editsReleases,
      answers: {
        [`POST /api/release-streams/${streamId}/releases`]: () =>
          Response.json({
            stream: fictionalStream({ releases: [release, added] }),
            changeSetId,
          }),
      },
    });

    // When a release is made in it
    await userEvent.click(screen.getByRole("button", { name: "New release" }));
    const dialog = await screen.findByRole("dialog", { name: "New release" });
    await userEvent.click(
      within(dialog).getByRole("combobox", { name: "Schedule" }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: "Fictional Majors" }),
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Fictional New",
    );
    await userEvent.click(
      within(dialog).getByRole("combobox", { name: "First cycle" }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: /^27\.2/ }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Make release" }),
    );

    // Then it is drafted, and opened
    expect(await screen.findByText("Drafted the new release.")).toBeDefined();
    await waitFor(() => {
      expect(searchOf(history).get("open")).toBe(added.id);
    });
    expect(
      bodyOf(fetch, "POST", `/api/release-streams/${streamId}/releases`),
    ).toEqual([
      {
        name: "Fictional New",
        firstCycle: "2027-04-01",
        lastCycle: "2027-04-01",
        shipsOn: null,
        colour: null,
      },
    ]);
  });

  it("offers only the schedules that take releases", async () => {
    await openPage(
      [
        fictionalStream({ releases: [release] }),
        fictionalStream({
          id: "10000000-0000-4000-8000-000000000002",
          name: "Fictional Retired",
          retired: true,
        }),
        fictionalStream({
          id: "10000000-0000-4000-8000-000000000003",
          name: "Fictional Removed",
          draft: recordDraft({ action: "deleted" }),
        }),
        fictionalStream({
          id: "10000000-0000-4000-8000-000000000004",
          name: "Fictional Empty",
          patterns: [],
          cycles: [],
        }),
      ],
      { can: editsReleases },
    );
    await userEvent.click(screen.getByRole("button", { name: "New release" }));
    const dialog = await screen.findByRole("dialog", { name: "New release" });
    await userEvent.click(
      within(dialog).getByRole("combobox", { name: "Schedule" }),
    );
    expect(
      (await screen.findAllByRole("option")).map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(["Fictional Majors"]);
  });

  it("can't be done while no schedule has cycles", async () => {
    await openPage(
      [fictionalStream({ patterns: [], cycles: [], releases: [release] })],
      { can: editsReleases },
    );
    expect(
      screen
        .getByRole("button", { name: "New release" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("is not offered to a role that doesn't change releases", async () => {
    await openPage(inStream(release));
    expect(screen.queryByRole("button", { name: "New release" })).toBeNull();
  });

  it("is not offered under Live only", async () => {
    await openPage(inStream(release), {
      can: editsReleases,
      path: "/releases?show=live",
    });
    expect(screen.queryByRole("button", { name: "New release" })).toBeNull();
  });

  it("is turned off while only a retired schedule has cycles, with a line above the table saying why", async () => {
    await openPage([fictionalStream({ retired: true, releases: [release] })], {
      can: editsReleases,
    });
    const why = "No schedule takes new releases now";
    const button = screen.getByRole("button", { name: "New release" });
    expect(button).toHaveProperty("disabled", true);
    expect(
      document.getElementById(String(button.getAttribute("aria-describedby")))
        ?.textContent,
    ).toBe(why);
    expect(screen.getByText(why)).toBeDefined();
  });
});

describe("a release's draft from its details and its row", () => {
  const releasesEditor = () =>
    Response.json({
      ...fictionalUser,
      permissions: ["plan:view", "features:view", "features:edit"],
    });
  const itemsIn = (menu: HTMLElement) =>
    within(menu)
      .getAllByRole("menuitem")
      .map(({ textContent }) => textContent);

  it("discards the release's draft from the ⋯ in its details", async () => {
    // Given a release with a draft, its details open beside the table
    const { fetch } = await openRelease(
      inStream(fictionalRelease({ draft: recordDraft() })),
      {
        can: editsReleases,
        answers: {
          "GET /api/session": releasesEditor,
          [`DELETE /api/records/release/${release.id}/draft`]: savedAs,
        },
      },
    );

    // When Discard draft is chosen in the ⋯ at the top of its details
    await userEvent.click(
      within(releasePanel()).getByRole("button", {
        name: "Actions for Fictional One",
      }),
    );
    expect(itemsIn(await screen.findByRole("menu"))).toEqual([
      "Copy link",
      "Add note…",
      "Discard draft…",
      "Remove release",
    ]);
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Discard draft…" }),
    );
    await confirmDiscard();

    // Then the draft is discarded, as from its row
    await waitFor(() => {
      expect(changesSent(fetch, "DELETE").map(([url]) => url)).toEqual([
        `/api/records/release/${release.id}/draft`,
      ]);
    });
  });

  it("publishes the release's unpublished draft from its row, asking first since its schedule's change goes with it", async () => {
    // Given the user's own change to a release, which uses their change to its schedule
    const { fetch } = await openPage(
      inStream(fictionalRelease({ draft: recordDraft({ unpublished: true }) })),
      {
        can: editsReleases,
        answers: {
          "GET /api/session": releasesEditor,
          "GET /api/unpublished": () =>
            Response.json({
              changes: [
                {
                  subject: "the release Fictional One",
                  action: "changed",
                  key: `release ${release.id}`,
                  linked: [`release-stream ${streamId}`],
                },
                {
                  subject: "the schedule Fictional Majors",
                  action: "changed",
                  key: `release-stream ${streamId}`,
                  linked: [],
                },
              ],
            }),
          "POST /api/unpublished/publish": () =>
            Response.json({ total: 2, left: 0 }),
        },
      },
    );

    // When Submit for approval… is chosen in its row's menu
    await chooseRowAction("Fictional One", "Submit for approval…");

    // Then the question names the release's change, then the schedule's, and publishing sends the
    // release's draft
    const dialog = await screen.findByRole("dialog", {
      name: "Submit 2 changes?",
    });
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ).toEqual([
      "Changed the release Fictional One",
      "Changed the schedule Fictional Majors",
    ]);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Submit" }),
    );
    expect(await screen.findByText("Submitted 2 changes.")).toBeDefined();
    expect(
      (
        bodyOf(fetch, "POST", "/api/unpublished/publish") as {
          drafts: { records: unknown[] };
        }[]
      ).map(({ drafts }) => drafts.records),
    ).toEqual([[{ type: "release", id: release.id }]]);
  });
});

describe("a waiting new release under the user's private discard", () => {
  it("offers no change in its row's menu or its details'", async () => {
    // Given the user's private discard of a release only drafted to be added, still waiting
    await openRelease(
      inStream(
        fictionalRelease({
          draft: recordDraft({
            changed: [],
            live: {},
            unpublished: true,
            takesBack: true,
            shared: {
              action: "created",
              state: "waiting",
              fields: { name: "Fictional One", values: {}, links: {} },
              changed: ["name"],
            },
          }),
        }),
      ),
      { can: editsReleases },
    );
    const items = async () =>
      within(await screen.findByRole("menu"))
        .getAllByRole("menuitem")
        .map(({ textContent }) => textContent);

    // Then neither its row's menu nor its details' offers Add note…
    const [rowMore] = within(
      screen.getByRole("grid", { name: "Releases" }),
    ).getAllByRole("button", { name: "Actions for Fictional One" });
    await userEvent.click(rowMore as HTMLElement);
    const rowItems = await items();
    expect(rowItems).toContain("Discard private change");
    expect(rowItems).not.toContain("Add note…");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(
      within(releasePanel()).getByRole("button", {
        name: "Actions for Fictional One",
      }),
    );
    expect(await items()).not.toContain("Add note…");
  });
});

describe("a release under the user's private discard of its waiting draft", () => {
  const discarded = fictionalRelease({
    draft: recordDraft({
      changed: [],
      live: { name: "Fictional One" },
      unpublished: true,
      takesBack: true,
      shared: {
        action: "changed",
        state: "waiting",
        fields: { name: "Fictional One LTS", values: {}, links: {} },
        changed: ["name"],
      },
    }),
  });

  it("marks in its details, live only, the values the waiting draft changes, as its Live row does", async () => {
    await openRelease(inStream(discarded), {
      path: `/releases?open=${release.id}&show=live`,
    });
    const marked = "Fictional One, Live. A private change isn't submitted yet.";
    expect(rowTexts()[0]).toContain(marked);
    expect(detailValue("Release", releasePanel())).toBe(marked);
  });
});
