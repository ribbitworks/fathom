// SPDX-License-Identifier: Apache-2.0

// Tests for records and columns as they are live, with a made-up kind of record, gadgets.

import type { Show } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  countedRecords,
  discardedRecord,
  keptWhenApplied,
  liveFields,
  recordIn,
  recordsAsShown,
  withLiveHeld,
  withPrivateUndone,
} from "./live-records.ts";
import { waiting } from "./test-support.tsx";
import {
  type Gadget,
  gadget,
  gadgetColumns,
  liveGadgets,
} from "./test-gadgets.tsx";

describe("the records as they are live", () => {
  it("leave out those only drafted to be added, and put back each detail and column a draft changes", () => {
    expect(
      liveGadgets([
        gadget("g1"),
        gadget("g2", { draft: { ...waiting, action: "created" } }),
        gadget("g3", { draft: { ...waiting, action: "deleted" } }),
        gadget("g4", {
          name: "Renamed",
          values: { f1: ["c1"], f2: ["c2"] },
          links: { f3: { address: "https://example.test/new", text: "" } },
          draft: {
            ...waiting,
            action: "changed",
            changed: ["name", "f1", "f3"],
            live: {
              name: "Gadget g4",
              values: { f1: [] },
              links: { f3: { address: "https://example.test/old", text: "" } },
            },
          },
        }),
      ]),
    ).toEqual([
      gadget("g1"),
      gadget("g3"),
      gadget("g4", {
        values: { f2: ["c2"] },
        links: { f3: { address: "https://example.test/old", text: "" } },
      }),
    ]);
  });

  it("put back a record's only note, number or ticked box as not there, where a draft gave it", () => {
    expect(
      liveGadgets([
        gadget("g1", {
          notes: { f4: "Fictional note" },
          numbers: { f5: 3 },
          flags: { f6: true },
          draft: {
            ...waiting,
            action: "changed",
            changed: ["f4", "f5", "f6"],
            live: { values: {}, links: {}, notes: {}, numbers: {}, flags: {} },
          },
        }),
      ]),
    ).toEqual([gadget("g1")]);
  });
});

describe("the records as everyone else sees them", () => {
  it("put back a private discard as the published draft it takes back, changing what that draft changes", () => {
    // Given g1 live with c1, its waiting draft giving it c2, and the user's private discard of that draft
    const discarding = gadget("g1", {
      values: { f1: ["c1"] },
      draft: {
        ...waiting,
        action: "changed",
        changed: [],
        live: { values: { f1: ["c1"] }, links: {} },
        unpublished: true,
        takesBack: true,
        shared: {
          action: "changed",
          state: "waiting",
          fields: { values: { f1: ["c2"] }, links: {} },
          changed: ["f1"],
          changedBy: { f1: "Fictional Maker" },
          madeBy: "Fictional Maker",
          editors: ["Fictional Maker"],
        },
      },
    });

    // When it is put back as everyone else sees it
    const [shared] = withPrivateUndone([discarding], liveGadgets);

    // Then it has the draft's value, marked as that draft changes it, not as discarding it
    expect(shared?.values).toEqual({ f1: ["c2"] });
    expect(shared?.draft).toMatchObject({
      changed: ["f1"],
      state: "waiting",
      madeBy: "Fictional Maker",
      editors: ["Fictional Maker"],
    });
    expect(shared?.draft?.takesBack).toBeUndefined();
    expect(shared?.draft?.unpublished).toBeUndefined();
  });
});

describe("a record once its draft is discarded", () => {
  const drafted = gadget("g1", {
    values: { f1: ["c2"], f2: ["c3"] },
    draft: {
      ...waiting,
      action: "changed",
      changed: ["f1"],
      live: { values: { f1: ["c1"] }, links: {} },
      changedBy: { f1: "Fictional Maker" },
    },
  });

  it("is, under a published draft, as it is live, the draft going for everyone at once", () => {
    const live = discardedRecord(drafted, liveGadgets);
    expect(live?.values).toEqual({ f1: ["c1"], f2: ["c3"] });
    expect(live?.draft).toBeUndefined();
  });

  const publishedDraft = {
    action: "changed" as const,
    state: "waiting" as const,
    fields: { values: { f1: ["c2"] }, links: {} },
    changed: ["f1"],
  };
  const privately = (more: object) =>
    gadget("g1", {
      values: { f1: ["c1"] },
      draft: {
        ...waiting,
        action: "changed",
        changed: [],
        live: { values: { f1: ["c1"] }, links: {} },
        unpublished: true,
        shared: publishedDraft,
        ...more,
      },
    });

  it("is, under the user's taking back of a published draft, as that draft makes it", () => {
    const back = discardedRecord(privately({ takesBack: true }), liveGadgets);
    expect(back?.values).toEqual({ f1: ["c2"] });
    expect(back?.draft).toMatchObject({ changed: ["f1"], state: "waiting" });
    expect(back?.draft?.unpublished).toBeUndefined();
  });

  it("is, under a private change over a published draft only others made, as that draft makes it", () => {
    const kept = discardedRecord(
      gadget("g1", {
        values: { f1: ["c3"] },
        draft: {
          ...waiting,
          action: "changed",
          changed: ["f1"],
          live: { values: { f1: ["c1"] }, links: {} },
          unpublished: true,
          shared: { ...publishedDraft, action: "created", othersOnly: true },
        },
      }),
      liveGadgets,
    );
    expect(kept?.values).toEqual({ f1: ["c2"] });
    expect(kept?.draft).toMatchObject({ state: "waiting" });
    expect(kept?.draft?.unpublished).toBeUndefined();
  });

  it("is, under a private change over a published draft, as it is live, that draft going too", () => {
    const live = discardedRecord(
      privately({ changed: ["f1"], values: { f1: ["c3"] } }),
      liveGadgets,
    );
    expect(live?.values).toEqual({ f1: ["c1"] });
    expect(live?.draft).toBeUndefined();
  });

  it("is, under a private change over no published draft, as it is live", () => {
    const record = gadget("g1", {
      values: { f1: ["c3"] },
      draft: {
        ...waiting,
        action: "changed",
        changed: ["f1"],
        live: { values: { f1: ["c1"] }, links: {} },
        unpublished: true,
      },
    });
    const live = discardedRecord(record, liveGadgets);
    expect(live?.values).toEqual({ f1: ["c1"] });
    expect(live?.draft).toBeUndefined();
  });

  it("is as it is with no draft", () => {
    const record = gadget("g1", {});
    expect(discardedRecord(record, liveGadgets)).toEqual(record);
  });

  const adding = (more: object = {}) =>
    gadget("g1", {
      values: { f1: ["c2"] },
      draft: {
        ...waiting,
        action: "created",
        changed: ["name", "f1"],
        live: { values: {}, links: {} },
        ...more,
      },
    });

  it("is none where the draft only adds it privately", () => {
    expect(
      discardedRecord(adding({ unpublished: true }), liveGadgets),
    ).toBeUndefined();
  });

  it("is none under a published draft adding it, which goes for everyone at once", () => {
    expect(discardedRecord(adding(), liveGadgets)).toBeUndefined();
  });

  it("is none under a private change over a published draft adding it", () => {
    const changing = adding({
      unpublished: true,
      changed: ["f1"],
      shared: {
        action: "created",
        state: "waiting",
        fields: { values: { f1: ["c2"] }, links: {} },
        changed: ["f1"],
      },
    });
    expect(discardedRecord(changing, liveGadgets)).toBeUndefined();
  });

  it("is none where the records as they are live leave it out", () => {
    expect(discardedRecord(drafted, () => [])).toBeUndefined();
  });
});

describe("values held apart from a record, as they are live", () => {
  it("put back each changed column's live value in every map, keeping the others", () => {
    expect(
      withLiveHeld(
        {
          links: {},
          values: { c1: ["a"] },
          texts: { t1: "Drafted", t2: "Kept" },
        },
        ["c1", "t1"],
        { links: {}, texts: { t1: "Live" } },
      ),
    ).toEqual({ links: {}, values: {}, texts: { t1: "Live", t2: "Kept" } });
  });

  it("take a value the draft emptied back to none, and add no map held by neither", () => {
    expect(withLiveHeld(undefined, ["t1"], undefined)).toEqual({ links: {} });
    expect(
      withLiveHeld({ links: {}, texts: { t1: "Drafted" } }, ["t1"], undefined),
    ).toEqual({ links: {}, texts: {} });
  });
});

describe("the records the metrics count", () => {
  const gadgets = [
    gadget("g1"),
    gadget("g2", { draft: { ...waiting, action: "created" } }),
    gadget("g3", { draft: { ...waiting, action: "deleted" } }),
  ];
  const [column, other] = gadgetColumns([], [], []);

  // A gadget whose draft changes its first column from nothing to c1.
  const changed = (id: string, draft: object) =>
    gadget(id, {
      values: { f1: ["c1"] },
      draft: {
        ...waiting,
        action: "changed",
        changed: ["f1"],
        live: { values: { f1: [] }, links: {} },
        ...draft,
      },
    });
  const ids = (rows: readonly { id: string }[] | undefined) =>
    rows?.map(({ id }) => id);
  const firstValues = (rows: readonly { values: object }[] | undefined) =>
    rows?.map(({ values }) => values);

  it("are those shown, live alone, with nothing to compare where nothing is drafted", () => {
    expect(
      countedRecords(
        "live",
        gadgets,
        undefined,
        [],
        () => undefined,
        liveGadgets,
      ),
    ).toEqual({ rows: gadgets, besideLive: false });
  });

  it("are, live only, those shown, and as the drafts will make them, with and without the user's own unpublished changes", () => {
    const drafted = [
      ...gadgets,
      gadget("g4", {
        draft: { ...waiting, action: "created", unpublished: true },
      }),
      gadget("g5", {
        draft: { ...waiting, action: "created", state: "rejected" },
      }),
    ];
    const counted = countedRecords(
      "live",
      liveGadgets(drafted),
      drafted,
      [],
      () => undefined,
      liveGadgets,
    );
    expect(ids(counted.rows)).toEqual(["g1", "g3"]);
    expect(ids(counted.toCome?.coming.rows)).toEqual(["g1", "g2", "g4"]);
    expect(ids(counted.toCome?.published.rows)).toEqual(["g1", "g2"]);
    expect(counted.drafted).toBeUndefined();
  });

  it("are, with drafts applied, those shown, and as published and live with those drafted to be removed, but no live figures", () => {
    const [kept, added, removed] = gadgets;
    const counted = countedRecords(
      "drafts",
      [kept, added].flatMap((each) => (each ? [each] : [])),
      removed ? [removed] : [],
      [],
      () => undefined,
      liveGadgets,
    );
    expect(ids(counted.rows)).toEqual(["g1", "g2"]);
    expect(ids(counted.drafted?.published.rows)).toEqual(["g1", "g2"]);
    expect(ids(counted.live?.rows)).toEqual(["g1", "g3"]);
    expect(counted.besideLive).toBe(false);
  });

  it("are, as published, without the user's own unpublished changes", () => {
    const counted = countedRecords(
      "both",
      [
        gadget("g1"),
        gadget("g4", {
          draft: { ...waiting, action: "created", unpublished: true },
        }),
        gadget("g5", {
          draft: { ...waiting, action: "deleted", unpublished: true },
        }),
        changed("g6", { unpublished: true }),
      ],
      [],
      [],
      () => undefined,
      liveGadgets,
    );
    expect(ids(counted.rows)).toEqual(["g1", "g4", "g6"]);
    expect(ids(counted.drafted?.published.rows)).toEqual(["g1", "g5", "g6"]);
    expect(firstValues(counted.drafted?.published.rows)?.at(-1)).toEqual({});
    expect(counted.besideLive).toBe(true);
  });

  it("are, as published, as everyone else sees them where a private change stands over a draft", () => {
    // g7's waiting draft gives it c2, and the user's private change c1; g8's rejected draft gave it c2.
    const over = (id: string, state: "waiting" | "rejected") =>
      changed(id, {
        unpublished: true,
        shared: {
          action: "changed",
          state,
          fields: { values: { f1: ["c2"] }, links: {} },
          changed: ["f1"],
        },
      });
    const counted = countedRecords(
      "both",
      [over("g7", "waiting"), over("g8", "rejected")],
      [],
      [],
      () => undefined,
      liveGadgets,
    );

    expect(firstValues(counted.rows)).toEqual([{ f1: ["c1"] }, { f1: ["c1"] }]);
    expect(firstValues(counted.drafted?.published.rows)).toEqual([
      { f1: ["c2"] },
      { f1: ["c2"] },
    ]);
    expect(firstValues(counted.drafted?.waiting.rows)).toEqual([
      { f1: ["c2"] },
      {},
    ]);
  });

  it("leave out, as waiting, a rejected addition a private change stands over", () => {
    const counted = countedRecords(
      "both",
      [
        changed("g9", {
          action: "created",
          unpublished: true,
          shared: {
            action: "created",
            state: "rejected",
            fields: { values: { f1: ["c2"] }, links: {} },
            changed: ["f1"],
          },
        }),
      ],
      [],
      [],
      () => undefined,
      liveGadgets,
    );

    expect(ids(counted.drafted?.published.rows)).toEqual(["g9"]);
    expect(counted.drafted?.published.rows.at(0)?.draft).toMatchObject({
      action: "created",
      state: "rejected",
    });
    expect(ids(counted.drafted?.waiting.rows)).toEqual([]);
  });

  it("are, as waiting, without rejected drafts either", () => {
    const counted = countedRecords(
      "both",
      [changed("g6", {}), changed("g7", { state: "rejected" })],
      [],
      [],
      () => undefined,
      liveGadgets,
    );
    expect(firstValues(counted.drafted?.published.rows)).toEqual([
      { f1: ["c1"] },
      { f1: ["c1"] },
    ]);
    expect(firstValues(counted.drafted?.waiting.rows)).toEqual([
      { f1: ["c1"] },
      {},
    ]);
  });

  it("are, with drafts beside live, those not drafted to be removed, and as they are live by each column's live copy", () => {
    const counted = countedRecords(
      "both",
      gadgets,
      [],
      [column, other].flatMap((each) => (each ? [each] : [])),
      (each) => (each === column ? each : undefined),
      liveGadgets,
    );
    expect(counted.rows.map(({ id }) => id)).toEqual(["g1", "g2"]);
    expect(counted.live?.rows.map(({ id }) => id)).toEqual(["g1", "g3"]);
    expect(counted.live?.columns).toEqual([column]);
  });
});

describe("the live columns", () => {
  const column = {
    id: "f1",
    keyNumber: 1,
    name: "Grade",
    type: "choice" as const,
    listId: "l1",
    visibility: null,
    multiple: false,
    required: true,
  };
  const draft = {
    state: "waiting" as const,
    madeBy: null,
    madeAt: null,
  };
  it("leave out columns only drafted to be added, and put back each setting a draft changes", () => {
    expect(
      liveFields([
        { ...column, id: "f0" },
        {
          ...column,
          draft: {
            ...draft,
            action: "changed",
            changed: ["name", "required"],
            live: { name: "Level", required: false },
          },
        },
        {
          ...column,
          id: "f2",
          keyNumber: 1,
          draft: { ...draft, action: "created", changed: [], live: {} },
        },
        {
          ...column,
          id: "f4",
          keyNumber: 1,
          listId: "l2",
          draft: {
            ...draft,
            action: "changed",
            changed: ["listId"],
            live: { listId: "l1" },
          },
        },
        {
          ...column,
          id: "f3",
          keyNumber: 1,
          draft: { ...draft, action: "deleted", changed: [], live: {} },
        },
      ]),
    ).toEqual([
      { ...column, id: "f0" },
      { ...column, name: "Level", required: false },
      { ...column, id: "f4" },
      { ...column, id: "f3" },
    ]);
  });
});

describe("the records left once drafts apply", () => {
  it("leave out those a draft removes and a waiting addition the user's private discard takes back", () => {
    const takenBack = gadget("g2", {
      draft: {
        ...waiting,
        action: "changed",
        unpublished: true,
        takesBack: true,
        shared: {
          action: "created",
          state: "waiting",
          fields: {},
          changed: [],
        },
      },
    });
    const removed = gadget("g3", { draft: { ...waiting, action: "deleted" } });

    expect(keptWhenApplied([gadget("g1"), takenBack, removed])).toEqual([
      gadget("g1"),
    ]);
  });
});

describe("a record as a Draft view shows it", () => {
  const renamed = (state: "waiting" | "rejected") =>
    gadget("g1", {
      name: "Gadget Renamed",
      draft: {
        ...waiting,
        state,
        action: "changed",
        changed: ["name"],
        live: { ...waiting.live, name: "Gadget g1" },
      },
    });
  const added = gadget("g2", { draft: { ...waiting, action: "created" } });
  const removal = (state: "waiting" | "rejected") =>
    gadget("g3", { draft: { ...waiting, state, action: "deleted" } });
  const shownIn = (show: Show, records: readonly Gadget[], id: string) =>
    recordIn(records, recordsAsShown(show, records, liveGadgets), id, show);

  it("is as its row shows it, keeping its own draft", () => {
    const record = renamed("waiting");
    expect(shownIn("live", [record], "g1")).toEqual({
      ...record,
      name: "Gadget g1",
    });
    expect(shownIn("both", [record], "g1")).toEqual(record);
    expect(shownIn("drafts", [record], "g1")).toEqual(record);
  });

  it("is as live under Drafts applied where its draft was rejected, still keeping the draft", () => {
    const record = renamed("rejected");
    expect(shownIn("drafts", [record], "g1")).toEqual({
      ...record,
      name: "Gadget g1",
    });
    expect(shownIn("drafts", [removal("rejected")], "g3")).toEqual(
      removal("rejected"),
    );
  });

  it("is as drafted where Drafts applied leaves it out", () => {
    expect(shownIn("drafts", [removal("waiting")], "g3")).toEqual(
      removal("waiting"),
    );
  });

  it("is none under Live only where it is only drafted to be added, or nowhere at all", () => {
    expect(shownIn("live", [added], "g2")).toBeUndefined();
    expect(shownIn("both", [added], "g2")).toEqual(added);
    expect(shownIn("both", [added], "g9")).toBeUndefined();
  });
});
