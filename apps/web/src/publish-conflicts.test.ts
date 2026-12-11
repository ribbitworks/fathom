// SPDX-License-Identifier: Apache-2.0

// Unit tests for the question publishing asks about values someone else changed since: what each
// side is called, who changed them, which sides are sent and kept, and why Publish waits.

import { type PrivateConflict, resolutionKey } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  alsoPublished,
  clashLine,
  clashName,
  clashWas,
  givenUpLines,
  givenUpSentence,
  keptAgain,
  resolutionsOf,
  sideAction,
  sideValue,
  sideWhose,
  stillToChoose,
} from "./publish-conflicts.ts";

const site = (overrides: Partial<PrivateConflict> = {}): PrivateConflict => ({
  recordType: "person",
  recordId: "kai",
  subject: "Kai Lindqvist",
  field: "value:site",
  mine: {
    field: "value",
    column: "Site",
    oldValue: "Leeds",
    newValue: "Lisbon",
  },
  theirs: {
    field: "value",
    column: "Site",
    oldValue: "Leeds",
    newValue: "Porto",
  },
  state: "waiting",
  by: "Ana Brandt",
  token: "t1",
  ...overrides,
});

const removal = (
  removedBy: "mine" | "theirs",
  overrides: Partial<PrivateConflict> = {},
): PrivateConflict => ({
  recordType: "person",
  recordId: "mo",
  subject: "Mo Ellis",
  removedBy,
  state: "waiting",
  by: "Ana Brandt",
  token: "t2",
  ...overrides,
});

describe("a clash's words", () => {
  it("names the value by its column, with what it was and each side's value", () => {
    const clash = site();
    expect(clashName(clash)).toBe("Site");
    expect(clashWas(clash)).toBe("Leeds");
    expect(sideValue(clash, "mine")).toBe("Lisbon");
    expect(sideValue(clash, "theirs")).toBe("Porto");
  });

  it("says None for a side that empties the value, and nothing it was for an empty one", () => {
    const clash = site({
      mine: { field: "value", column: "Site", oldValue: null, newValue: null },
    });
    expect(sideValue(clash, "mine")).toBe("None");
    expect(clashWas(clash)).toBeUndefined();
  });

  it("says Changed for a value the history doesn't show", () => {
    const clash = site({ mine: undefined, theirs: undefined });
    expect(clashName(clash)).toBeUndefined();
    expect(clashWas(clash)).toBeUndefined();
    expect(sideValue(clash, "theirs")).toBe("Changed");
  });

  it("marks a side removing a record as a removal, and any other as a change", () => {
    expect(sideAction(removal("theirs"), "theirs")).toBe("deleted");
    expect(sideAction(removal("theirs"), "mine")).toBe("changed");
    expect(sideAction(site({ removedBy: "theirs" }), "theirs")).toBe("changed");
  });

  it("calls the sides of a whole record Removed and Changed", () => {
    expect(clashName(removal("theirs"))).toBeUndefined();
    expect(sideValue(removal("theirs"), "theirs")).toBe("Removed");
    expect(sideValue(removal("theirs"), "mine")).toBe("Changed");
    expect(sideValue(removal("mine"), "mine")).toBe("Removed");
  });

  it.each([
    ["waiting", "Ana Brandt", "Ana Brandt, waiting"],
    ["rejected", "Ana Brandt", "Ana Brandt, rejected"],
    ["live", "Ana Brandt", "Ana Brandt, live"],
    ["live", null, "Live"],
  ] as const)("says whose the other side is, %s by %s", (state, by, words) => {
    expect(sideWhose(site({ state, by }), "theirs")).toBe(words);
    expect(sideWhose(site({ state, by }), "mine")).toBe("Private");
  });
});

describe("a clash's line", () => {
  it("names who also changed the record's value", () => {
    expect(clashLine(site())).toBe(
      "Ana Brandt also changed Kai Lindqvist's Site.",
    );
  });

  it("names the record alone for a value the history doesn't show", () => {
    expect(clashLine(site({ mine: undefined, theirs: undefined }))).toBe(
      "Ana Brandt also changed Kai Lindqvist.",
    );
  });

  it("says who removed the record, or changed the one removed privately", () => {
    expect(clashLine(removal("theirs"))).toBe("Ana Brandt removed Mo Ellis.");
    expect(clashLine(removal("mine"))).toBe("Ana Brandt changed Mo Ellis.");
  });

  it("says someone else for a maker not known", () => {
    expect(clashLine(site({ by: null }))).toBe(
      "Someone else also changed Kai Lindqvist's Site.",
    );
  });
});

describe("the sides kept", () => {
  it("sends a resolution for each clash chosen, with the token shown", () => {
    const clashes = [site(), removal("theirs")];
    const kept = new Map([[resolutionKey(site()), "theirs" as const]]);
    expect(resolutionsOf(clashes, kept)).toEqual([
      {
        recordType: "person",
        recordId: "kai",
        field: "value:site",
        keep: "theirs",
        token: "t1",
      },
    ]);
    expect(
      resolutionsOf(
        clashes,
        new Map([[resolutionKey(removal("theirs")), "mine"]]),
      ),
    ).toEqual([
      { recordType: "person", recordId: "mo", keep: "mine", token: "t2" },
    ]);
  });

  it("keeps a side when asked again only while the other side is as it was shown", () => {
    const shown = [site(), removal("theirs")];
    const kept = new Map([
      [resolutionKey(site()), "mine" as const],
      [resolutionKey(removal("theirs")), "theirs" as const],
    ]);
    const again = keptAgain(kept, shown, [
      site(),
      removal("theirs", { token: "changed again" }),
    ]);
    expect([...again]).toEqual([[resolutionKey(site()), "mine"]]);
  });
});

describe("why Publish waits", () => {
  it("names the one value left", () => {
    expect(stillToChoose([site()], new Map())).toBe(
      "Choose which Site to keep first",
    );
    const office = site({
      mine: { field: "value", column: "Office", oldValue: null, newValue: "A" },
    });
    expect(stillToChoose([office], new Map())).toBe(
      "Choose which Office to keep first",
    );
  });

  it("asks for every choice where more are left, or a whole record or a value not shown", () => {
    expect(stillToChoose([site(), site({ recordId: "lee" })], new Map())).toBe(
      "Choose which to keep first",
    );
    expect(stillToChoose([removal("theirs")], new Map())).toBe(
      "Choose which to keep first",
    );
    expect(
      stillToChoose([site({ mine: undefined, theirs: undefined })], new Map()),
    ).toBe("Choose which to keep first");
  });

  it("waits for nothing once every clash has a side kept", () => {
    expect(
      stillToChoose([site()], new Map([[resolutionKey(site()), "theirs"]])),
    ).toBeUndefined();
  });
});

describe("what else is published", () => {
  it("leaves out the records with a clash", () => {
    const change = (key: string) => ({
      subject: key,
      action: "changed" as const,
      key,
      linked: [],
    });
    expect(
      alsoPublished(
        [change("person kai"), change("person noor")],
        [site()],
      ).map(({ key }) => key),
    ).toEqual(["person noor"]);
  });
});

describe("changes given up", () => {
  const blind = (recordId: string, field?: string) => ({
    recordType: "person" as const,
    recordId,
    subject: `Fictional ${recordId}`,
    ...(field === undefined ? {} : { field }),
  });

  it("names each value once, and a whole record's change", () => {
    expect(
      givenUpLines([blind("kai", "a"), blind("kai", "a"), blind("mo")]),
    ).toEqual([
      "Fictional kai: a value was given up, since someone else changed it and this role can't see it.",
      "Fictional mo: the change was given up, since someone else changed it and this role can't see it.",
    ]);
  });

  it("says so where the column was removed, beside those the role can't see", () => {
    const gone = (recordId: string) => ({
      ...blind(recordId, "value:band"),
      columnRemoved: true as const,
    });
    expect(givenUpLines([gone("kai")])).toEqual([
      "Fictional kai: a value was given up, since its column was removed.",
    ]);
    expect(givenUpSentence([gone("kai")])).toBe(
      " 1 value was given up, since its column was removed.",
    );
    expect(
      givenUpSentence([blind("kai", "a"), gone("kai"), gone("noor")]),
    ).toBe(
      " 1 value was given up, since someone else changed it and this role can't see it. 2 values were given up, since their columns were removed.",
    );
  });

  it("counts values in the notification, and says nothing for none", () => {
    expect(givenUpSentence([])).toBe("");
    expect(givenUpSentence([blind("kai", "a")])).toBe(
      " 1 value was given up, since someone else changed it and this role can't see it.",
    );
    expect(givenUpSentence([blind("kai", "a"), blind("kai", "b")])).toBe(
      " 2 values were given up, since someone else changed them and this role can't see them.",
    );
  });
});
