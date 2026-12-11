// SPDX-License-Identifier: Apache-2.0

// Tests for the Activities page.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exportedCsv } from "./test-exports.tsx";
import {
  featureDraft,
  recordCell,
  savedFiles,
  teamSizeSettings,
} from "./test-support.tsx";
import {
  addingAnswer,
  activity,
  answers,
  chooseFrom,
  choices,
  deleted,
  newButton,
  newId,
  openPage,
  plan,
  project,
  projectId,
  projectStreamId,
  rowMenu,
  saved,
  sent,
  sidePanel,
  withRelease,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const releaseId = "30000000-0000-4000-8000-000000000001";
const releaseActivityId = "50000000-0000-4000-8000-000000000002";

const activityPlan = (more: Partial<ReturnType<typeof plan>> = {}) =>
  plan({
    projects: [project({ name: "Crane Control" })],
    activities: [
      activity(),
      activity({
        id: releaseActivityId,
        keyNumber: 8,
        name: "Fictional Testing",
        releaseId,
        projectId: null,
      }),
    ],
    canEdit: false,
    canEditFeatures: true,
    canColourFeatures: false,
    ...more,
  });

const featuresEditor = ["plan:view", "features:view", "features:edit"];

const open = (
  start = activityPlan(),
  more: object = {},
  path = "/activities",
) =>
  openPage(
    path,
    start,
    { ...answers, ...withRelease, ...more },
    featuresEditor,
  );

describe("the Activities page", () => {
  it("lists each activity with its release, named with its schedule, or its project", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "Activities" })).toBeDefined();
    expect(
      await screen.findByText("Fictional Stream: Fictional Release"),
    ).toBeDefined();
    expect(
      within(recordCell(activity().id, "projectId") as HTMLElement).getByText(
        "Crane Control",
      ),
    ).toBeDefined();
  });

  it("opens an activity's details, grouped as the table orders its columns", async () => {
    await open(activityPlan(), {}, `/activities?open=${activity().id}`);
    const panel = sidePanel();
    expect(within(panel).getByText("#ACTIVITY-7")).toBeDefined();
    expect(
      within(panel)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Details", "Planning"]);
  });

  it("gives the Team size an Effort draft changes in the details, with its live value", async () => {
    const planned = activity({
      estimateHours: 1280,
      startMonth: "2027-01",
      neededBy: "2027-06",
      draft: featureDraft({
        changed: ["estimateHours"],
        live: { estimateHours: 640 },
      }),
    });
    await open(
      activityPlan({ activities: [planned] }),
      {
        "GET /api/projects/choices": async () =>
          Response.json({
            ...(await choices().json()),
            teamSize: teamSizeSettings,
          }),
      },
      `/activities?open=${planned.id}`,
    );
    const panel = sidePanel();
    // 1,280 h, then live 640 h, and 10% over 6 months at 128 h each.
    expect(within(panel).getByText("1.8")).toBeDefined();
    expect(within(panel).getByText(/changed from “0\.9”/)).toBeDefined();
  });

  it("links an activity's project to its details on Projects, its pencil kept", async () => {
    const { history } = await open(
      activityPlan(),
      {},
      `/activities?open=${activity().id}`,
    );
    const panel = sidePanel();
    expect(
      within(panel).getByRole("button", { name: "Change Project" }),
    ).toBeDefined();
    const link = within(panel).getByRole("button", {
      name: "FP-1 Crane Control",
    });
    expect(within(link).getByText("FP-1")).toBeDefined();
    await userEvent.click(link);
    await waitFor(() => {
      expect(history.location.pathname).toBe("/projects");
    });
    expect(new URLSearchParams(history.location.search).get("open")).toBe(
      projectId,
    );
  });

  it("links an activity's release to its schedule on Releases, its pencil kept", async () => {
    const { history } = await open(
      activityPlan(),
      {},
      `/activities?open=${releaseActivityId}`,
    );
    const panel = sidePanel();
    expect(
      within(panel).getByRole("button", { name: "Change Release" }),
    ).toBeDefined();
    await userEvent.click(
      within(panel).getByRole("button", {
        name: "Fictional Stream: Fictional Release",
      }),
    );
    await waitFor(() => {
      expect(history.location.pathname).toBe("/releases");
    });
    const search = new URLSearchParams(history.location.search);
    expect(search.get("open")).toBe(projectStreamId);
    expect(search.get("tab")).toBe("schedules");
  });

  it("adds an activity of a project, sending what it belongs to, and shows it", async () => {
    const after = activityPlan({
      activities: [
        ...activityPlan().activities,
        activity({
          id: newId,
          keyNumber: 9,
          name: "Fictional Rehearsal",
          draft: featureDraft({ action: "created" }),
        }),
      ],
    });
    const { fetch, history, held } = await open(activityPlan(), {
      "POST /api/activities": addingAnswer(() => held.plan),
    });
    await userEvent.click(await newButton("activity"));
    const form = screen.getByRole("region", { name: "New activity" });
    await userEvent.type(
      within(form).getByRole("textbox", { name: "Name" }),
      "Fictional Rehearsal",
    );
    await userEvent.click(
      within(form).getByRole("button", { name: "Change Project" }),
    );
    await userEvent.keyboard("Crane{ArrowDown}{Enter}");
    held.plan = after;
    await userEvent.click(within(form).getByRole("button", { name: "Add" }));
    expect(
      await screen.findByRole("heading", { name: /Fictional Rehearsal/ }),
    ).toBeDefined();
    expect(new URLSearchParams(history.location.search).get("open")).toBe(
      newId,
    );
    expect(sent(fetch, "POST /api/activities")).toEqual([
      {
        records: [
          expect.objectContaining({
            name: "Fictional Rehearsal",
            projectId,
            releaseId: null,
          }),
        ],
      },
    ]);
  });

  it("moves an activity to a release chosen in its cell, clearing its project", async () => {
    const { fetch, held } = await open(activityPlan(), {
      [`PUT /api/activities/${activity().id}`]: saved(() => held.plan),
    });
    await userEvent.click(
      recordCell(activity().id, "releaseId") as HTMLElement,
    );
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => {
      expect(sent(fetch, `PUT /api/activities/${activity().id}`)).toEqual([
        expect.objectContaining({ releaseId, projectId: null }),
      ]);
    });
  });

  it("removes an activity from its row's menu", async () => {
    const { fetch } = await open(activityPlan(), {
      [`DELETE /api/activities/${activity().id}`]: deleted,
    });
    await chooseFrom(await rowMenu("Fictional Migration"), "Remove activity");
    await waitFor(() => {
      expect(
        fetch.mock.calls.some(([url]) =>
          url.includes(`/api/activities/${activity().id}`),
        ),
      ).toBe(true);
    });
  });

  it("keeps a search typed in its address", async () => {
    const { history } = await open();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search activities" }),
      "Migration",
    );
    await waitFor(() => {
      expect(history.location.search).toContain("Migration");
    });
  });

  it("opens a linked column's menu and takes the column out of the address", async () => {
    const runbook = {
      id: "10000000-0000-4000-8000-0000000000c2",
      keyNumber: 3,
      name: "Fictional Runbook",
      type: "link" as const,
      listId: null,
      visibility: "general" as const,
      multiple: false,
      required: false,
    };
    const { history } = await openPage(
      `/activities?column=${runbook.id}`,
      activityPlan({
        activityColumns: {
          fields: [runbook],
          order: ["name", runbook.id],
          lists: [],
        },
      }),
      {
        ...answers,
        ...withRelease,
        "GET /api/lists": () => Response.json({ lists: [] }),
      },
      [...featuresEditor, "people:view"],
    );
    const menu = await screen.findByRole("menu");
    expect(menu.textContent).toContain("Fictional Runbook");
    await waitFor(() => {
      expect(history.location.search).not.toContain("column=");
    });
  });

  it("offers a reader who may not change activities no New activity", async () => {
    await openPage(
      "/activities",
      activityPlan({ canEditFeatures: false }),
      { ...answers, ...withRelease },
      ["plan:view", "features:view"],
    );
    expect(screen.queryByRole("button", { name: "New activity" })).toBeNull();
  });
});

describe("exporting the Activities page", () => {
  it("saves what it shows at once, asking nothing, while its columns are General", async () => {
    // Given the Activities page
    const files = savedFiles();
    await open();

    // When it is exported as a CSV file
    const { name, lines } = await exportedCsv(files);

    // Then no question is asked, and the file holds what the table shows
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(name).toMatch(/^fathom_activities_fictional-person_.*\.csv$/u);
    expect(lines[0]).toMatch(/^Draft,Change,Name,/u);
    expect(lines.some((line) => line.includes("Fictional Migration"))).toBe(
      true,
    );
  });
});
