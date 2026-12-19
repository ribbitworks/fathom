// SPDX-License-Identifier: Apache-2.0

// Unit tests for the plan's choices as a Draft view shows them.

import type { Show } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { planChoicesAsShown } from "./plan-choices-shown.ts";
import { emptyPlanChoices } from "./test-drafts-page.tsx";
import { featurePlan, first, second } from "./test-projects-page.tsx";
import { recordDraft } from "./test-support.tsx";

const featuresIn = (show: Show) =>
  planChoicesAsShown(
    {
      plan: featurePlan({
        features: [
          { ...first, draft: recordDraft({ action: "created" }) },
          { ...second, draft: recordDraft({ action: "deleted" }) },
        ],
      }),
      picks: emptyPlanChoices,
      streams: [],
      effort: undefined,
      renamings: new Map(),
      withActivities: false,
    },
    show,
  ).features.map(({ name }) => name);

describe("the plan's choices as a Draft view shows them", () => {
  it("offer the features the view shows, as the projects and proposals do", () => {
    expect(featuresIn("live")).toEqual(["Fictional Second"]);
    expect(featuresIn("both")).toEqual(["Fictional First", "Fictional Second"]);
    expect(featuresIn("drafts")).toEqual(["Fictional First"]);
  });
});
