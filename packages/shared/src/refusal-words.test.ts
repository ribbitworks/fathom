// SPDX-License-Identifier: Apache-2.0

// Tests for the refusal words shared by the server and the screens.

import { describe, expect, it } from "vitest";
import {
  asSentence,
  nameTaken,
  noManagerYet,
  noSuch,
  tooLong,
  typeFor,
} from "./refusal-words.ts";

describe("refusal words", () => {
  it("end a phrase standing alone as a sentence", () => {
    expect(asSentence("Changing a class needs Classify data")).toBe(
      "Changing a class needs Classify data.",
    );
  });

  it("name a thing that doesn't exist", () => {
    expect(noSuch("list")).toBe("There is no such list.");
  });

  it("name the kind whose name is taken", () => {
    expect(nameTaken("feature team")).toBe(
      "Another feature team has that name.",
    );
  });

  it("name the column a day of reporting needs a manager for", () => {
    expect(noManagerYet("Reporting since")).toBe(
      "This person has no manager yet. Choose a manager, or leave Reporting since empty.",
    );
  });

  it("name the field that is too long", () => {
    expect(tooLong("Description")).toBe("Description is too long.");
  });

  it("name the field and a sample of what to type", () => {
    expect(typeFor("date", "Start", "2026-10-31")).toBe(
      "Type a date for Start, such as 2026-10-31.",
    );
  });
});
