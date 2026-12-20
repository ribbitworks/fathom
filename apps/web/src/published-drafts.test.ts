// SPDX-License-Identifier: Apache-2.0

// Unit tests for a private change's draft as the published draft it stands over, its live values,
// and for records as everyone else sees them under the user's private change.

import { describe, expect, it } from "vitest";
import {
  asPublishedDraft,
  asShared,
  listAsShared,
  liveUnderShared,
} from "./published-drafts.ts";

describe("a private change's draft as the published draft it stands over", () => {
  const mine = {
    id: "row-1",
    action: "changed",
    state: "waiting",
    madeBy: "Fictional Maker",
    editors: ["Fictional Other", "Fictional Maker"],
    unpublished: true,
    takesBack: true,
  };

  it("takes the published draft's maker where the read names them", () => {
    expect(
      asPublishedDraft(mine, {
        action: "created",
        state: "rejected",
        reason: "Too soon",
        madeBy: "Fictional Other",
        madeAs: "Engineering Manager",
        madeAt: "2027-01-04T10:00:00.000Z",
        editors: ["Fictional Other"],
      }),
    ).toEqual({
      id: "row-1",
      action: "created",
      state: "rejected",
      reason: "Too soon",
      changedBy: undefined,
      madeBy: "Fictional Other",
      madeAs: "Engineering Manager",
      madeAt: "2027-01-04T10:00:00.000Z",
      editors: ["Fictional Other"],
      unpublished: undefined,
      takesBack: undefined,
      shared: undefined,
    });
  });

  it("keeps the private change's maker where the read names none", () => {
    expect(
      asPublishedDraft(mine, { action: "changed", state: "waiting" }),
    ).toMatchObject({ madeBy: "Fictional Maker", unpublished: undefined });
  });

  it("names the days of the published draft's own changes, not the private change's", () => {
    const dated = { ...mine, takesEffect: { positionId: "2026-03-02" } };
    const over = { action: "changed" as const, state: "waiting" as const };

    expect(asPublishedDraft(dated, over)).toMatchObject({
      takesEffect: undefined,
    });
    expect(
      asPublishedDraft(dated, {
        ...over,
        takesEffect: { isManager: "2026-04-01" },
      }),
    ).toMatchObject({ takesEffect: { isManager: "2026-04-01" } });
  });
});

const waiting = {
  state: "waiting" as const,
  madeBy: "Fictional Editor",
  madeAt: "2026-11-01T10:00:00.000Z",
};

// A person-like record with a column's values in two maps, whose private change renames them and
// sets column c1, over a published draft giving c1 another value and emptying c2.
const record = {
  id: "r1",
  name: "Fictional Mine",
  values: { c1: ["mine"], c3: ["kept"] },
  links: { c2: [{ url: "https://example.test/mine", label: "Mine" }], c4: [] },
  draft: {
    ...waiting,
    action: "changed" as const,
    changed: ["name", "c1", "c2"],
    live: { name: "Fictional Live", values: { c1: [] }, links: { c2: [] } },
    unpublished: true,
    discardable: true,
    shared: {
      action: "changed" as const,
      state: "waiting" as const,
      fields: { name: "Fictional Live", values: { c1: ["theirs"] } },
      changed: ["name", "c1", "c2"],
    },
  },
};

describe("a record as everyone else sees it", () => {
  it("has the published draft's values, every other column's kept, and one it leaves out empty", () => {
    const shared = asShared(record);
    expect([shared.name, shared.values, shared.links]).toEqual([
      "Fictional Live",
      { c1: ["theirs"], c3: ["kept"] },
      { c4: [] },
    ]);
  });

  it("has the published draft, changing only what differs from live, discarded as the private change is", () => {
    expect(asShared(record).draft).toMatchObject({
      action: "changed",
      state: "waiting",
      changed: ["c1"],
      unpublished: undefined,
      shared: undefined,
      discardable: true,
    });
  });

  it("is as it is live under a private change over none", () => {
    const live = asShared({
      ...record,
      draft: { ...record.draft, shared: undefined },
    });
    expect([live.name, live.values, live.links, live.draft]).toEqual([
      "Fictional Live",
      { c1: [], c3: ["kept"] },
      { c2: [], c4: [] },
      undefined,
    ]);
  });

  it("is as it is under a published draft alone", () => {
    const published = {
      ...record,
      draft: { ...record.draft, unpublished: undefined },
    };
    expect(asShared(published)).toBe(published);
  });
});

describe("a private change's live values under a published draft", () => {
  const draft = {
    changed: ["code"],
    live: { code: "OLD", values: { c1: ["live"] } },
    shared: { changed: ["code", "name", "c2", "c1"] },
  };
  const held = {
    name: "Fictional Live",
    code: "MINE",
    values: { c1: ["mine"], c2: ["kept"], c3: ["other"] },
    links: {},
  };

  it("takes from the record the values the change puts back as they are live", () => {
    expect(liveUnderShared(draft, held)).toEqual({
      name: "Fictional Live",
      code: "OLD",
      values: { c1: ["live"], c2: ["kept"] },
    });
  });

  it("takes column values from the record where the change holds none of its own", () => {
    expect(
      liveUnderShared({ ...draft, live: { code: "OLD" } }, held).values,
    ).toEqual({ c1: ["mine"], c2: ["kept"] });
  });

  it("is the change's own where it puts none back, or stands over no published draft", () => {
    expect([
      liveUnderShared({ ...draft, shared: undefined }, held),
      liveUnderShared({ changed: ["code"], live: undefined }, held),
    ]).toEqual([draft.live, {}]);
  });
});

describe("a list as everyone else sees it", () => {
  it("has its choices in the live order under a private order over none", () => {
    const choice = (id: string) => ({
      id,
      keyNumber: 1,
      label: id,
      retired: false,
    });
    const list = listAsShared({
      id: "l1",
      keyNumber: 1,
      name: "Kind",
      description: "",
      visibility: "general",
      retired: false,
      choices: [choice("c2"), choice("c1")],
      orderDraft: { ...waiting, live: ["c1", "c2"], unpublished: true },
    } as never);
    expect([list.choices.map(({ id }) => id), list.orderDraft]).toEqual([
      ["c1", "c2"],
      undefined,
    ]);
  });
});
