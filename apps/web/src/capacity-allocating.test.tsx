// SPDX-License-Identifier: Apache-2.0

// Tests for allocating from Capacity's Allocations, with the server's responses simulated: New
// allocation from a row's menu, for a role that allocates, saved as a draft at once, and the
// server's refusal of a month shown under From.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { grid, openAllocations, seesAllocations } from "./test-capacity.tsx";
import { noStreams } from "./test-drafts-page.tsx";
import { choices, feature, plan } from "./test-projects-page.tsx";
import { bodyOf, gridNow } from "./test-support.tsx";

const offlineSync = {
  ...feature("Offline Sync", null),
  id: crypto.randomUUID(),
};
const allocates = [...seesAllocations, "allocations:edit", "plan:view"];

const workAnswers = {
  "GET /api/projects": () => Response.json(plan({ features: [offlineSync] })),
  "GET /api/projects/choices": choices,
  "GET /api/release-streams": noStreams,
};

const open = (
  saved: () => Response = () =>
    Response.json({ changeSetId: crypto.randomUUID() }),
) =>
  openAllocations("", {
    permissions: allocates,
    more: { ...workAnswers, "POST /api/allocations/changes": saved },
  });

const rowOf = (name: string) =>
  screen.getByText(name).closest("tr") as HTMLElement;

async function openNew(name: string) {
  await grid();
  const [more] = within(rowOf(name)).getAllByRole("button", {
    name: `Actions for ${name}`,
  });
  await userEvent.click(more as HTMLElement);
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "New allocation" }),
  );
  return screen.findByRole("region", { name: "New allocation" });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("New allocation from a row's menu", () => {
  it("isn't offered to a role that doesn't allocate", async () => {
    openAllocations("", { more: workAnswers });
    await grid();
    expect(
      within(rowOf("Casey Fictional")).queryByRole("button", {
        name: "Actions for Casey Fictional",
      }),
    ).toBeNull();
  });

  it("opens for the row's person from the current month, and saves the work chosen as a draft", async () => {
    // Given a role that allocates, in New allocation for Casey
    open();
    const form = within(await openNew("Casey Fictional"));
    expect(form.getByLabelText<HTMLInputElement>("Person").value).toBe(
      "Casey Fictional",
    );
    expect(form.getByLabelText<HTMLInputElement>("From").value).toBe(
      gridNow.slice(0, 7),
    );

    // When Offline Sync is chosen at 50% until May 2027, and added
    await userEvent.click(form.getByLabelText("Work"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Offline Sync" }),
    );
    await userEvent.click(form.getByText("50%"));
    await userEvent.type(form.getByLabelText("To (optional)"), "202705");
    await userEvent.click(form.getByRole("button", { name: "Add" }));

    // Then the change is sent, and the form closes once saved
    await waitFor(() => {
      expect(
        bodyOf(vi.mocked(fetch), "POST", "/api/allocations/changes"),
      ).toEqual([
        {
          personId: "p-casey",
          featureId: offlineSync.id,
          percentage: 50,
          from: gridNow.slice(0, 7),
          to: "2027-05",
        },
      ]);
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "New allocation" }),
      ).toBeNull();
    });
  });

  it("starts a planned hire's from the month it's expected, and names the hire", async () => {
    open();
    const form = within(await openNew("Payments tester"));
    expect(form.getByLabelText<HTMLInputElement>("From").value).toBe("2027-04");
  });

  it("shows the server's refusal of a month under From, keeping the form", async () => {
    open(() =>
      Response.json(
        {
          error:
            "This person starts in 2027-04. Choose a first month from then on.",
        },
        { status: 400 },
      ),
    );
    const form = within(await openNew("Casey Fictional"));
    await userEvent.click(form.getByLabelText("Work"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Offline Sync" }),
    );
    await userEvent.click(form.getByRole("button", { name: "Add" }));
    expect(
      await form.findByText(
        "This person starts in 2027-04. Choose a first month from then on.",
      ),
    ).toBeDefined();
  });
});
