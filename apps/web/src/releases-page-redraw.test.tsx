// SPDX-License-Identifier: Apache-2.0

// Tests that opening a record's details on each of the Releases page's tabs draws again only the rows
// it marks or unmarks, with the server's responses simulated.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countingRows, drawnRows, forgetDrawnRows } from "./test-drawn-rows.ts";
import {
  fictionalMinors,
  fictionalRelease,
  fictionalStream,
  streamId,
  streamsAnswer,
} from "./test-releases.ts";
import { currentRows } from "./test-open-row.tsx";
import { renderApp, serverAnswers, signedIn } from "./test-support.tsx";

// Semgrep can't parse typeof import() as a type argument.
type Releases = typeof import("./release-table.tsx");
type Cycles = typeof import("./cycle-table.tsx");
type Schedules = typeof import("./stream-table.tsx");

vi.mock("./release-table.tsx", async (actual) => {
  const tables = await actual<Releases>();
  return {
    ...tables,
    releaseTable: (...given: Parameters<Releases["releaseTable"]>) =>
      countingRows(tables.releaseTable(...given)),
  };
});
vi.mock("./cycle-table.tsx", async (actual) => {
  const tables = await actual<Cycles>();
  return {
    ...tables,
    cycleTable: (...given: Parameters<Cycles["cycleTable"]>) =>
      countingRows(tables.cycleTable(...given)),
  };
});
vi.mock("./stream-table.tsx", async (actual) => {
  const tables = await actual<Schedules>();
  return {
    ...tables,
    streamTable: (...given: Parameters<Schedules["streamTable"]>) =>
      countingRows(tables.streamTable(...given)),
  };
});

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
    forgetDrawnRows();
    await userEvent.click(
      screen.getByRole("button", { name: `Show details of ${name}` }),
    );
    await waitFor(() => {
      expect(currentRows()).toHaveLength(1);
    });
    expect(drawnRows()).toEqual(new Set([id]));
  });
});
