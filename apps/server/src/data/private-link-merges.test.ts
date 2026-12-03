// SPDX-License-Identifier: Apache-2.0

// Unit tests for a private change once its links are merged into the values others see now.

import { describe, expect, it } from "vitest";
import { withMerged } from "./private-link-merges.ts";
import { privateChange } from "./test-private-changes.ts";

const contact = "value:contact";
const people = (...ids: string[]) => ({ people: ids });

const merged = (
  was: unknown,
  mine: unknown,
  theirs: unknown,
  live?: Record<string, unknown>,
) => {
  const row = privateChange({ [contact]: mine }, { [contact]: was });
  const conflict = {
    field: contact,
    was,
    mine,
    theirs,
    state: "waiting" as const,
  };
  const { fields, startedFrom } = withMerged(
    row,
    live,
    [conflict],
    (id) => id !== "p-removed",
  );
  return { fields, startedFrom };
};

describe("a private change with its links merged", () => {
  it("holds both sides' links, over the value others see now", () => {
    const theirs = people("p-a", "p-joining");
    expect(merged(people("p-a"), people("p-a", "p-b"), theirs)).toEqual({
      fields: { [contact]: people("p-a", "p-b", "p-joining") },
      startedFrom: { [contact]: theirs },
    });
  });

  it("leaves out someone removed since", () => {
    expect(merged(null, people("p-a"), people("p-removed")).fields).toEqual({
      [contact]: people("p-a"),
    });
  });

  it("empties a live value when nobody is left", () => {
    expect(
      merged(people("p-a"), [], people("p-removed"), {
        [contact]: people("p-a"),
      }).fields,
    ).toEqual({ [contact]: [] });
  });

  it("changes nothing where the merged value is the live one", () => {
    expect(
      merged(people("p-a", "p-b"), people("p-a"), people("p-a", "p-b"), {
        [contact]: people("p-a"),
      }).fields,
    ).toEqual({});
  });
});
