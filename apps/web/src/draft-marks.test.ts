// SPDX-License-Identifier: Apache-2.0

// Tests of which draft marks a record, its values and its parts, and the words its dot stands for.

import { describe, expect, it } from "vitest";
import {
  askedSubject,
  decidedName,
  changedValue,
  discardWords,
  draftHeading,
  draftTint,
  partsTint,
  draftTip,
  draftWords,
  emptiedWords,
  keptIn,
  liveWaitingWords,
  noneInSentence,
  partsMark,
  recordMark,
  takenBackIn,
  tintsBeside,
  wasWords,
} from "./draft-marks.ts";
import {
  rejectedDraft as rejected,
  waitingDraft as waiting,
} from "./test-support.tsx";

describe("a draft's words", () => {
  it("names what a waiting draft does", () => {
    expect(draftWords(waiting)).toBe("Draft");
    expect(draftWords({ action: "created", state: "waiting" })).toBe(
      "Draft: added",
    );
    expect(draftWords({ action: "deleted", state: "waiting" })).toBe(
      "Draft: removed",
    );
    expect(draftWords({ state: "waiting" })).toBe("Draft: reordered");
    expect(draftWords({ ...waiting, moved: true })).toBe("Draft: moved");
    expect(draftWords({ ...waiting, retiring: true })).toBe("Draft: retired");
    expect(draftWords({ ...waiting, retiring: false })).toBe("Draft: restored");
  });

  it("says a private change taking back the published draft under it discards that draft", () => {
    const takingBack = {
      action: "changed" as const,
      state: "waiting" as const,
      unpublished: true,
      takesBack: true,
    };
    expect(draftTip(takingBack)).toBe("Discards the draft, private");
    expect(draftHeading(takingBack)).toBe("Discards the draft");
    expect(draftTip({ ...takingBack, takesBack: false })).toBe(
      "Draft, private",
    );
  });

  it("says a private change only setting the published draft's values back sets it back", () => {
    const settingBack = {
      action: "changed" as const,
      state: "waiting" as const,
      unpublished: true,
      takesBack: true,
      shared: { action: "changed" },
    };
    expect(draftTip(settingBack)).toBe("Draft: set back, private");
    expect(draftHeading(settingBack)).toBe("Draft: set back");
    expect(draftWords({ ...settingBack, shared: { action: "created" } })).toBe(
      "Discards the draft",
    );
  });

  it("says what a rejected draft did, and why, when it says", () => {
    expect(draftWords({ action: "changed", state: "rejected" })).toBe(
      "Rejected",
    );
    expect(draftWords(rejected)).toBe("Rejected: Fictional reason.");
    expect(
      draftWords({ action: "created", state: "rejected", reason: "Too soon." }),
    ).toBe("Rejected, added: Too soon.");
  });

  it("adds what a value was, when it takes effect and who changed it", () => {
    expect(
      draftTip(
        { ...waiting, unpublished: true },
        { was: "“Level”", from: "Dec 1, 2026", by: "Fictional Person" },
      ),
    ).toBe(
      "Draft: changed from “Level”, private, from Dec 1, 2026, by Fictional Person",
    );
    expect(draftTip({ action: "created", state: "waiting" }, {})).toBe(
      "Draft: added",
    );
  });

  it("says a value a draft empties is emptied, naming what it was", () => {
    expect(draftTip(waiting, { was: "“Mar 3, 2027”", emptied: true })).toBe(
      "Draft, emptied, was “Mar 3, 2027”",
    );
    expect(draftTip(rejected, { was: "“Harbor 2”", emptied: true })).toBe(
      "Rejected, emptied, was “Harbor 2”: Fictional reason.",
    );
  });

  it("says a value that was empty is filled in, rather than changed from none", () => {
    expect(draftTip(waiting, { was: null, by: "Fictional Person" })).toBe(
      "Draft: filled in, by Fictional Person",
    );
    expect(draftTip(rejected, { was: null })).toBe(
      "Rejected, filled in: Fictional reason.",
    );
  });

  it("names the change a draft makes in place of what the value was, where given", () => {
    const named = "End on Mar 1, 2027";
    expect(
      draftTip(waiting, { was: null, named, by: "Fictional Person" }),
    ).toBe("Draft: End on Mar 1, 2027, by Fictional Person");
    expect(draftTip(rejected, { named })).toBe(
      "Rejected, End on Mar 1, 2027: Fictional reason.",
    );
  });

  it("keeps a rejection's reason last, after what the value was", () => {
    expect(draftTip(rejected, { was: "“Harbor 2”" })).toBe(
      "Rejected, changed from “Harbor 2”: Fictional reason.",
    );
  });

  it("says what kind of change waits, where only the live record shows", () => {
    expect(liveWaitingWords(waiting)).toBe(
      "Live. A change is waiting for approval.",
    );
    expect(liveWaitingWords({ action: "deleted", state: "waiting" })).toBe(
      "Live. Its removal is waiting for approval.",
    );
    expect(liveWaitingWords({ ...waiting, moved: true })).toBe(
      "Live. A move is waiting for approval.",
    );
    expect(liveWaitingWords({ state: "waiting" })).toBe(
      "Live. A new order is waiting for approval.",
    );
    expect(liveWaitingWords({ ...waiting, unpublished: true })).toBe(
      "Live. A private change isn't submitted yet.",
    );
  });

  it("quotes what a value was, cut short when long, or none when it was empty", () => {
    expect(wasWords("Level")).toBe("“Level”");
    expect(wasWords("")).toBeNull();
    expect(wasWords("x".repeat(50))).toBe(`“${"x".repeat(39)}…”`);
    expect(noneInSentence("Description")).toBe("no description");
    expect(noneInSentence("Start", "Later")).toBe("later");
    expect(emptiedWords("ID")).toBe("No ID");
    expect(emptiedWords("Start")).toBe("No start");
    expect(emptiedWords("Needed by")).toBe("No needed by");
    expect(emptiedWords("Proposal ID")).toBe("No proposal ID");
    expect(noneInSentence("Fictional Score")).toBe("no Fictional Score");
  });
});

describe("a draft's heading in its record's menu", () => {
  it("says what a private draft does, or that it waits for approval", () => {
    expect(
      draftHeading({ action: "changed", state: "waiting", unpublished: true }),
    ).toBe("Draft: changed");
    expect(
      draftHeading({ action: "created", state: "waiting", unpublished: true }),
    ).toBe("Draft: added");
    expect(draftHeading({ action: "deleted", state: "waiting" })).toBe(
      "Waiting for approval",
    );
  });

  it("names what was rejected, as a rejected draft's words do", () => {
    expect(
      draftHeading({ action: "created", state: "rejected", unpublished: true }),
    ).toBe("Rejected, added");
  });
});

describe("a discard's question", () => {
  it("names what a draft adds without the draft, which its Discard already says", () => {
    expect(askedSubject("Fictional Harbor", true)).toBe(
      "adding Fictional Harbor",
    );
  });

  it("names the draft of a record already there", () => {
    expect(askedSubject("Fictional Harbor", false)).toBe(
      "the draft of Fictional Harbor",
    );
  });
});

describe("a draft named in a question deciding it", () => {
  it("says whether it adds or removes its record, and is the name alone otherwise", () => {
    expect(
      [
        { action: "created" as const },
        { action: "deleted" as const },
        { action: "changed" as const },
        undefined,
      ].map((draft) => decidedName("the list Sites", draft)),
    ).toEqual([
      "adding the list Sites",
      "removing the list Sites",
      "the list Sites",
      "the list Sites",
    ]);
  });
});

describe("a private change", () => {
  it("tints nothing, where a draft waiting or rejected does", () => {
    expect([
      tintsBeside({ ...waiting, unpublished: true }),
      tintsBeside(waiting),
      tintsBeside(rejected),
    ]).toEqual([false, true, true]);
  });

  it("is discarded as a private change, over a submitted draft only others made too, and any other draft as a draft", () => {
    expect([
      discardWords({ ...waiting, unpublished: true }),
      discardWords({
        ...waiting,
        unpublished: true,
        shared: { ...waiting, othersOnly: true },
      }),
      discardWords({ ...waiting, unpublished: true, shared: waiting }),
      discardWords(rejected),
      discardWords(undefined),
    ]).toEqual([
      "Discard private change",
      "Discard private change",
      "Discard draft…",
      "Discard draft…",
      "Discard draft…",
    ]);
  });
});

describe("the drafts a view counts", () => {
  it("takes a rejected draft back under Drafts applied alone", () => {
    expect(
      (["drafts", "both", "live"] as const).map((show) =>
        takenBackIn(rejected, show),
      ),
    ).toEqual([true, false, false]);
    expect(takenBackIn(undefined, "drafts")).toBe(false);
  });

  it("counts each draft there that the view doesn't take back", () => {
    expect([waiting, rejected, undefined].filter(keptIn("drafts"))).toEqual([
      waiting,
    ]);
    expect([waiting, rejected, undefined].filter(keptIn("both"))).toEqual([
      waiting,
      rejected,
    ]);
  });
});

describe("which marks a record and its values get", () => {
  const changedName = {
    action: "changed" as const,
    state: "waiting" as const,
    changed: ["name"],
  };

  it("leaves a record's slot empty when its draft changes only values the row shows", () => {
    expect(recordMark(changedName, new Set(["name"]))).toBeUndefined();
    expect(recordMark(changedName, new Set(["description"]))).toBe(changedName);
    expect(
      recordMark({ ...changedName, action: "created" }, new Set(["name"])),
    ).toBeDefined();
  });

  it("marks a value its record's draft changes, without the record's own kind", () => {
    expect(changedValue(changedName, "name")).toEqual({
      action: "changed",
      state: "waiting",
      reason: undefined,
      unpublished: undefined,
    });
    expect(changedValue(changedName, "description")).toBeUndefined();
    expect(changedValue(undefined, "name")).toBeUndefined();
  });

  it("marks a record's parts as waiting while any waits, and rejected only once all were", () => {
    expect(partsMark([undefined, rejected, waiting])).toEqual({
      action: "changed",
      state: "waiting",
    });
    expect(partsMark([rejected])).toEqual({
      action: "changed",
      state: "rejected",
    });
    expect(draftWords(partsMark([rejected]) ?? waiting)).toBe("Rejected");
    expect(partsMark([rejected], "drafts")).toBeUndefined();
    expect(partsMark([undefined])).toBeUndefined();
  });

  it("marks parts rejected and private once a rejection gave the user any back", () => {
    const given = { ...rejected, unpublished: true };
    expect(partsMark([waiting, given])).toEqual({
      action: "changed",
      state: "rejected",
      unpublished: true,
    });
  });

  it("leaves out a rejection given back with the drafts applied", () => {
    const given = { ...rejected, unpublished: true };
    expect(partsMark([waiting, given], "drafts")).toEqual({
      action: "changed",
      state: "waiting",
    });
  });

  it("marks parts the user's own private changes alone change as private", () => {
    const mine = { ...waiting, unpublished: true };
    expect(partsMark([undefined, mine])).toEqual({
      action: "changed",
      state: "waiting",
      unpublished: true,
    });
    expect(partsMark([mine, waiting])).toEqual({
      action: "changed",
      state: "waiting",
    });
    expect(partsMark([mine, rejected])).toEqual({
      action: "changed",
      state: "waiting",
      unpublished: true,
    });
  });
});

describe("a draft's tint", () => {
  const own = { ...waiting, unpublished: true };
  const givenBack = { ...rejected, unpublished: true };

  it("is yellow while waiting and red once rejected, only beside live", () => {
    expect([
      draftTint(waiting, "both"),
      draftTint(rejected, "both"),
      draftTint(waiting, "drafts"),
      draftTint(rejected, "live"),
      draftTint(undefined, "both"),
    ]).toEqual(["waiting", "rejected", undefined, undefined, undefined]);
  });

  it("is none for a private change, rejected back to its maker or not, or where a rejection gave a part back", () => {
    expect([
      draftTint(own, "both"),
      draftTint(givenBack, "both"),
      draftTint(waiting, "both", [givenBack]),
    ]).toEqual([undefined, undefined, undefined]);
  });

  it("stays yellow while any draft marking the record's parts waits, and is red once every one was rejected", () => {
    expect([
      draftTint(rejected, "both", [waiting]),
      draftTint(waiting, "both", [rejected]),
      draftTint(rejected, "both", [rejected, undefined]),
    ]).toEqual(["waiting", "waiting", "rejected"]);
  });

  it("counts for nothing a private change still waiting on a part, which nobody else sees", () => {
    expect([
      draftTint(rejected, "both", [own]),
      draftTint(waiting, "both", [own]),
      partsTint([own], "both"),
      partsTint([own, rejected], "both"),
    ]).toEqual(["rejected", "waiting", undefined, "rejected"]);
  });
});
