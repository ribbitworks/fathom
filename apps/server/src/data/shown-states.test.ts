// SPDX-License-Identifier: Apache-2.0

// Unit tests for the hiring state a reader is shown, and when a draft changes it.

import { leftBy } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { shownStateOf, withStateMoved } from "./shown-states.ts";

const day = "2026-06-15";
const stateOf = (person: { endDate?: unknown }, on: string) =>
  leftBy(
    { endDate: typeof person.endDate === "string" ? person.endDate : null },
    on,
  )
    ? "left"
    : "hired";
const datesSeen = { stateOf, seesDates: true, day };
const datesUnseen = { stateOf, seesDates: false, day };

const employed = { endDate: null };
const leftYesterday = { endDate: "2026-06-14" };
const leavingLater = { endDate: "2026-09-30" };

describe("the state a reader is shown", () => {
  it("follows a drafted end date for a reader who sees dates", () => {
    expect(shownStateOf(leftYesterday, employed, datesSeen)).toBe("left");
  });

  it("follows the live end date for a reader who doesn't see dates", () => {
    expect(shownStateOf(leftYesterday, employed, datesUnseen)).toBe("hired");
  });
});

describe("a draft's fields with State", () => {
  it("adds State when a drafted end date changes the state the reader sees", () => {
    expect(
      withStateMoved(["endDate"], employed, leftYesterday, datesSeen),
    ).toEqual(["endDate", "stateId"]);
  });

  it.each([
    [
      "for a reader who doesn't see dates",
      employed,
      leftYesterday,
      datesUnseen,
    ],
    [
      "for an end date that leaves the state as it is",
      employed,
      leavingLater,
      datesSeen,
    ],
    ["for someone only drafted to be added", undefined, employed, datesSeen],
    ["for someone drafted to be removed", employed, undefined, datesSeen],
  ])("leaves the fields as they are %s", (_, before, after, reading) => {
    expect(withStateMoved(["endDate"], before, after, reading)).toEqual([
      "endDate",
    ]);
  });

  it("keeps a State the draft already changes once", () => {
    expect(
      withStateMoved(
        ["endDate", "stateId"],
        employed,
        leftYesterday,
        datesSeen,
      ),
    ).toEqual(["endDate", "stateId"]);
  });
});
