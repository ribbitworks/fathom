// SPDX-License-Identifier: Apache-2.0

// Tests that every built-in column a table shows is named in the shared list of built-in headings,
// which an added column can't take.

import { builtInHeadings, type ColumnTable } from "@fathom/shared";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openWith } from "./test-feature-columns.tsx";
import { openPeople, role, site } from "./test-people-page.tsx";
import { featurePlan, openPage, plan } from "./test-projects-page.tsx";
import { fictionalStream, streamsAnswer } from "./test-releases.ts";
import { fictionalUser, renderApp, serverAnswers } from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

// A heading as it shows, without words only screen readers hear beside it, such as a column's class;
// a heading only screen readers hear, such as the row menu column's, by those words.
const shownText = (header: HTMLElement) => {
  const shown = header.cloneNode(true) as HTMLElement;
  for (const hidden of shown.querySelectorAll(".mantine-VisuallyHidden-root")) {
    hidden.remove();
  }
  return shown.textContent.trim() || header.textContent.trim();
};

const shownHeadings = async () =>
  (await screen.findAllByRole("columnheader"))
    .map(shownText)
    .filter((heading) => heading !== "");

const expectListed = async (table: ColumnTable, added: string[] = []) => {
  // eslint-disable-next-line security/detect-object-injection -- the table is one of columnTables
  const listed = [...builtInHeadings[table], ...added];
  const shown = await shownHeadings();
  expect(shown.length).toBeGreaterThan(1);
  expect(shown.filter((heading) => !listed.includes(heading))).toEqual([]);
};

const everything = [
  "plan:view",
  "plan:edit",
  "features:view",
  "features:edit",
  "people:view",
  "configuration:view",
];

describe("the built-in columns a table shows", () => {
  it.each([
    ["projects", "/projects"],
    ["customers", "/projects?tab=customers"],
    ["milestones", "/projects?tab=milestones"],
    ["proposals", "/projects?tab=proposals"],
  ] as const)("are all named in the list for %s", async (table, path) => {
    await openPage(path, plan());
    await expectListed(table);
  });

  it.each([
    ["features", "/features"],
    ["activities", "/activities"],
  ] as const)("are all named in the list for %s", async (table, path) => {
    await openWith(featurePlan(), {}, everything, path);
    await expectListed(table);
  });

  it.each([
    ["releases", "/releases"],
    ["schedules", "/releases?tab=schedules"],
  ] as const)("are all named in the list for %s", async (table, path) => {
    serverAnswers({
      "GET /api/session": () =>
        Response.json({ ...fictionalUser, permissions: everything }),
      "GET /api/lists": () => Response.json({ lists: [] }),
      "GET /api/release-streams": streamsAnswer([fictionalStream()]),
    });
    renderApp(path);
    await expectListed(table);
  });

  it("are all named in the list for people", async () => {
    await openPeople();
    await expectListed("people", [site.name, role.name]);
  });
});
