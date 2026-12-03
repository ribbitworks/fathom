// SPDX-License-Identifier: Apache-2.0

// Unit tests for the drafts that change the release a cycle is in, and what records are called.

import type { Show } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { planRenamings, releaseChanges } from "./plan-renamings.ts";
import { cycleChoiceId } from "./projects.ts";
import { fictionalRelease, fictionalStream } from "./test-releases.ts";
import { recordDraft } from "./test-support.tsx";
import { project } from "./test-projects-page.tsx";

const one = "2027-01-01";
const two = "2027-04-01";
const on = (cycle: string) => ({ firstCycle: cycle, lastCycle: cycle });
const changeOf = (
  cycle: string,
  stream: Parameters<typeof fictionalStream>[0],
  show: Show = "both",
) =>
  releaseChanges([fictionalStream(stream)], show).get(
    cycleChoiceId(fictionalStream().id, cycle),
  );
const moved = fictionalRelease({
  name: "Fictional Moved",
  ...on(two),
  draft: recordDraft({ changed: ["firstCycle", "lastCycle"], live: on(one) }),
});
const added = fictionalRelease({
  id: "added",
  name: "Fictional Added",
  ...on(one),
  draft: recordDraft({ action: "created", state: "rejected" }),
});

describe("the release a cycle is in", () => {
  it("was another, where a draft adds one on the cycles that other leaves", () => {
    expect(changeOf(one, { releases: [moved, added] })).toMatchObject({
      draft: { action: "changed", state: "rejected" },
      was: "Fictional Majors: Fictional Moved",
    });
  });

  it("was none, where a draft moves a release onto it", () => {
    expect(changeOf(two, { releases: [moved] })).toMatchObject({
      draft: { state: "waiting" },
      was: "Fictional Majors: Not released yet",
    });
  });

  it("was one a draft moves off it", () => {
    expect(changeOf(one, { releases: [moved] })).toMatchObject({
      was: "Fictional Majors: Fictional Moved",
    });
  });

  it("was called by its schedule's live name", () => {
    expect(
      changeOf(one, {
        name: "Fictional Renamed",
        draft: recordDraft({
          changed: ["name"],
          live: { name: "Fictional Majors" },
        }),
        releases: [fictionalRelease(on(one))],
      }),
    ).toMatchObject({ was: "Fictional Majors: Fictional One" });
  });

  it("changes by the waiting move, not the rejected addition, once drafts are applied", () => {
    expect(changeOf(one, { releases: [moved, added] }, "drafts")).toMatchObject(
      { draft: { state: "waiting" } },
    );
  });

  it("is renamed by its schedule's draft, not its release's of something else", () => {
    expect(
      changeOf(one, {
        name: "Fictional Renamed",
        draft: recordDraft({
          changed: ["name"],
          live: { name: "Fictional Majors" },
        }),
        releases: [
          fictionalRelease({
            ...on(one),
            draft: recordDraft({ state: "rejected", changed: ["note"] }),
          }),
        ],
      }),
    ).toMatchObject({ draft: { state: "waiting" } });
  });

  it("was none of its schedule's live name, where no release includes it", () => {
    expect(
      changeOf(one, {
        name: "Fictional Renamed",
        draft: recordDraft({
          changed: ["name"],
          live: { name: "Fictional Majors" },
        }),
        releases: [],
      }),
    ).toMatchObject({ was: "Fictional Majors: Not released yet" });
  });

  it("has no change without a draft", () => {
    expect(
      changeOf(one, { releases: [fictionalRelease(on(one))] }),
    ).toBeUndefined();
  });
});

describe("what a record was called", () => {
  const renamings = planRenamings(
    {
      projects: [
        project({
          draft: recordDraft({
            changed: ["name"],
            live: { name: "Fictional Live" },
          }),
        }),
      ],
      proposals: [],
      customers: [],
      features: [],
      activities: [],
    },
    [
      fictionalStream({
        releases: [
          fictionalRelease({
            draft: recordDraft({
              changed: ["name"],
              live: { name: "Fictional Was" },
            }),
          }),
        ],
      }),
    ],
  );

  it("is its ID and live name", () => {
    expect(renamings.get(project().id)?.live).toBe("FP-1 Fictional Live");
  });

  it("is a release's live name with its schedule's", () => {
    expect(renamings.get(fictionalRelease().id)?.live).toBe(
      "Fictional Majors: Fictional Was",
    );
  });

  it("is a release's name with its schedule's live one, where only the schedule is renamed", () => {
    const schedule = fictionalStream({
      name: "Fictional Renamed",
      draft: recordDraft({
        changed: ["name"],
        live: { name: "Fictional Majors" },
      }),
      releases: [fictionalRelease()],
    });

    expect(
      planRenamings(
        {
          projects: [],
          proposals: [],
          customers: [],
          features: [],
          activities: [],
        },
        [schedule],
      ).get(fictionalRelease().id)?.live,
    ).toBe("Fictional Majors: Fictional One");
  });
});
