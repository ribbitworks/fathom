// SPDX-License-Identifier: Apache-2.0

// Tests of which records a Link to another table column offers, and in what order.

import { describe, expect, it } from "vitest";
import { linkableChoices } from "./linkable-records.ts";
import { choice } from "./lists.ts";
import { pendingId } from "./grid-drafts.ts";

const record = (id: string, name: string, draft?: { action: string }) => ({
  id,
  name,
  ...(draft === undefined ? {} : { draft }),
});

const offer = (one: { id: string; name: string }, retired: boolean) =>
  choice(one.id, one.name, retired);

describe("the records a link column offers", () => {
  it("offers those Fathom holds, A to Z by name", () => {
    expect(
      linkableChoices(
        [record("r2", "Blake"), record("r1", "avery"), record("r3", "Casey")],
        { offer },
      ).map(({ id }) => id),
    ).toEqual(["r1", "r2", "r3"]);
  });

  it("leaves out those drafted to be added or still being added", () => {
    expect(
      linkableChoices(
        [
          record("r1", "Avery"),
          record("r2", "Blake", { action: "created" }),
          record(pendingId(), "Casey"),
        ],
        { offer },
      ).map(({ id }) => id),
    ).toEqual(["r1"]);
  });

  it("no longer offers those drafted to be removed or gone, though they stay where linked", () => {
    expect(
      linkableChoices(
        [
          record("r1", "Avery"),
          record("r2", "Blake", { action: "deleted" }),
          record("r3", "Casey"),
        ],
        { offer, gone: ({ id }) => id === "r3" },
      ).map(({ id, retired }) => [id, retired]),
    ).toEqual([
      ["r1", false],
      ["r2", true],
      ["r3", true],
    ]);
  });
});
