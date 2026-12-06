// SPDX-License-Identifier: Apache-2.0

// Unit tests for which changes to messages the change history shows, by the one rule for
// discussions.

import { type ClassAccess, defaultClasses } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { messageShown, noMessages } from "./message-history.ts";

const onPerson = "message-on-person";
const onFeature = "message-on-feature";
const unknown = "message-not-found";

const subjects = new Map([
  [onPerson, { kind: "person" as const, id: "person-1" }],
  [onFeature, { kind: "feature" as const, id: "feature-1" }],
]);

const personalReader: ClassAccess = {
  permissions: ["people:view", "personal:view"],
  dataClasses: defaultClasses,
};

const generalReader: ClassAccess = {
  permissions: ["people:view", "features:view"],
  dataClasses: defaultClasses,
};

const row = (recordType: string, recordId: string) => ({
  recordType,
  recordId,
});

describe("messageShown", () => {
  it("passes every change that isn't to a message", () => {
    const shown = messageShown(generalReader, subjects, new Set(), new Set());
    expect(shown(row("person", "person-1"))).toBe(true);
  });

  it("shows a message to a reader of its record's discussion now", () => {
    const shown = messageShown(
      personalReader,
      subjects,
      new Set(["person person-1"]),
      new Set(),
    );
    expect(shown(row("message", onPerson))).toBe(true);
  });

  it("shows a message on a record gone since to a reader shown its own entries", () => {
    const shown = messageShown(
      generalReader,
      subjects,
      new Set(),
      new Set(["feature feature-1"]),
    );
    expect(shown(row("message", onFeature))).toBe(true);
  });

  it("hides a message from a reader who reads neither now nor through its record's entries", () => {
    const shown = messageShown(
      generalReader,
      subjects,
      new Set(["person person-1"]),
      new Set(),
    );
    expect(shown(row("message", onFeature))).toBe(false);
  });

  it("hides a message from a reader without its kind's discussions, whatever else they see", () => {
    const shown = messageShown(
      generalReader,
      subjects,
      new Set(["person person-1"]),
      new Set(["person person-1"]),
    );
    expect(shown(row("message", onPerson))).toBe(false);
  });

  it("hides a message whose record isn't known", () => {
    const shown = messageShown(
      personalReader,
      subjects,
      new Set(["person person-1"]),
      new Set(),
    );
    expect(shown(row("message", unknown))).toBe(false);
  });
});

describe("noMessages", () => {
  it("shows no message where no rule was read, and every other change", () => {
    expect([
      noMessages.shown(row("message", onPerson)),
      noMessages.shown(row("feature", "feature-1")),
    ]).toEqual([false, true]);
  });
});
