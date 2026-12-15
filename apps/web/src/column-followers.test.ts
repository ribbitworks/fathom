// SPDX-License-Identifier: Apache-2.0

// Tests for why a column can't be removed: the left-most calculated column or lookup following it,
// live or as its draft makes it, named as the server's refusal names it.

import { type Field, named } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { removalBlockedBy } from "./column-followers.ts";

const field = (id: string, name: string, more: Partial<Field> = {}) =>
  ({
    id,
    name,
    type: "date",
    calculation: null,
    lookupVia: null,
    lookupShows: null,
    ...more,
  }) as Field;
const raised = field("f1", "Raised");
const chaseBy = field("f2", "Chase by", {
  type: "calculated_date",
  calculation: {
    start: { column: raised.id },
    add: { length: { amount: 10, unit: "wd" } },
  },
});

describe("why a column can't be removed", () => {
  it("is none while nothing follows it", () => {
    expect(removalBlockedBy([raised, field("f3", "Due")], raised, [])).toBe(
      undefined,
    );
  });

  it("names a calculated column working out from it", () => {
    expect(removalBlockedBy([raised, chaseBy], raised, [])).toBe(
      `${named("Chase by")} uses ${named("Raised")}.`,
    );
  });

  describe("a lookup", () => {
    // Given Desk showing a Site's Room, through the Site column
    const site = field("f4", "Site", { type: "record" });
    const room = field("f7", "Room", { type: "text" });
    const desk = field("f5", "Desk", {
      type: "lookup",
      lookupVia: site.id,
      lookupShows: room.id,
    });

    it("is named for the Record column it follows", () => {
      expect(removalBlockedBy([site, room, desk], site, [])).toBe(
        `${named("Desk")} uses ${named("Site")}.`,
      );
    });

    it("is named for the column it shows", () => {
      expect(removalBlockedBy([site, room, desk], room, [])).toBe(
        `${named("Desk")} uses ${named("Room")}.`,
      );
    });

    it("isn't named until it shows a column, as the server doesn't count it", () => {
      // Given a lookup with no column to show chosen
      const unfinished = { ...desk, lookupShows: null };

      // When removing its Record column is asked about, then nothing keeps it
      expect(removalBlockedBy([site, unfinished], site, [])).toBe(undefined);
    });
  });

  it("names a column following it live, though its draft no longer does", () => {
    // Given Chase by drafted to start from Today instead
    const drafted = {
      ...chaseBy,
      calculation: {
        start: { today: true },
        add: { length: { amount: 10, unit: "wd" } },
      },
      draft: { live: { calculation: chaseBy.calculation } },
    } as Field;

    // When removing Raised is asked about, then Chase by is still named
    expect(removalBlockedBy([raised, drafted], raised, [])).toBe(
      `${named("Chase by")} uses ${named("Raised")}.`,
    );
  });

  it("names a column following it only as its draft makes it", () => {
    // Given Chase by, which starts from Today live, drafted to start from Raised
    const drafted = {
      ...chaseBy,
      draft: {
        live: {
          calculation: {
            start: { today: true },
            add: { length: { amount: 10, unit: "wd" } },
          },
        },
      },
    } as Field;

    // When removing Raised is asked about, then Chase by is named
    expect(removalBlockedBy([raised, drafted], raised, [])).toBe(
      `${named("Chase by")} uses ${named("Raised")}.`,
    );
  });

  it("names the left-most of several by the table's order", () => {
    // Given two columns working out from Raised: Chase by, added since, so not yet in the table's
    // order, which puts it last, and Remind on, in the order
    const remindOn = { ...chaseBy, id: "f6", name: "Remind on" };

    // When removing Raised is asked about, then the left-most is named
    expect(
      removalBlockedBy([raised, chaseBy, remindOn], raised, [
        raised.id,
        remindOn.id,
      ]),
    ).toBe(`${named("Remind on")} uses ${named("Raised")}.`);
  });
});
