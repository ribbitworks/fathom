// SPDX-License-Identifier: Apache-2.0

// Tests for the Lists page under the user's private change over another's waiting draft: the
// private row, the waiting draft's row, then Live, in the table and in a list's panel.

import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { recordCell, renderApp, serverAnswers } from "./test-support.tsx";
import {
  choice,
  editor,
  listsGrid,
  locations,
  openPanel,
  row,
  waiting,
} from "./test-lists-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const yours = { ...waiting, unpublished: true, madeBy: "Fictional User" };

// Harbour, with the user's private change over the published draft renaming it, in the state given.
const harbour = (state: "waiting" | "rejected") =>
  choice("c1", "Harbourside", {
    description: "By the water",
    draft: {
      ...yours,
      action: "changed",
      changed: ["label", "description"],
      live: { label: "Harbour", description: "" },
      shared: {
        action: "changed",
        state,
        fields: { label: "Harbourside", description: "Waterfront" },
        changed: ["label", "description"],
        changedBy: { label: "Fictional Editor" },
      },
    },
  });

// Locations, whose choice Harbour another's waiting draft renames to Harbourside, describing it as
// Waterfront, and the user's private change over it describing it otherwise; and a waiting draft
// adding Quay, with the user's private change to the list's description.
const overWaiting = {
  ...locations,
  description: "Where people work.",
  draft: {
    ...yours,
    action: "changed",
    changed: ["description"],
    live: { description: locations.description },
  },
  choices: [
    harbour("waiting"),
    choice("c2", "Quay", {
      draft: { ...waiting, action: "created", changed: ["label"], live: {} },
    }),
  ],
};

const answers = {
  "GET /api/session": editor,
  "GET /api/lists": () => Response.json({ lists: [overWaiting] }),
};

// The answers with Locations' choices changed as given.
const withChoices = (
  change: (choices: typeof overWaiting.choices) => unknown[],
) => ({
  ...answers,
  "GET /api/lists": () =>
    Response.json({
      lists: [{ ...overWaiting, choices: change(overWaiting.choices) }],
    }),
});

// Harbour's published draft rejected, the user's private change still over it.
const overRejected = withChoices(([, ...others]) => [
  harbour("rejected"),
  ...others,
]);

// A waiting draft adding Pier, and the user's private change over it describing it.
const overAdding = withChoices((choices) => [
  ...choices,
  choice("c3", "Pier", {
    description: "Old pier",
    draft: {
      ...yours,
      action: "created",
      changed: ["label", "description"],
      live: {},
      shared: {
        action: "created",
        state: "waiting",
        fields: { label: "Pier", description: "" },
        changed: ["label"],
        changedBy: { label: "Fictional Editor" },
      },
    },
  }),
]);

// The user's private reorder over a waiting one moving Harbour after Quay and Pier.
const overMoving = {
  ...answers,
  "GET /api/lists": () =>
    Response.json({
      lists: [
        {
          ...overWaiting,
          choices: [
            ...overWaiting.choices,
            choice("c3", "Pier", { description: "" }),
          ],
          orderDraft: {
            ...yours,
            live: ["c1", "c2", "c3"],
            shared: {
              action: "changed",
              state: "waiting",
              fields: ["c2", "c3", "c1"],
              changed: [],
            },
          },
        },
      ],
    }),
};

// The rows drawn for a record, from its own, by whether each is the waiting draft's or Live.
const kinds = (first: Element | null | undefined, count: number) =>
  Array.from({ length: count }, (_, index) => {
    let at = first;
    for (let step = 0; step < index; step += 1) at = at?.nextElementSibling;
    return at?.className.includes("sharedRow") === true
      ? "waiting"
      : at?.getAttribute("aria-hidden") === "true"
        ? "live"
        : "own";
  });

describe("the Lists table under a private change over a waiting draft", () => {
  it("shows the private row, then the list as everyone else sees it, then Live", async () => {
    serverAnswers(answers);
    renderApp("/lists");
    await listsGrid();

    const own = recordCell("l1", "name")?.closest("tr");
    expect(kinds(own, 3)).toEqual(["own", "waiting", "live"]);
    expect(own?.nextElementSibling?.textContent).toContain(
      locations.description,
    );
  });

  it("tints no cell of the private row", async () => {
    serverAnswers(answers);
    renderApp("/lists");
    await listsGrid();

    expect(
      recordCell("l1", "name")
        ?.closest("tr")
        ?.querySelector('[class*="draftCell"]'),
    ).toBeNull();
  });

  it("shows the live row alone under Live only", async () => {
    serverAnswers(answers);
    renderApp("/lists?show=live");
    await listsGrid();

    expect(document.querySelector('[class*="sharedRow"]')).toBeNull();
  });

  it("shows the private row alone with drafts applied", async () => {
    serverAnswers(answers);
    renderApp("/lists?show=drafts");
    await listsGrid();

    expect(document.querySelector('[class*="sharedRow"]')).toBeNull();
  });
});

describe("a list's panel under a private change over a waiting draft", () => {
  it("shows the private choice row, then the choice as everyone else sees it, then Live", async () => {
    await openPanel(answers);

    expect(kinds(row("c1"), 3)).toEqual(["own", "waiting", "live"]);
    const waiting = row("c1").nextElementSibling?.textContent;
    expect([
      waiting?.includes("Harbourside"),
      waiting?.includes("Waterfront"),
    ]).toEqual([true, true]);
  });

  it("marks the name the waiting draft gives with its dot, and the description with the ring", async () => {
    await openPanel(answers);

    const markIn = (field: string) =>
      ["draftMark", "privateMark"].find(
        (mark) =>
          row("c1")
            .querySelector(`[data-field="${field}"]`)
            ?.querySelector(`[class*="${mark}"]`) != null,
      );
    expect([markIn("label"), markIn("description")]).toEqual([
      "draftMark",
      "privateMark",
    ]);
  });

  it("shows a rejected published draft's choice row as rejected", async () => {
    await openPanel(overRejected);

    expect(row("c1").nextElementSibling?.className).toMatch(/rejectedRow/);
  });

  it("shows a published draft adding a choice under the private row, with no Live row", async () => {
    await openPanel(overAdding);

    const waiting = row("c3").nextElementSibling;
    expect([
      kinds(row("c3"), 2),
      waiting?.textContent.includes("Pier"),
      waiting?.textContent.includes("Old pier"),
    ]).toEqual([["own", "waiting"], true, false]);
  });

  it("marks the choice as everyone else sees it moved by the published reorder", async () => {
    await openPanel(overMoving);

    expect(row("c1").nextElementSibling?.textContent).toContain(
      "live place 1st",
    );
  });

  it("shows no waiting row under Live only", async () => {
    await openPanel(answers, "/lists/l1?show=live");

    expect(document.querySelector('[class*="sharedRow"]')).toBeNull();
  });

  it("shows no waiting row with drafts applied", async () => {
    await openPanel(answers, "/lists/l1?show=drafts");

    expect(screen.queryByText("Harbour")).toBeNull();
    expect(document.querySelector('[class*="sharedRow"]')).toBeNull();
  });
});
