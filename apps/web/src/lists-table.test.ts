// SPDX-License-Identifier: Apache-2.0

// Tests for the Lists page's table: each list's row and its drafts, the table's columns, the
// problems a name typed in a row has, what a list's menu says its choices' drafts change, and
// grouping by kind.

import { type Choice, type List, plainTextNeeded } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  listColumnOrder,
  listColumns,
  type ListRow,
  listRows,
  listTable,
} from "./lists-table.tsx";
import { recordDraft } from "./test-support.tsx";

const made = (madeBy: string, madeAt: string) => ({
  state: "waiting" as const,
  madeBy,
  madeAt,
});

const choice = (id: string, label: string, more: Partial<Choice> = {}) => ({
  id,
  label,
  description: "",
  retired: false,
  ...more,
});

const list = (id: string, more: Partial<List> = {}): List => ({
  id,
  keyNumber: 1,
  name: `List ${id}`,
  description: "",
  visibility: "general",
  retired: false,
  choices: [],
  ...more,
});

const renamed = (state: "waiting" | "rejected" = "waiting") => ({
  ...made("Fictional Editor", "2026-11-01T10:00:00.000Z"),
  state,
  action: "changed" as const,
  changed: ["name"],
  live: { name: "Sites" },
});

const addedChoice = (madeBy: string, madeAt: string, more: object = {}) => ({
  ...made(madeBy, madeAt),
  action: "created" as const,
  changed: ["label"],
  live: {},
  ...more,
});

const rowOf = (one: List, show: "both" | "drafts" = "both") =>
  listRows([one], show)[0] as ListRow;

describe("the rows of lists", () => {
  it("puts the lists Fathom builds in first, keeping the order given within each kind", () => {
    const rows = listRows(
      [list("a"), list("b", { builtIn: "positions" }), list("c")],
      "both",
    );
    expect(rows.map(({ id }) => id)).toEqual(["b", "a", "c"]);
  });

  it("shows a list's offered choices and the columns that use it, with no draft when nothing is drafted", () => {
    const one = list("l1", {
      name: "Locations",
      description: "Offices.",
      visibility: "personal",
      choices: [
        choice("c1", "Kestrel Bay"),
        choice("c2", "Old Mill", { retired: true }),
      ],
      usedBy: [{ page: "People", column: "Office" }],
    });
    expect(rowOf(one)).toEqual({
      id: "l1",
      name: "Locations",
      visibility: "personal",
      description: "Offices.",
      choices: ["Kestrel Bay"],
      usedBy: ["People: Office"],
      draft: undefined,
      list: one,
      original: one,
      live: false,
    });
  });

  it("marks a row with the list's own draft, with its live values beside", () => {
    const row = rowOf(list("l1", { name: "Locations", draft: renamed() }));
    expect([row.name, row.draft?.changed, row.draft?.live.name]).toEqual([
      "Locations",
      ["name"],
      "Sites",
    ]);
  });

  it("adds the choices to what a list's own draft changes when its choices have drafts too", () => {
    const row = rowOf(
      list("l1", {
        draft: renamed(),
        choices: [
          choice("c1", "Northmere", {
            draft: addedChoice("Fictional Editor", "2026-11-01T11:00:00.000Z"),
          }),
        ],
      }),
    );
    expect(row.draft?.changed).toEqual(["name", "choices"]);
  });

  it("marks its choices with their own drafts' state, apart from a list's own rejected draft", () => {
    const row = rowOf(
      list("l1", {
        draft: renamed("rejected"),
        choices: [
          choice("c1", "Northmere", {
            draft: addedChoice("Fictional Editor", "2026-11-01T11:00:00.000Z"),
          }),
        ],
      }),
    );
    expect([row.draft?.state, row.cellDrafts?.get("choices")?.state]).toEqual([
      "rejected",
      "waiting",
    ]);
  });

  it("says when a list's own draft retires it", () => {
    const row = rowOf(
      list("l1", {
        retired: true,
        draft: { ...renamed(), changed: ["retired"], live: { retired: false } },
      }),
    );
    expect(row.draft).toMatchObject({ retiring: true });
  });

  it("stands one draft for its choices' and order's drafts, credited to whoever changed them last", () => {
    const row = rowOf(
      list("l1", {
        choices: [
          choice("c1", "Northmere", {
            draft: addedChoice("Fictional Editor", "2026-11-01T10:00:00.000Z"),
          }),
        ],
        orderDraft: {
          ...made("Fictional Planner", "2026-11-01T11:00:00.000Z"),
          madeAs: "Planner",
          live: [],
        },
      }),
    );
    expect(row.draft).toEqual({
      action: "changed",
      state: "waiting",
      changed: ["choices"],
      madeBy: "Fictional Planner",
      madeAs: "Planner",
      unpublished: false,
      live: {
        name: "List l1",
        visibility: "general",
        description: "",
        choices: [],
        usedBy: [],
      },
    });
  });

  it("counts the draft standing for its choices' drafts unpublished only when every one is", () => {
    const row = rowOf(
      list("l1", {
        choices: [
          choice("c1", "Northmere", {
            draft: addedChoice("Fictional Editor", "2026-11-01T10:00:00.000Z", {
              unpublished: true,
            }),
          }),
        ],
      }),
    );
    expect(row.draft?.unpublished).toBe(true);
  });

  it("stands its choices' draft rejected and private where a rejection gave the user's own back, beside others' waiting", () => {
    const row = rowOf(
      list("l1", {
        choices: [
          choice("c1", "Northmere", {
            draft: addedChoice("Fictional Other", "2026-11-01T10:00:00.000Z"),
          }),
          choice("c2", "Harbourside", {
            draft: addedChoice("Fictional Editor", "2026-11-02T10:00:00.000Z", {
              state: "rejected",
              unpublished: true,
            }),
          }),
        ],
      }),
    );
    expect(row.draft).toMatchObject({ state: "rejected", unpublished: true });
  });

  it("keeps a list only drafted to be added's own values as its live ones", () => {
    const row = rowOf(
      list("l1", {
        name: "Teams",
        draft: {
          ...renamed(),
          action: "created",
          changed: ["name"],
          live: {},
        },
      }),
    );
    expect(row.draft?.live.name).toBe("Teams");
  });

  it("keeps rejected drafts beside live, and leaves them out with the drafts applied", () => {
    const one = list("l1", {
      name: "Locations",
      draft: renamed("rejected"),
      choices: [
        choice("c1", "Northmere", {
          draft: addedChoice("Fictional Editor", "2026-11-01T10:00:00.000Z", {
            state: "rejected",
          }),
        }),
      ],
    });
    expect(rowOf(one).draft?.state).toBe("rejected");
    const applied = rowOf(one, "drafts");
    expect([applied.name, applied.choices, applied.draft]).toEqual([
      "Sites",
      [],
      undefined,
    ]);
  });

  it("marks its choices under Drafts applied by the drafts it shows, leaving out those rejected back to the user", () => {
    const givenBack = {
      state: "rejected" as const,
      reason: "Fictional reason",
      unpublished: true,
    };
    const row = rowOf(
      list("l1", {
        choices: [
          choice("c1", "Harbourside", {
            draft: addedChoice(
              "Fictional Editor",
              "2026-11-01T10:00:00.000Z",
              givenBack,
            ),
          }),
          choice("c2", "Northmere Labs", {
            draft: {
              ...made("Fictional Approver", "2026-11-01T11:00:00.000Z"),
              action: "changed",
              changed: ["label"],
              live: { label: "Northmere" },
            },
          }),
        ],
        orderDraft: {
          ...made("Fictional Editor", "2026-11-01T09:00:00.000Z"),
          ...givenBack,
          live: ["c2", "c1"],
        },
      }),
      "drafts",
    );
    expect(row.choicesMark).toEqual({ action: "changed", state: "waiting" });
  });
});

describe("the table's columns", () => {
  it("are in the table's order", () => {
    expect(listColumns([]).map(({ key }) => key)).toEqual(listColumnOrder);
  });

  it("offer each column that uses a list once to filter by, A to Z", () => {
    const rows = listRows(
      [
        list("l1", { usedBy: [{ page: "People", column: "Office" }] }),
        list("l2", {
          usedBy: [
            { page: "Features", column: "Site" },
            { page: "People", column: "Office" },
          ],
        }),
      ],
      "both",
    );
    const usedBy = listColumns(rows).find(({ key }) => key === "usedBy");
    expect(usedBy?.choices.map(({ label }) => label)).toEqual([
      "Features: Site",
      "People: Office",
    ]);
  });

  it("take a name typed in a row as the list's new name", () => {
    const [name] = listColumns([]);
    expect([name?.change("Sites"), name?.change(null)]).toEqual([
      { name: "Sites" },
      { name: "" },
    ]);
  });
});

describe("the table of lists", () => {
  const hidden = list("l9", { name: "Positions", builtIn: "positions" });
  const table = listTable({
    lists: [hidden],
    shown: [],
    unchangeable: new Map(),
    onOpen: () => undefined,
    menuItems: () => null,
  });

  it("gives no row as everyone else sees it for a row that has none", () => {
    expect(table.sharedRecords?.([rowOf(hidden)])).toEqual([]);
  });

  it.each([
    ["no problem in a name of its own", "Sites", undefined],
    ["a blank name", "  ", { message: "Name needed", column: "name" }],
    [
      "a name that isn't plain text",
      "Sites\u202E",
      { message: plainTextNeeded, column: "name" },
    ],
    [
      "another list's name, in any case and spacing",
      " locations ",
      { message: "Another list has that name.", column: "name" },
    ],
    [
      "the name of a list the table doesn't show",
      "positions",
      { message: "Another list has that name.", column: "name" },
    ],
  ])("finds %s", (_case, name, problem) => {
    expect(
      table.recordProblem({ name }, () => [{ name: "Locations" }]),
    ).toEqual(problem);
  });

  it("names no change to Choices in a list's menu where a choice's draft changes only its description", () => {
    const described = list("l2", {
      name: "Locations",
      choices: [
        choice("c1", "Kestrel Bay", {
          description: "Main office.",
          draft: recordDraft({
            changed: ["description"],
            live: { description: "Head office." },
          }),
        }),
        choice("c2", "Ashgrove"),
      ],
    });
    const row = rowOf(described);
    const draft = row.draft as NonNullable<ListRow["draft"]>;

    expect(draft.changed).toEqual(["choices"]);
    expect(
      listTable({
        lists: [described],
        shown: [described],
        unchangeable: new Map(),
        onOpen: () => undefined,
        menuItems: () => null,
      }).draftFields(row, draft, [], []),
    ).toEqual([]);
  });

  it("groups lists by kind, those built in first", () => {
    const [kind] = table.groupings ?? [];
    const groups = listRows(
      [list("l1"), list("l2", { builtIn: "positions" })],
      "both",
    ).map((row) => kind?.of(row));
    expect(groups).toEqual([
      [{ key: "built-in", label: "Built in", rank: 0 }],
      [{ key: "custom", label: "Custom", rank: 1 }],
    ]);
  });
});

describe("a list's row under the user's private change over a published draft", () => {
  // Levels, with the user's private change to its description over a published draft's, in the
  // state given.
  const levels = (state: "waiting" | "rejected") =>
    list("l1", {
      name: "Levels",
      description: "Engineering levels",
      choices: [choice("c1", "P1")],
      draft: {
        ...made("Fictional User", "2026-11-02T10:00:00.000Z"),
        action: "changed",
        changed: ["description"],
        live: { description: "" },
        unpublished: true,
        shared: {
          action: "changed",
          state,
          fields: { description: "Waiting levels" },
          changed: ["description"],
        },
      },
    });

  it("stands over the published draft, as everyone else sees the list", () => {
    expect(rowOf(levels("waiting")).draft?.shared).toEqual(
      expect.objectContaining({
        state: "waiting",
        fields: expect.objectContaining({
          description: "Waiting levels",
        }) as unknown,
      }),
    );
  });

  it("stands over nothing with drafts applied where a choice's published draft was rejected", () => {
    // Given only P1 changed privately, over a rejected published draft renaming it
    const overChoice = (state: "waiting" | "rejected") =>
      list("l1", {
        name: "Levels",
        choices: [
          choice("c1", "P1 private", {
            draft: {
              ...made("Fictional User", "2026-11-02T10:00:00.000Z"),
              action: "changed",
              changed: ["label"],
              live: { label: "P1" },
              unpublished: true,
              shared: {
                action: "changed",
                state,
                fields: { label: "P1 published" },
                changed: ["label"],
              },
            },
          }),
        ],
      });

    expect([
      rowOf(overChoice("rejected")).draft?.shared?.state,
      rowOf(overChoice("waiting"), "drafts").draft?.shared?.state,
      rowOf(overChoice("rejected"), "drafts").draft?.shared,
    ]).toEqual(["rejected", "waiting", undefined]);
  });
});

describe("a list's row under the user's private reorder or a mixed list", () => {
  it("stands over a published reorder the user's private reorder changes", () => {
    // Given P2 then P1, the user's private reorder over a waiting reorder putting P2 first
    const row = rowOf(
      list("l1", {
        name: "Levels",
        choices: [choice("c1", "P1"), choice("c2", "P2")],
        orderDraft: {
          ...made("Fictional User", "2026-11-02T10:00:00.000Z"),
          unpublished: true,
          live: ["c1", "c2"],
          shared: {
            action: "changed",
            state: "waiting",
            fields: ["c2", "c1"],
            changed: ["order"],
          },
        },
      }),
    );

    // Then the row stands over the list as everyone else sees it, with the waiting order
    expect([row.draft?.shared?.state, row.shared?.choices]).toEqual([
      "waiting",
      ["P2", "P1"],
    ]);
  });

  it("is the user's own where another's waiting draft changes another choice", () => {
    // Given P1 changed privately over a waiting rename, and P2 added by another's waiting draft
    const row = rowOf(
      list("l1", {
        name: "Levels",
        choices: [
          choice("c1", "P1 private", {
            draft: {
              ...made("Fictional User", "2026-11-02T10:00:00.000Z"),
              action: "changed",
              changed: ["label"],
              live: { label: "P1" },
              unpublished: true,
              shared: {
                action: "changed",
                state: "waiting",
                fields: { label: "P1 published" },
                changed: ["label"],
              },
            },
          }),
          choice("c2", "P2", {
            draft: addedChoice("Fictional Editor", "2026-11-01T10:00:00.000Z"),
          }),
        ],
      }),
    );

    // Then its own row is private, beside the list as everyone else sees it
    expect([
      row.draft?.unpublished,
      row.draft?.shared?.state,
      row.shared?.choices,
    ]).toEqual([true, "waiting", ["P1 published", "P2"]]);
  });
});
