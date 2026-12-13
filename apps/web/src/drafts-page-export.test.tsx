// SPDX-License-Identifier: Apache-2.0

// Tests for exporting the Drafts page, against a simulated server.

import { startingPlanningSettings } from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { added, noPeople } from "./test-lists-page.tsx";
import { streamsAnswer } from "./test-releases.ts";
import {
  bodyOf,
  fictionalUser,
  renderApp,
  savedFiles,
  serverAnswers,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const reading = (extra: readonly string[]) => () =>
  Response.json({
    ...fictionalUser,
    permissions: ["configuration:view", "people:view", ...extra],
  });

function openDrafts(session: () => Response) {
  const files = savedFiles();
  const fetch = serverAnswers({
    "GET /api/session": session,
    "GET /api/people": noPeople,
    "GET /api/lists": () => Response.json({ lists: [added] }),
    "GET /api/release-streams": streamsAnswer([]),
    "GET /api/planning-settings": () => Response.json(startingPlanningSettings),
    "POST /api/exports": () => Response.json({ recorded: true }),
  });
  renderApp("/drafts?tab=all");
  return { files, fetch };
}

async function exportCsv() {
  await screen.findByRole("grid", { name: "Drafts" });
  await userEvent.click(screen.getByRole("button", { name: "Export" }));
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "CSV file" }),
  );
}

describe("exporting the Drafts page", () => {
  it("asks first, naming What changes and Reason under every class the role sees, then records the export", async () => {
    // Given the Drafts page, read by a role that sees Personal and Confidential data
    const { files, fetch } = openDrafts(
      reading(["personal:view", "confidential:view"]),
    );

    // When it is exported as a CSV file
    await exportCsv();

    // Then the question names both classes, each with What changes and Reason
    const dialog = await screen.findByRole("dialog", {
      name: "Export Confidential and Personal data?",
    });
    expect(dialog.textContent).toContain(
      "Confidential data (What changes, Reason)",
    );
    expect(dialog.textContent).toContain(
      "Personal data (What changes, Reason)",
    );
    expect(files).toHaveLength(0);

    // When Export is chosen, the export is recorded as of Drafts, then the file saved
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Export" }),
    );
    await waitFor(() => {
      expect(files).toHaveLength(1);
    });
    expect(bodyOf(fetch, "POST", "/api/exports")).toEqual([
      expect.objectContaining({ table: "drafts", details: [] }),
    ]);
  });

  it("names only the classes the role sees", async () => {
    openDrafts(reading(["personal:view"]));

    await exportCsv();

    const dialog = await screen.findByRole("dialog", {
      name: "Export Personal data?",
    });
    expect(dialog.textContent).toContain(
      "Personal data (What changes, Reason)",
    );
  });

  it("saves at once, recording nothing, for a role that sees only General data", async () => {
    const { files, fetch } = openDrafts(reading([]));

    await exportCsv();

    await waitFor(() => {
      expect(files).toHaveLength(1);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bodyOf(fetch, "POST", "/api/exports")).toEqual([]);
  });

  it("saves at once, recording nothing, with What changes and Reason hidden", async () => {
    const { files, fetch } = openDrafts(
      reading(["personal:view", "confidential:view"]),
    );
    await screen.findByRole("grid", { name: "Drafts" });

    for (const column of ["What changes", "Reason"]) {
      await userEvent.click(
        screen.getByRole("button", {
          name: (label) => label.startsWith(`${column} column`),
        }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Hide column" }),
      );
    }
    await exportCsv();

    await waitFor(() => {
      expect(files).toHaveLength(1);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bodyOf(fetch, "POST", "/api/exports")).toEqual([]);
  });
});
