// SPDX-License-Identifier: Apache-2.0

// Tests of the server's refusals: which are worded for users, and how one with no words is named.

import { describe, expect, it } from "vitest";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  type RequestError,
  statusName,
  wordedRefusal,
} from "./errors.ts";

describe("a refusal", () => {
  it("is worded for users when it is given words", () => {
    const refused = new ForbiddenError("This role can't see positions");
    expect([refused.message, refused.worded]).toEqual([
      "This role can't see positions",
      true,
    ]);
  });

  it.each<[string, RequestError, string]>([
    ["a missing permission", new ForbiddenError(), "Forbidden"],
    ["a missing record", new NotFoundError(), "Not Found"],
  ])(
    "is named by its status alone for %s with no words",
    (_case, refused, name) => {
      expect([refused.message, refused.worded]).toEqual([name, false]);
    },
  );

  it("keeps the field it is about", () => {
    expect(new ConflictError("Another has that name", "name").field).toBe(
      "name",
    );
  });
});

describe("a status's plain name", () => {
  it("is the name the status has", () => {
    expect(statusName(409)).toBe("Conflict");
  });

  it("is Refused for a status with no name", () => {
    expect(statusName(499)).toBe("Refused");
  });
});

describe("a worded refusal's answer", () => {
  it("holds the words and says they are for users", () => {
    expect(wordedRefusal("Try again.")).toEqual({
      error: "Try again.",
      worded: true,
    });
  });
});
