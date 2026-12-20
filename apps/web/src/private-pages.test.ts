// SPDX-License-Identifier: Apache-2.0

// Tests for where removing a page under Mine leaves its maker, and for a page's name refusals,
// shared by New page and Rename page.

import { describe, expect, it } from "vitest";
import { privatePageCaps, tooManyColumns } from "@fathom/shared";
import {
  landingAfter,
  newColumnTurnedOff,
  pageNameProblem,
  pagesMoved,
} from "./private-pages.ts";
import { followUps } from "./test-private-pages.ts";

const pages = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("pagesMoved", () => {
  const listed = ["a", "b", "c"].map((id, position) => ({
    id,
    name: `Fictional ${id}`,
    position,
  }));

  it("puts the page at its new place, renumbering every place", () => {
    expect(pagesMoved(listed, "a", 2)).toEqual([
      { id: "b", name: "Fictional b", position: 0 },
      { id: "c", name: "Fictional c", position: 1 },
      { id: "a", name: "Fictional a", position: 2 },
    ]);
  });

  it("leaves the pages as they are when the page isn't among them", () => {
    expect(pagesMoved(listed, "z", 0)).toEqual(listed);
  });
});

describe("landingAfter", () => {
  it("is the page after the one removed", () => {
    expect(landingAfter(pages, "b")).toBe("c");
  });

  it("is the page before, for the last", () => {
    expect(landingAfter(pages, "c")).toBe("b");
  });

  it("is the next, for the first", () => {
    expect(landingAfter(pages, "a")).toBe("b");
  });

  it("is none, for the Overview, once no page is left", () => {
    expect(landingAfter([{ id: "a" }], "a")).toBeUndefined();
  });

  it("is none, for the Overview, for a page no longer listed", () => {
    expect(landingAfter(pages, "d")).toBeUndefined();
  });
});

const named = [
  { id: "a", name: "Follow-ups" },
  { id: "b", name: "Customer asks" },
];

describe("pageNameProblem", () => {
  it("needs a name", () => {
    expect(pageNameProblem("  ", named, undefined, false)).toBe("Name needed");
  });

  it("refuses another page's name, ignoring letter case", () => {
    expect(pageNameProblem("customer ASKS", named, "a", false)).toBe(
      "Another page has that name.",
    );
  });

  it("lets a page keep its own name", () => {
    expect(pageNameProblem("Follow-ups", named, "a", false)).toBeUndefined();
  });

  it("refuses a name the server said was taken", () => {
    expect(pageNameProblem("Ideas", named, "a", true)).toBe(
      "Another page has that name.",
    );
  });
});

describe("newColumnTurnedOff", () => {
  const ofColumns = (count: number) => ({
    columns: Array.from({ length: count }).flatMap(() =>
      followUps([]).columns.slice(0, 1),
    ),
  });
  it.each([
    ["a page not read yet", undefined, undefined],
    [
      "a page a column short of the most",
      privatePageCaps.columns - 1,
      undefined,
    ],
    ["a page of the most columns", privatePageCaps.columns, tooManyColumns],
  ])("says why for %s", (_, count, reason) => {
    expect(
      newColumnTurnedOff(count === undefined ? undefined : ofColumns(count)),
    ).toBe(reason);
  });
});
