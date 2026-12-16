// SPDX-License-Identifier: Apache-2.0

// Unit tests for the Next change each of a person's drafts holds: the reader's version, and the
// submitted one beneath their private change.

import { describe, expect, it } from "vitest";
import { type Draft, noDraft, takesBack } from "./draft-records.ts";
import type { NextChange } from "./next-change.ts";
import { withNextChanges } from "./next-changes-read.ts";

const submitted: Draft = {
  action: "changed",
  fields: { managerId: "m1", managerFrom: "2099-06-01" },
  state: "waiting",
  reason: null,
  sequence: 1,
};
const own: Draft = {
  ...submitted,
  fields: { ...submitted.fields, employeeId: "E2" },
  sequence: 2,
  unpublished: true,
  shared: submitted,
};
const takenBack: Draft = { ...own, ...noDraft };
const removal: Draft = { ...own, action: "deleted", fields: {} };

const next = (drafted: string | undefined, live?: string): NextChange => ({
  live,
  drafted,
  moved: undefined,
  by: undefined,
  revealedLive: new Set(),
  revealedDrafted: new Set(),
});
const unmoved = next("2099-12-01", "2099-12-01");

// A person's draft with Next change, from what is stored and what of it the day shown holds.
const shown = (
  stored: Draft,
  onDay: Draft | undefined,
  nexts?: { own: NextChange; beneath: NextChange | undefined },
) =>
  withNextChanges(
    new Map([["p1", stored]]),
    new Map(onDay === undefined ? [] : [["p1", onDay]]),
    new Map(nexts === undefined ? [] : [["p1", nexts]]),
  ).get("p1");

describe("the Next change a person's drafts hold", () => {
  it("is left out where no draft moves it, or the reader isn't sent it", () => {
    expect(shown(own, own, { own: unmoved, beneath: unmoved })).toEqual(own);
    expect(shown(own, own)).toEqual(own);
    expect(
      shown(submitted, undefined, { own: unmoved, beneath: undefined }),
    ).toBeUndefined();
  });

  it("is held by a submitted draft alone, though nothing else of it applies that day", () => {
    const moved = { own: next("2099-06-01"), beneath: undefined };

    expect(shown(submitted, submitted, moved)?.fields).toEqual({
      ...submitted.fields,
      nextChange: "2099-06-01",
    });
    expect(shown(submitted, undefined, moved)?.fields).toEqual({
      nextChange: "2099-06-01",
    });
  });

  it("is null where a draft leaves none", () => {
    const none = { own: next(undefined, "2099-12-01"), beneath: undefined };

    expect(shown(submitted, undefined, none)?.fields).toEqual({
      nextChange: null,
    });
  });

  it("is each draft's own where both move it", () => {
    const both = shown(own, own, {
      own: next("2099-03-01"),
      beneath: next("2099-06-01"),
    });

    expect(both?.fields.nextChange).toBe("2099-03-01");
    expect(both?.shared?.fields.nextChange).toBe("2099-06-01");
  });

  it("is the reader's own alone where only their change moves it", () => {
    const mine = shown(own, own, { own: next("2099-03-01"), beneath: unmoved });

    expect(mine?.fields.nextChange).toBe("2099-03-01");
    expect(mine?.shared).toEqual(submitted);
  });

  it("keeps the submitted draft beneath on a day with nothing else of it, without its later fields", () => {
    const onDay: Draft = {
      ...own,
      fields: { employeeId: "E2" },
    };
    delete onDay.shared;
    const both = shown(own, onDay, {
      own: next("2099-06-01"),
      beneath: next("2099-06-01"),
    });

    expect(both?.fields).toEqual({
      employeeId: "E2",
      nextChange: "2099-06-01",
    });
    expect(both?.shared?.fields).toEqual({ nextChange: "2099-06-01" });
    expect(both && takesBack(both)).toBe(false);
  });

  it("is the submitted draft's alone beneath a removal or a taking back", () => {
    const beneath = { own: unmoved, beneath: next("2099-06-01") };

    const removed = shown(removal, removal, beneath);
    expect([removed?.action, removed?.fields]).toEqual(["deleted", {}]);
    expect(removed?.shared?.fields.nextChange).toBe("2099-06-01");

    const back = shown(takenBack, undefined, beneath);
    expect(back && takesBack(back)).toBe(true);
    expect(back?.shared?.fields).toEqual({ nextChange: "2099-06-01" });
  });
});
