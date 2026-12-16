// SPDX-License-Identifier: Apache-2.0

// Unit tests for what a change does, what publishing did, and why a change waits, in words.

import { describe, expect, it } from "vitest";
import {
  changeWords,
  heldReason,
  heldReasons,
  heldSubmit,
  publishedWords,
  waitsLine,
} from "./unpublished-words.ts";

describe("what a change does", () => {
  const change = (fields: object) => ({
    key: "person p1",
    linked: [],
    subject: "Fictional Person",
    ...fields,
  });

  it.each([
    ["created", "Added"],
    ["changed", "Changed"],
    ["deleted", "Removed"],
  ])("says a change %s as %s", (action, verb) => {
    expect(changeWords(change({ action }))).toEqual([
      { strong: verb },
      " Fictional Person",
    ]);
  });

  it("says a new order without an action is reordered", () => {
    expect(changeWords(change({ subject: "the new order for Sites" }))).toEqual(
      [{ strong: "Reordered" }, " Sites"],
    );
  });

  it("says a change that sets a draft's values back to live is set back", () => {
    expect(changeWords(change({ discarded: true, setBack: true }))).toEqual([
      { strong: "Set back" },
      " Fictional Person",
    ]);
  });

  it("says a discard of a draft or of a new order is discarded", () => {
    expect(changeWords(change({ discarded: true }))).toEqual([
      { strong: "Discarded" },
      " the draft of Fictional Person",
    ]);
    expect(
      changeWords(
        change({ subject: "the new order for Levels", discarded: true }),
      ),
    ).toEqual([{ strong: "Discarded" }, " the new order for Levels"]);
  });
});

describe("what publishing did", () => {
  it("says nothing was published where all of it was given up", () => {
    expect(
      publishedWords({
        total: 0,
        left: 0,
        givenUp: [
          {
            recordType: "person",
            recordId: "kai",
            subject: "Kai Lindqvist",
            field: "value:band",
            columnRemoved: true,
          },
        ],
      }),
    ).toBe(
      "Nothing was submitted. 1 value was given up, since its column was removed.",
    );
  });

  it.each([
    [0, 0, 1, "Nothing was submitted. 1 change waits for another draft."],
    [0, 0, 2, "Nothing was submitted. 2 changes wait for another draft."],
    [2, 0, 1, "Submitted 2 changes. 1 waits for another draft."],
    [
      1,
      1,
      2,
      "Submitted 1 change. 1 needs another role. 2 wait for another draft.",
    ],
    [2, 1, 0, "Submitted 2 changes. 1 needs another role."],
    [1, 2, 0, "Submitted 1 change. 2 need another role."],
    [0, 1, 0, "Nothing was submitted. 1 change needs another role."],
    [0, 2, 0, "Nothing was submitted. 2 changes need another role."],
  ])(
    "says it submitted %i, left %i for another role and %i for another draft",
    (total, left, waiting, words) => {
      expect(publishedWords({ total, left, waiting })).toBe(words);
    },
  );

  it.each([
    [
      ["Ana Brandt"],
      0,
      1,
      "Submitted 2 changes. 1 waits for Ana Brandt's draft.",
    ],
    [
      ["Ana Brandt", "Kai Lindqvist"],
      0,
      2,
      "Submitted 2 changes. 2 wait for drafts by Ana Brandt and Kai Lindqvist.",
    ],
    [[], 2, 2, "Submitted 2 changes. 2 wait for other drafts."],
  ])(
    "names the drafts by %j and %i others that changes wait for",
    (names, unnamed, waiting, words) => {
      expect(
        publishedWords({ total: 2, left: 0, waiting }, { names, unnamed }),
      ).toBe(words);
    },
  );
});

describe("why a change waits", () => {
  it.each([
    [["Ana Brandt"], 0, "Ana Brandt's draft is waiting."],
    [
      ["Ana Brandt", "Kai Lindqvist"],
      0,
      "Drafts by Ana Brandt and Kai Lindqvist are waiting.",
    ],
    [[], 1, "Another draft is waiting."],
    [[], 2, "Other drafts are waiting."],
    [["Ana Brandt"], 1, "Drafts by Ana Brandt and someone else are waiting."],
  ])("names the holders %j, with %i unnamed,", (names, unnamed, words) => {
    expect(heldReason({ names, unnamed })).toBe(words);
  });

  it.each([
    [1, ["Ana Brandt"], 0, "1 waits for Ana Brandt's draft."],
    [
      2,
      ["Ana Brandt", "Kai Lindqvist"],
      0,
      "2 wait for drafts by Ana Brandt and Kai Lindqvist.",
    ],
    [1, [], 1, "1 waits for another draft."],
    [2, [], 2, "2 wait for other drafts."],
  ])(
    "counts %i waiting for %j, with %i unnamed,",
    (total, names, unnamed, words) => {
      expect(waitsLine(total, { names, unnamed })).toBe(words);
    },
  );
});

describe("what a Submit control says of held changes", () => {
  const change = (key: string, names?: string[]) => ({
    subject: key,
    action: "changed" as const,
    key,
    linked: [],
    ...(names === undefined
      ? {}
      : { heldBy: { names, submittedAt: "2026-12-11T10:00:00Z" } }),
  });
  const changes = [
    change("person p1", ["Ana Brandt"]),
    change("person p2"),
    change("person p3"),
  ];
  const keys = changes.map(({ key }) => key);

  it("counts all where none is held", () => {
    expect(heldSubmit(changes.slice(1), keys.slice(1))).toEqual({ goes: 2 });
  });

  it("counts those that go, with a note for those that wait", () => {
    expect(heldSubmit(changes, keys)).toEqual({
      goes: 2,
      note: "1 waits for Ana Brandt's draft.",
    });
  });

  it("turns it off, saying why, where every change counted waits", () => {
    expect(heldSubmit(changes, keys, ["person p1"])).toEqual({
      goes: 0,
      reason: "Ana Brandt's draft is waiting.",
    });
  });
});

describe("why each change waits", () => {
  it("names the holder of a held change, and of one a change uses", () => {
    const at = "2026-12-11T10:00:00Z";
    const changes = [
      {
        subject: "the person Avery Fictional",
        action: "changed" as const,
        key: "person p1",
        linked: ["list-item c1"],
      },
      {
        subject: "the choice North in Sites",
        action: "created" as const,
        key: "list-item c1",
        linked: [],
        heldBy: { names: ["Ana Brandt"], submittedAt: at },
      },
      {
        subject: "the feature Offline Sync",
        action: "changed" as const,
        key: "feature f1",
        linked: [],
      },
    ];

    expect(heldReasons(changes)).toEqual(
      new Map([
        [
          "person p1",
          { reason: "Ana Brandt's draft is waiting.", submittedAt: at },
        ],
        [
          "list-item c1",
          { reason: "Ana Brandt's draft is waiting.", submittedAt: at },
        ],
      ]),
    );
  });
});
