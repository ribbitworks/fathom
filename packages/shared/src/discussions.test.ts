// SPDX-License-Identifier: Apache-2.0

// Tests for discussions' rules: who reads a kind's discussions once shown its record, the class
// their messages are kept in, and what a message and a day's messages may hold.

import { describe, expect, it } from "vitest";
import type { Permission, Tier } from "./access.ts";
import {
  type ClassAccess,
  type DataClasses,
  defaultClasses,
} from "./data-classes.ts";
import {
  dayLimitProblem,
  discussionClass,
  discussionLimits,
  messageProblem,
  readsDiscussionsOf,
} from "./discussions.ts";
import { pageRecordKinds } from "./files.ts";
import { noteLength } from "./notes.ts";

const access = (
  permissions: readonly Permission[],
  moved: Partial<DataClasses> = {},
): ClassAccess => ({
  permissions,
  dataClasses: { ...defaultClasses, ...moved },
});

const hiringPlan: Permission[] = ["hiring-plan:view", "confidential:view"];

describe("who reads a kind's discussions", () => {
  it.each(
    pageRecordKinds.filter((kind) => kind !== "person" && kind !== "hire"),
  )("lets any role shown a %s read its discussion", (kind) => {
    expect(readsDiscussionsOf(access([]), kind)).toBe(true);
  });

  it.each<[Tier, Permission[], boolean]>([
    ["general", [], true],
    ["personal", [], false],
    ["personal", ["personal:view"], true],
    ["confidential", ["personal:view"], false],
    ["confidential", ["confidential:view"], true],
  ])(
    "reads a person's discussion kept in %s with %j: %s",
    (dataClass, permissions, reads) => {
      expect(
        readsDiscussionsOf(
          access(permissions, { personDiscussions: dataClass }),
          "person",
        ),
      ).toBe(reads);
    },
  );

  it("reads a planned hire's discussion only with the hiring plan too", () => {
    expect([
      readsDiscussionsOf(access(["personal:view"]), "hire"),
      readsDiscussionsOf(access(hiringPlan), "hire"),
      readsDiscussionsOf(access(["personal:view", ...hiringPlan]), "hire"),
    ]).toEqual([false, false, true]);
  });
});

describe("the class a discussion's messages are kept in", () => {
  it("is Person discussions' for a person's and a planned hire's", () => {
    const moved = {
      ...defaultClasses,
      personDiscussions: "confidential" as const,
    };
    expect([
      discussionClass(moved, "person"),
      discussionClass(moved, "hire"),
    ]).toEqual(["confidential", "confidential"]);
  });

  it.each(
    pageRecordKinds.filter((kind) => kind !== "person" && kind !== "hire"),
  )("is General for a %s", (kind) => {
    expect(discussionClass(defaultClasses, kind)).toBe("general");
  });
});

describe("what a message may hold", () => {
  it.each(["", " \n "])("needs words, not %j", (body) => {
    expect(messageProblem(body)).toBe("Message needed");
  });

  it("is at most a note's length, named as a message", () => {
    expect([
      messageProblem("a".repeat(noteLength)),
      messageProblem("a".repeat(noteLength + 1)),
    ]).toEqual([undefined, "A message can be at most 10,000 characters."]);
  });

  it("holds only what a note holds, named as a message", () => {
    expect(messageProblem("> Quoted")).toBe("A message can't hold quotes.");
  });
});

describe("a day's messages", () => {
  it.each([
    [discussionLimits.day - 2, undefined],
    [discussionLimits.day - 1, undefined],
    [discussionLimits.day, "Too many messages today"],
  ])("after %i made today, refuses one more: %s", (made, problem) => {
    expect(dayLimitProblem(made)).toBe(problem);
  });
});
