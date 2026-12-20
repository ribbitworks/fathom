// SPDX-License-Identifier: Apache-2.0

// Tests for the session and API functions on their own: where a user may be sent after signing in,
// a sign-in the server never answers, the errors for responses the page does not expect, and which
// failed requests are tried again.

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  describeProblem,
  NoAnswerError,
  notAllowedMessage,
  shouldRetry,
} from "./api.ts";
import { safeRedirect, sessionQuery, signIn } from "./session.ts";
import { refusal } from "./test-refusal.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("where to go after signing in", () => {
  const origin = "https://fathom.example.test";

  it("keeps pages within Fathom", () => {
    expect(safeRedirect("/people?tab=details#notes", origin)).toBe(
      "/people?tab=details#notes",
    );
  });

  it.each([
    ["no page asked for", undefined],
    ["another site's address", "https://another.example.test/"],
    ["an address without its scheme", "//another.example.test/"],
    ["a backslash", "/\\another.example.test/"],
    ["a tab", "/\t/another.example.test/"],
    ["a line break", "/\n/another.example.test/"],
    ["something that is not an address", "https://[not-an-address"],
  ])("goes home for %s", (_case, target) => {
    expect(safeRedirect(target, origin)).toBe("/");
  });

  it("uses the page's own address when none is given", () => {
    expect(safeRedirect("/people")).toBe("/people");
  });
});

describe("reading the session", () => {
  it("fails when the server does not answer as expected", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(refusal(500, "Fictional"))),
    );
    await expect(sessionQuery.queryFn?.({} as never)).rejects.toMatchObject({
      status: 500,
    });
  });
});

describe("signing in", () => {
  it("fails as unanswered when the server can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
    );
    await expect(
      signIn({ email: "person@example.test", password: "fictional" }),
    ).rejects.toThrow(NoAnswerError);
  });
});

describe("retrying failed requests", () => {
  it("tries again after server errors and lost connections, up to twice", () => {
    expect(shouldRetry(0, new ApiError(500))).toBe(true);
    expect(shouldRetry(1, new TypeError("Failed to fetch"))).toBe(true);
    expect(shouldRetry(2, new ApiError(503))).toBe(false);
  });

  it("does not try again after the server refuses", () => {
    expect(shouldRetry(0, new ApiError(401))).toBe(false);
    expect(shouldRetry(0, new ApiError(404))).toBe(false);
  });
});

describe("putting failures plainly", () => {
  const fallback = "Fathom could not make this change.";

  it.each<[string, Error, string]>([
    [
      "the server's own message for a refusal",
      new ApiError(409, "Already exists"),
      "Already exists",
    ],
    [
      "a refusal without a message",
      new ApiError(400),
      `${fallback} Reload the page, then try again.`,
    ],
    [
      "a server error, whatever it says",
      new ApiError(500, "Internal Server Error"),
      `${fallback} Try again in a moment.`,
    ],
    [
      "a lost connection",
      new NoAnswerError(new TypeError("Failed to fetch")),
      `${fallback} Try again in a moment.`,
    ],
    [
      "a fault in the page",
      new TypeError("x is undefined"),
      `${fallback} Reload the page, then try again.`,
    ],
    [
      "an ended session",
      new ApiError(401),
      `${fallback} Sign in again, then try again.`,
    ],
    ["a missing permission", new ApiError(403), notAllowedMessage],
    [
      "the server's own words for a missing permission",
      new ApiError(
        403,
        "Every person needs a position, and this role can't see positions",
      ),
      "Every person needs a position, and this role can't see positions",
    ],
    [
      "too many requests",
      new ApiError(429),
      "Too many requests. Wait a minute, then try again.",
    ],
  ])("describes %s", (_case, error, message) => {
    expect(describeProblem(error, fallback)).toBe(message);
  });
});
