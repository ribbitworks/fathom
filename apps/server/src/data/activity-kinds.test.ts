// SPDX-License-Identifier: Apache-2.0

// Unit tests for what an activity belongs to is called, as its drafts make it and as it is live.

import { describe, expect, it } from "vitest";
import { activityOwnersCalled } from "./activity-kinds.ts";
import type { Draft } from "./draft-records.ts";
import {
  draftSides,
  type KindState,
  type RecordsState,
} from "./record-state.ts";
import {
  draft,
  kindState,
  recordsState,
  rejected,
  release,
  twoStreams,
} from "./test-records-state.ts";

const id = "activity";
const live = "Fictional Live";
const renamed = draft("changed", { name: "Fictional Renamed" });

const ownersIn = (state: RecordsState, readsPlan: boolean) =>
  activityOwnersCalled(state, draftSides(state), readsPlan);

const ownersOf = (project: KindState, activityDraft?: Draft) =>
  ownersIn(
    recordsState({
      project,
      activity: kindState(
        [[id, { name: "Fictional Activity", projectId: "project" }]],
        activityDraft === undefined ? [] : [[id, activityDraft]],
      ),
    }),
    true,
  )(id);

describe("an activity's project", () => {
  const projectWith = (...drafts: [string, Draft][]) =>
    kindState([["project", { name: live }]], drafts);

  it("has one name without drafts", () => {
    expect(ownersOf(projectWith())).toEqual({ owner: live });
  });

  it("has its live name too while a rename waits", () => {
    expect(ownersOf(projectWith(["project", renamed]))).toEqual({
      owner: "Fictional Renamed",
      owners: { live, applied: "Fictional Renamed" },
    });
  });

  it("is live once drafts are applied, where its rename was rejected", () => {
    expect(ownersOf(projectWith(["project", rejected(renamed)]))).toEqual({
      owner: "Fictional Renamed",
      owners: { live, applied: live },
    });
  });

  it("is live once drafts are applied, where the one it's drafted onto was rejected", () => {
    const added = rejected(draft("created", { name: "Fictional Added" }));

    expect(
      ownersOf(
        projectWith(["added", added]),
        draft("changed", { projectId: "added" }),
      ),
    ).toEqual({ owner: "Fictional Added", owners: { live, applied: live } });
  });
});

it("names an activity's release with its schedule", () => {
  const state = recordsState({
    ...twoStreams(),
    release: kindState([["one", release("Fictional One", "2027-01-01")]]),
    activity: kindState([
      [id, { name: "Fictional Activity", releaseId: "one" }],
    ]),
  });

  expect(ownersIn(state, true)(id)).toEqual({
    owner: "Fictional Stream: Fictional One",
  });
});
