// SPDX-License-Identifier: Apache-2.0

// Tests for activities' rules: what an activity belongs to, when it starts, and what it ends with.

import { describe, expect, it } from "vitest";
import {
  activityEnd,
  activityOwnerProblem,
  activityRequestSchema,
  ownersAfter,
} from "./activities.ts";

const releaseId = "00000000-0000-4000-8000-000000000001";
const projectId = "00000000-0000-4000-8000-000000000002";

describe("moving an activity", () => {
  it("to a release clears its project", () => {
    expect(ownersAfter({ releaseId: null, projectId }, { releaseId })).toEqual({
      releaseId,
      projectId: null,
    });
  });

  it("to a project clears its release", () => {
    expect(ownersAfter({ releaseId, projectId: null }, { projectId })).toEqual({
      releaseId: null,
      projectId,
    });
  });

  it("leaves both as they were when a change chooses neither", () => {
    expect(
      ownersAfter({ releaseId: null, projectId }, { releaseId: null }),
    ).toEqual({ releaseId: null, projectId });
  });
});

describe("what an activity belongs to", () => {
  it("takes a release alone or a project alone", () => {
    expect(
      activityOwnerProblem({ releaseId, projectId: null }),
    ).toBeUndefined();
    expect(
      activityOwnerProblem({ releaseId: null, projectId }),
    ).toBeUndefined();
  });

  it("refuses neither", () => {
    expect(activityOwnerProblem({ releaseId: null, projectId: null })).toBe(
      "Choose a release or a project.",
    );
  });

  it("refuses both", () => {
    expect(activityOwnerProblem({ releaseId, projectId })).toBe(
      "Choose a release or a project, not both.",
    );
  });

  it("reads a request naming neither as neither", () => {
    const request = activityRequestSchema.parse({ name: "Fictional Testing" });
    expect(request).toMatchObject({ releaseId: null, projectId: null });
  });
});

describe("an activity's start", () => {
  it("is a month, or none", () => {
    const named = { name: "Fictional Testing", releaseId };
    expect(activityRequestSchema.parse(named).startMonth).toBeNull();
    expect(
      activityRequestSchema.parse({ ...named, startMonth: "2027-04" })
        .startMonth,
    ).toBe("2027-04");
    expect(
      activityRequestSchema.safeParse({ ...named, startMonth: "2027-13" })
        .success,
    ).toBe(false);
  });
});

describe("what an activity ends with", () => {
  it("is the month it is needed by, first", () => {
    expect(
      activityEnd({ neededBy: "2027-06", projectId, releaseId: null }),
    ).toEqual({ from: "neededBy", month: "2027-06" });
  });

  it("is its project's, or its release's, without a Needed by", () => {
    expect(activityEnd({ neededBy: null, projectId, releaseId: null })).toEqual(
      { from: "project", projectId },
    );
    expect(activityEnd({ neededBy: null, projectId: null, releaseId })).toEqual(
      { from: "release", releaseId },
    );
  });

  it("is none with neither", () => {
    expect(
      activityEnd({ neededBy: null, projectId: null, releaseId: null }),
    ).toBeUndefined();
  });
});
