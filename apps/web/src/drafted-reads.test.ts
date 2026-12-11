// SPDX-License-Identifier: Apache-2.0

// Tests for which reads a change may be in.

import { describe, expect, it } from "vitest";
import { draftedReads, readsTouched } from "./drafted-reads.ts";

describe("the reads a change may be in", () => {
  const named = (keys: readonly string[]) =>
    readsTouched(keys).map((key) => key.join(" "));

  it("reads a feature's change again with the plan and what names it, not People", () => {
    const reads = named(["feature f1"]);
    expect(reads).toContain("projects");
    expect(reads).toContain("changes");
    expect(reads).not.toContain("people");
  });

  it("reads a person's change again with People and the Org chart, not the plan", () => {
    const reads = named(["person p1"]);
    expect(reads).toContain("people");
    expect(reads).toContain("org-chart");
    expect(reads).not.toContain("projects");
  });

  it("reads every drafted read again for a change to a list or column", () => {
    for (const key of ["list l1", "field f1"]) {
      expect(readsTouched([key])).toEqual(
        expect.arrayContaining([...draftedReads]),
      );
    }
  });

  it("reads every drafted read again for a change of a kind with no drafts", () => {
    expect(readsTouched(["page p1"])).toEqual(
      expect.arrayContaining([...draftedReads]),
    );
  });

  it("reads an allocation's change again with the plan, whose staffing it is in", () => {
    const reads = named(["allocation a1"]);
    expect(reads).toContain("allocations");
    expect(reads).toContain("projects");
  });

  it("reads each once, however many changes are in it", () => {
    const reads = named(["feature f1", "feature f2", "milestone m1"]);
    expect(new Set(reads).size).toBe(reads.length);
  });
});
