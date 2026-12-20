// SPDX-License-Identifier: Apache-2.0

// Tests for plain text, as Fathom keeps names and a link's text, and the names that must be plain.

import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  hireChangeSchema,
  hireFillSchema,
  hireRequestSchema,
} from "./hires.ts";
import { choiceRequestSchema, listRequestSchema } from "./lists.ts";
import { featureTeamRequestSchema } from "./feature-teams.ts";
import {
  fieldRequestSchema,
  newListSchema,
  personChangeSchema,
  personRequestSchema,
} from "./people.ts";
import {
  privatePageRenameSchema,
  privatePageRequestSchema,
} from "./private-pages.ts";
import {
  cyclePatternRequestSchema,
  releaseRequestSchema,
  releaseStreamRequestSchema,
} from "./releases.ts";
import {
  byName,
  capitalized,
  isPlainText,
  plainName,
  plainTextNeeded,
  plainTextOf,
} from "./text.ts";
import { savedViewRequestSchema } from "./views.ts";

describe("capitalized", () => {
  it("starts text with a capital letter, leaving the rest as it is", () => {
    expect(capitalized("the feature Offline Sync")).toBe(
      "The feature Offline Sync",
    );
  });

  it("leaves empty text empty", () => {
    expect(capitalized("")).toBe("");
  });
});

describe("byName", () => {
  it("orders by name, ignoring letter case", () => {
    expect([{ name: "b" }, { name: "C" }, { name: "A" }].sort(byName)).toEqual([
      { name: "A" },
      { name: "b" },
      { name: "C" },
    ]);
  });
});

// Built from their code points, so the test's own source holds no marks that change direction.
const mark = (codePoint: number) => `a${String.fromCodePoint(codePoint)}b`;

describe("isPlainText", () => {
  it.each([
    ["a control character", "a\u0007b"],
    ["a mark that turns text right to left", mark(0x202e)],
    ["an isolate mark", mark(0x2066)],
    ["the Arabic letter mark", mark(0x061c)],
  ])("refuses text holding %s", (_, text) => {
    expect(isPlainText(text)).toBe(false);
  });

  it("accepts letters in any script, and emoji joined by format characters", () => {
    expect(isPlainText("Ávery Ōta 한국 👩‍💻")).toBe(true);
  });
});

describe("plainTextOf", () => {
  it("takes out every character plain text never holds, and keeps the rest", () => {
    expect(plainTextOf(`${mark(0x202e)}\u0007${mark(0x061c)} 👩‍💻`)).toBe(
      "abab 👩‍💻",
    );
  });
});

describe("a plain name", () => {
  it("is refused in Fathom's words when too long, as its field is named", () => {
    expect(plainName(3).safeParse("Avery").error?.issues[0]?.message).toBe(
      "Name is too long.",
    );
    expect(
      plainName(3, "Names are too long.").safeParse("Avery").error?.issues[0]
        ?.message,
    ).toBe("Names are too long.");
  });
});

describe("a name or ID", () => {
  // Each schema's field holding a name or ID, given one with a character that turns the words after
  // it round.
  it.each<[string, z.ZodType, string]>([
    ["a list's name", listRequestSchema, "name"],
    ["a list made with its column's name", newListSchema, "name"],
    ["a choice's name", choiceRequestSchema, "label"],
    ["a column's name", fieldRequestSchema, "name"],
    ["a schedule's name", releaseStreamRequestSchema, "name"],
    ["a release's name", releaseRequestSchema, "name"],
    ["a schedule's release naming", cyclePatternRequestSchema, "naming"],
    ["a new page's name", privatePageRequestSchema, "name"],
    ["a renamed page's name", privatePageRenameSchema, "name"],
    ["a view's name", savedViewRequestSchema, "name"],
    ["a feature team's name", featureTeamRequestSchema, "name"],
    ["a person's name", personRequestSchema, "preferredName"],
    ["a renamed person's name", personChangeSchema, "preferredName"],
    ["a team's name", personChangeSchema, "teamName"],
    ["a person's Employee ID", personRequestSchema, "employeeId"],
    ["a changed Employee ID", personChangeSchema, "employeeId"],
    ["a planned hire's requisition", hireRequestSchema, "requisition"],
    ["a changed requisition", hireChangeSchema, "requisition"],
  ])("refuses %s when it is not plain text", (_case, schema, field) => {
    const result = schema.safeParse({ [field]: `Due${mark(0x202e)}etad` });
    expect(
      result.error?.issues.some(
        ({ path, message }) =>
          path.join(".") === field && message === plainTextNeeded,
      ),
    ).toBe(true);
  });

  it("refuses the Employee ID of a new person filling a planned hire when it is not plain text", () => {
    const result = hireFillSchema.safeParse({
      by: "new person",
      employeeId: `E${mark(0x202e)}7`,
    });
    expect(
      result.error?.issues.some(
        ({ path, message }) =>
          path.join(".") === "employeeId" && message === plainTextNeeded,
      ),
    ).toBe(true);
  });
});
