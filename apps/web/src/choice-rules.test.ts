// SPDX-License-Identifier: Apache-2.0

// Tests for how pasted lines become choices, which names will do, and which choice a built-in list
// keeps offered.

import { type Choice, type List, listLengths } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  choiceNameProblem,
  lastKept,
  pastedChoices,
  pasteProblem,
  retirable,
} from "./choice-rules.ts";
import { fictionalChoice } from "./test-support.tsx";

describe("pasting lines", () => {
  it("makes a choice of each non-empty line, with a description after a tab", () => {
    expect(
      pastedChoices("Kestrel Bay\tHead office.\r\n\n  Northmere \nAsh\tA\tB"),
    ).toEqual([
      { label: "Kestrel Bay", description: "Head office." },
      { label: "Northmere", description: "" },
      { label: "Ash", description: "A B" },
    ]);
  });
});

describe("a choice's name", () => {
  const sites: List = {
    id: "l1",
    keyNumber: 1,
    name: "Fictional Sites",
    description: "",
    visibility: "general",
    retired: false,
    builtIn: null,
    choices: [{ ...fictionalChoice("k"), label: "Kestrel Bay" }],
  };

  it("is refused when another choice has it, whatever its case", () => {
    expect(choiceNameProblem(sites, " kestrel bay")).toBe(
      "Another choice has that name.",
    );
    expect(choiceNameProblem(sites, "Kestrel Bay", "k")).toBeUndefined();
  });

  it("is refused when pasted twice, naming the line among several", () => {
    expect(
      pasteProblem(sites, [
        { label: "Northmere", description: "" },
        { label: "northmere", description: "" },
      ]),
    ).toBe("Line 2: Another choice has that name.");
    expect(pasteProblem(sites, [{ label: "", description: "" }])).toBe(
      "Name needed",
    );
  });

  it("is pasted with a description no longer than a list's allows", () => {
    const long = "x".repeat(listLengths.description + 1);
    expect(
      pasteProblem(sites, [
        { label: "Ash", description: "" },
        { label: "Elm", description: long },
      ]),
    ).toBe("Line 2: Description is too long.");
    expect(
      pasteProblem(sites, [{ label: "Ash", description: "" }]),
    ).toBeUndefined();
  });

  it("is pasted at most a thousand lines at once", () => {
    const lines = Array.from({ length: 1001 }, (_, index) => ({
      label: `Fictional ${String(index)}`,
      description: "",
    }));
    expect(pasteProblem(sites, lines)).toBe("Up to 1000 lines at once");
  });
});

describe("the last choice a built-in list keeps", () => {
  const states = (...meant: Choice[]): List => ({
    id: "l1",
    keyNumber: 1,
    name: "Fictional States",
    description: "",
    visibility: "confidential",
    retired: false,
    builtIn: "hiring-states",
    choices: meant,
  });
  const proposed = { ...fictionalChoice("p"), meaning: "proposed" as const };
  const open = { ...fictionalChoice("o"), meaning: "open" as const };
  const approved = { ...fictionalChoice("a"), meaning: "open" as const };

  it("is the only one offered with its meaning", () => {
    const list = states(proposed, open, approved);
    expect(lastKept(list, proposed)).toBe("proposed");
    expect(lastKept(list, open)).toBeUndefined();
  });

  it("leaves out others that are retired or drafted to be removed", () => {
    const removed = {
      ...approved,
      draft: {
        action: "deleted" as const,
        changed: [],
        live: {},
        state: "waiting" as const,
        madeBy: null,
        madeAt: null,
      },
    };
    expect(lastKept(states(open, removed), open)).toBe("open");
    expect(lastKept(states(open, { ...approved, retired: true }), open)).toBe(
      "open",
    );
  });

  it("counts another whose removal was rejected, as it stays", () => {
    const kept = {
      ...approved,
      draft: {
        action: "deleted" as const,
        changed: [],
        live: {},
        state: "rejected" as const,
        madeBy: null,
        madeAt: null,
      },
    };
    expect(lastKept(states(open, kept), open)).toBeUndefined();
  });

  it("is never a retired choice, nor one in a list without meanings", () => {
    expect(
      lastKept(states({ ...open, retired: true }), {
        ...open,
        retired: true,
      }),
    ).toBeUndefined();
    const plain = fictionalChoice("x");
    expect(
      lastKept({ ...states(plain), builtIn: null }, plain),
    ).toBeUndefined();
  });

  it("is the last offered choice in Positions", () => {
    const positions = (...held: Choice[]): List => ({
      ...states(...held),
      visibility: "general",
      builtIn: "positions",
    });
    const employee = fictionalChoice("e");
    const manager = fictionalChoice("m");
    expect(lastKept(positions(employee, manager), employee)).toBeUndefined();
    expect(
      lastKept(positions(employee, { ...manager, retired: true }), employee),
    ).toBe("any");
  });
});

describe("whether a choice may be retired or restored", () => {
  const live = fictionalChoice("c1");
  const drafted = (draft: object): Choice => ({
    ...live,
    draft: {
      action: "changed",
      changed: [],
      state: "waiting",
      madeBy: "Fictional Editor",
      madeAt: "2026-10-30T15:00:00.000Z",
      discardable: true,
      live: {},
      ...draft,
    },
  });

  it("may be, while live", () => {
    expect(retirable(live)).toBe(true);
  });

  it("may not be, once a draft removes it", () => {
    expect(retirable(drafted({ action: "deleted" }))).toBe(false);
  });

  it("may not be, while only drafted to be added", () => {
    expect(retirable(drafted({ action: "created" }))).toBe(false);
  });

  it("may not be, while a private discard takes back a published draft adding it", () => {
    const takingBack = drafted({
      unpublished: true,
      takesBack: true,
      shared: { action: "created", state: "waiting", fields: {}, changed: [] },
    });
    expect(retirable(takingBack)).toBe(false);
  });
});
