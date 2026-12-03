// SPDX-License-Identifier: Apache-2.0

// Tests that opening a record's details on each of the Releases page's tabs draws again only the rows
// it marks or unmarks, with the server's responses simulated.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordsRedrawn } from "./test-redrawn-rows.ts";
import {
  fictionalMinors,
  fictionalRelease,
  fictionalStream,
  streamId,
  streamsAnswer,
} from "./test-releases.ts";
import { currentRows } from "./test-open-row.tsx";
import { renderApp, serverAnswers, signedIn } from "./test-support.tsx";

vi.mock("./grid-row.tsx", async (actual) =>
  (await import("./test-redrawn-rows.ts")).countingRows(await actual()),
);

// Which cycles the tables show depends on the day, here in Fictional Majors' second cycle, 27.2.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-05-15T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const release = fictionalRelease({
  firstCycle: "2027-04-01",
  lastCycle: "2027-04-01",
});
const shown = [
  fictionalStream({
    releases: [
      release,
      fictionalRelease({
        id: "30000000-0000-4000-8000-000000000002",
        keyNumber: 2,
        name: "Fictional Two",
        firstCycle: "2027-07-01",
        lastCycle: "2027-07-01",
      }),
    ],
  }),
  fictionalMinors({ keyNumber: 2 }),
];

describe("opening a record's details on the Releases page", () => {
  it.each([
    ["Releases", "/releases", "Fictional One", release.id],
    [
      "Cycles",
      "/releases?tab=cycles",
      "Fictional Majors: 27.2",
      `${streamId} 2027-04-01`,
    ],
    ["Schedules", "/releases?tab=schedules", "Fictional Majors", streamId],
  ])("draws only the row it marks on %s", async (table, path, name, id) => {
    serverAnswers({
      "GET /api/session": signedIn,
      "GET /api/release-streams": streamsAnswer(shown),
    });
    renderApp(path);
    await screen.findByRole("grid", { name: table });
    const drawn = await recordsRedrawn(async () => {
      await userEvent.click(
        screen.getByRole("button", { name: `Show details of ${name}` }),
      );
      await waitFor(() => {
        expect(currentRows()).toHaveLength(1);
      });
    });
    expect(drawn).toEqual([id]);
  });
});
