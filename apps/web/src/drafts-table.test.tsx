// SPDX-License-Identifier: Apache-2.0

// Tests for the Drafts table's rows and columns, the facts that keep a draft from being decided now,
// the choices and tips columns offer, the page's tabs, and the drafts a set of rows names.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Entry } from "./draft-entry.ts";
import { type DraftLike, draftWords } from "./draft-marks.ts";
import { targetSelection } from "./draft-targets.ts";
import { keyColumn } from "./grid-columns.tsx";
import { emptyView } from "./table-view.ts";
import { applyView } from "./table-rows.ts";
import { testTheme } from "./test-support.tsx";
import { noDrafts } from "./drafts.ts";
import { otherApproverWords, waitingWords } from "./draft-details.tsx";
import {
  areaOf,
  changesRecord,
  draftColumns,
  draftRows,
  draftsTable,
  draftsTabOf,
  viewOnTab,
  isOnTab,
  selectionOf,
  tabsFor,
} from "./drafts-table.tsx";

const entry = (key: string, more: Partial<Entry> = {}): Entry => ({
  key,
  madeAt: "2026-11-01T10:00:00.000Z",
  action: "changed",
  state: "waiting",
  who: "Fictional Editor",
  kind: "person",
  name: `Fictional ${key}`,
  details: [[{ strong: "Start" }, " filled in: ", { value: "Nov 2, 2026" }]],
  reason: undefined,
  unpublished: false,
  needsOtherApprover: false,
  discardable: false,
  target: { kind: "person", id: key },
  selects: targetSelection(more.target ?? { kind: "person", id: key }),
  place: { kind: "person", keyNumber: 1 },
  ...more,
  decided: more.decided ?? { kind: more.kind ?? "person" },
});

const reading = {
  waits: ({ key }: Entry) => key === "waits",
  choosable: ({ key }: Entry) => key !== "not-ours",
  unseen: ({ key }: Entry) =>
    key === "unseen" ? "This role can't see Personal data" : undefined,
  needsOtherApproval: ({ key }: Entry) => key === "takes-along",
};

describe("a draft's row", () => {
  it("names its record, what it does and changes, its type, area, maker and day", () => {
    const [row] = draftRows([entry("p1")], reading);
    expect(row).toMatchObject({
      id: "p1",
      record: "Fictional p1",
      change: "Changed",
      state: "Waiting",
      changes: "Start filled in: Nov 2, 2026",
      type: "Person",
      area: "People",
      madeBy: "Fictional Editor",
      drafted: "2026-11-01",
      reason: "",
      facts: [],
    });
  });

  it("says a new order reorders, a draft not published is Private, and one given back by a rejection is Rejected, with the reason", () => {
    const rows = draftRows(
      [
        entry("o1", { action: undefined, kind: "choice-order" }),
        entry("p2", { action: "created", unpublished: true }),
        entry("p3", { action: "deleted" }),
        entry("p4", {
          unpublished: true,
          state: "rejected",
          reason: "Fictional reason",
        }),
      ],
      reading,
    );
    expect(
      rows.map(({ change, state, reason }) => [change, state, reason]),
    ).toEqual([
      ["Reordered", "Waiting", ""],
      ["Added", "Private", ""],
      ["Removed", "Waiting", ""],
      ["Changed", "Rejected", "Fictional reason"],
    ]);
    // A new order is drawn as a change of its list.
    expect(rows[0]?.draft.action).toBe("changed");
  });

  it("says a private change taking back a published draft discards it", () => {
    const [row] = draftRows(
      [entry("p1", { unpublished: true, takesBack: true })],
      reading,
    );
    expect(row?.change).toBe("Discarded");
    expect(row?.draft.takesBack).toBe(true);
  });

  it("counts as changing its record only for a plain change, never a discard, set-back, reorder or addition", () => {
    const rows = draftRows(
      [
        entry("changed"),
        entry("discards", { unpublished: true, takesBack: true }),
        entry("sets-back", {
          unpublished: true,
          takesBack: true,
          setsBack: true,
        }),
        entry("reorders", { action: undefined }),
        entry("adds", { action: "created" }),
      ],
      reading,
    );
    expect(rows.map(changesRecord)).toEqual([true, false, false, false, false]);
  });

  it("says a private change setting a published draft's values back sets it back, with who it waits for", () => {
    const [row] = draftRows(
      [entry("p1", { unpublished: true, takesBack: true, setsBack: true })],
      {
        ...reading,
        held: new Map([
          [
            "p1",
            {
              reason: "Ana Brandt's draft is waiting.",
              submittedAt: "2026-12-01",
            },
          ],
        ]),
      },
    );
    expect(row?.change).toBe("Set back");
    expect(row?.reason).toBe("Ana Brandt's draft is waiting.");
    expect(draftWords(row?.draft as DraftLike)).toBe("Draft: set back");
  });

  it("gives a rejected draft its reason, and one with no time recorded no day", () => {
    const [row] = draftRows(
      [
        entry("p4", {
          state: "rejected",
          reason: "Fictional reason",
          madeAt: null,
        }),
      ],
      reading,
    );
    expect(row).toMatchObject({
      state: "Rejected",
      reason: "Fictional reason",
      drafted: "",
    });
  });

  it("says another's waiting draft holds a private change, before its rejection's reason", () => {
    const submittedAt = "2026-12-11T10:00:00Z";
    const [row] = draftRows(
      [
        entry("p5", {
          state: "rejected",
          unpublished: true,
          reason: "Fictional reason",
        }),
      ],
      {
        ...reading,
        held: new Map([
          ["p5", { reason: "Ana Brandt's draft is waiting.", submittedAt }],
        ]),
      },
    );
    expect(row).toMatchObject({
      reason: "Ana Brandt's draft is waiting. Fictional reason",
      heldAt: submittedAt,
    });
  });

  it("says why a draft the role decides can't be decided yet", () => {
    const rows = draftRows(
      [
        entry("waits"),
        entry("p5", { needsOtherApprover: true }),
        entry("unseen"),
        entry("takes-along"),
      ],
      reading,
    );
    expect(rows.map(({ facts }) => facts)).toEqual([
      [waitingWords],
      [otherApproverWords],
      [otherApproverWords],
      [otherApproverWords],
    ]);
  });

  it.each([
    ["of a kind the role doesn't decide", entry("not-ours")],
    ["rejected", entry("waits", { state: "rejected" })],
    ["not published", entry("waits", { unpublished: true })],
  ])("names no facts for a draft %s", (_case, one) => {
    expect(draftRows([one], reading)[0]?.facts).toEqual([]);
  });
});

describe("each draft's area", () => {
  it("is the area whose Approvers decide it, as a heading names it", () => {
    expect(
      (
        [
          { kind: "person" },
          { kind: "field", table: "features" },
          { kind: "list" },
          { kind: "list", table: "features" },
          { kind: "milestone" },
        ] as const
      ).map(areaOf),
    ).toEqual([
      "People",
      "Features and releases",
      "Configuration",
      "Features and releases",
      "The plan",
    ]);
  });
});

describe("the Drafts table's columns", () => {
  const rows = draftRows(
    [
      entry("p1", { who: "Zed Fictional" }),
      entry("l1", { kind: "list", who: "Ann Fictional" }),
      entry("p2", { who: "Zed Fictional" }),
    ],
    reading,
  );
  const columns = draftColumns(rows);
  const choicesOf = (key: string) =>
    columns
      .find((column) => column.key === key)
      ?.choices.map(({ label }) => label);

  it("are in the table's order, with State beside Change", () => {
    expect(columns.map(({ label }) => label)).toEqual([
      "Record",
      "Change",
      "State",
      "What changes",
      "Type",
      "Area",
      "Made by",
      "Drafted",
      "Reason",
    ]);
  });

  it("offer the types and areas the rows hold, in their order, and the makers by name", () => {
    expect(choicesOf("type")).toEqual(["Person", "List"]);
    expect(choicesOf("area")).toEqual(["People", "Configuration"]);
    expect(choicesOf("madeBy")).toEqual(["Ann Fictional", "Zed Fictional"]);
  });

  it("count each value's ground in What changes' width, since a change is drawn wider than its words", () => {
    const [moved] = draftRows(
      [
        entry("moved", {
          details: [
            [
              { strong: "Site" },
              " from ",
              { value: "Corran Quay" },
              " to ",
              { value: "Kestrel Bay" },
            ],
            [{ strong: "Start" }, " filled in: ", { value: "Nov 2, 2026" }],
          ],
        }),
      ],
      reading,
    );
    const changes = columns.find(({ key }) => key === "changes");

    expect(moved && changes?.trailingChars?.(moved)).toBe(1.5);
  });

  it("give the whole change in What changes' tip, a phrase to a line, and no tip for none", () => {
    const [moved, bare] = draftRows(
      [
        entry("moved", {
          details: [
            [{ strong: "Site" }, " from ", { value: "Corran Quay" }],
            [{ strong: "Start" }, " filled in: ", { value: "Nov 2, 2026" }],
          ],
        }),
        entry("bare", { details: [] }),
      ],
      reading,
    );
    const changes = columns.find(({ key }) => key === "changes");

    expect(moved && changes?.tip?.(moved)).toBe(
      "Site from Corran Quay\nStart filled in: Nov 2, 2026",
    );
    expect(bare && changes?.tip?.(bare)).toBeUndefined();
  });

  it("put a record's facts after it", () => {
    const [waits] = draftRows([entry("waits")], reading);
    const record = draftColumns([]).find(({ key }) => key === "record");
    render(
      <MantineProvider theme={testTheme}>
        {waits && record?.mark?.(waits)}
      </MantineProvider>,
    );
    expect(screen.getByText(waitingWords)).toBeDefined();
    expect(rows[0] && record?.mark?.(rows[0])).toBe(false);
  });
});

describe("the page's tabs", () => {
  const approverTabs = tabsFor(["person"], true);

  it("offer To decide only to a role that approves drafts, first, and Private only to one that makes them", () => {
    expect(approverTabs).toEqual(["decide", "unpublished", "all"]);
    expect(tabsFor([], true)).toEqual(["unpublished", "all"]);
    expect(tabsFor(["person"], false)).toEqual(["decide", "all"]);
    expect(tabsFor([], false)).toEqual(["all"]);
  });

  it("are kept in the view beside the rest of it, the first tab named by none", () => {
    // Given a view with a search and another choice of the page's
    const view = {
      ...emptyView,
      search: "fictional",
      choices: { other: "kept" },
    };

    // When it moves to All drafts, then back to the first tab
    const all = viewOnTab(view, "all", approverTabs);
    const back = viewOnTab(all, "decide", approverTabs);

    // Then the tab is named only while it isn't the first, and the rest is kept
    expect(all).toMatchObject({
      search: "fictional",
      choices: { other: "kept", tab: "all" },
    });
    expect(draftsTabOf(all, approverTabs)).toBe("all");
    expect(back.choices).toEqual({ other: "kept" });
    expect(draftsTabOf(back, approverTabs)).toBe("decide");
    expect(
      viewOnTab(emptyView, "decide", approverTabs).choices,
    ).toBeUndefined();
  });

  it("open on the first tab the role sees, whatever tab the view names that it doesn't", () => {
    const named = (tab: string) => ({ ...emptyView, choices: { tab } });
    expect(draftsTabOf(emptyView, ["unpublished", "all"])).toBe("unpublished");
    expect(draftsTabOf(named("decide"), ["unpublished", "all"])).toBe(
      "unpublished",
    );
    expect(draftsTabOf(named("mine"), approverTabs)).toBe("decide");
    expect(draftsTabOf(emptyView, [])).toBe("all");
  });

  it("put drafts to decide now on To decide, one's own changes on Private, and every published draft on All drafts", () => {
    const [own, decided, other] = draftRows(
      [
        entry("p1", { unpublished: true }),
        entry("p2"),
        entry("p3", { state: "rejected" }),
      ],
      reading,
    );
    const decidesNow = (row: { id: string }) => row.id === "p2";
    const tabsOf = (row: typeof own) =>
      row === undefined
        ? []
        : approverTabs.filter((tab) => isOnTab(tab, row, decidesNow));
    expect(tabsOf(own)).toEqual(["unpublished"]);
    expect(tabsOf(decided)).toEqual(["decide", "all"]);
    expect(tabsOf(other)).toEqual(["all"]);
  });

  it("leave Made by out of Private", () => {
    const keys = (tab: "unpublished" | "all") =>
      draftColumns([], tab).map(({ key }) => key);
    expect(keys("unpublished")).not.toContain("madeBy");
    expect(keys("all")).toContain("madeBy");
  });
});

describe("the drafts rows name", () => {
  it("are all of theirs together, which deciding a row asks for", () => {
    const rows = draftRows(
      [entry("p1"), entry("l1", { target: { kind: "list", listId: "l1" } })],
      reading,
    );
    expect(selectionOf(rows)).toEqual({
      ...noDrafts(),
      people: ["p1"],
      lists: ["l1"],
    });
    const table = draftsTable({ rows, decidable: () => true, permissions: [] });
    expect(table.drafts(["l1", "gone"])).toEqual({
      ...noDrafts(),
      lists: ["l1"],
    });
    expect(table.groupings?.map(({ key }) => key)).toEqual([
      "change",
      "state",
      "type",
      "area",
      "madeBy",
    ]);
  });
});

describe("the keys of the drafts' records", () => {
  const person = entry("p1", { place: { kind: "person", keyNumber: 12 } });
  const settings = entry("s1", { place: "planning-settings" });
  const rows = draftRows([person, settings], reading);
  const { keyOf } = draftsTable({
    rows,
    decidable: () => true,
    permissions: [],
  });

  it("give each row its record's key, and none to the planning settings", () => {
    expect(rows.map((row) => keyOf?.(row))).toEqual([
      { kind: "person", keyNumber: 12 },
      undefined,
    ]);
  });

  it("fill the Key column, hidden at first, empty for the planning settings", () => {
    const column = keyOf && keyColumn(keyOf, rows);
    expect(column?.hiddenAtFirst).toBe(true);
    expect(rows.map((row) => column?.value(row))).toEqual(["12", ""]);
  });

  it("find a record's drafts by its key", () => {
    expect(
      applyView(
        rows,
        draftColumns(rows),
        { ...emptyView, search: "#PERSON-12" },
        [],
        keyOf,
      ).map(({ entry: { key } }) => key),
    ).toEqual(["p1"]);
  });
});
