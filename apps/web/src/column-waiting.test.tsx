// SPDX-License-Identifier: Apache-2.0

// Tests for what Edit column says of the published draft under the user's private change to it.

import type { Field, Show } from "@fathom/shared";
import { cleanup, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ColumnWaitingFact, ColumnWaitingNames } from "./column-waiting.tsx";
import { DraftView } from "./status-mark.tsx";
import { show } from "./test-release-dialogs.tsx";

const column = (
  name: string,
  shared: { state: "waiting" | "rejected"; name: string } | undefined,
  unpublished = true,
) =>
  ({
    id: "f1",
    name,
    draft: {
      action: "changed",
      changed: ["name"],
      live: { name: "Work pattern" },
      state: "waiting",
      madeBy: "Fictional Editor",
      madeAt: "2026-10-30T15:00:00.000Z",
      unpublished,
      ...(shared === undefined
        ? {}
        : {
            shared: {
              action: "changed",
              state: shared.state,
              fields: { name: shared.name },
              changed: ["name"],
            },
          }),
    },
  }) as unknown as Field;

// The lines' text, words shown and words read aloud alike, the page holding them alone.
const said = (field: Field | undefined, view: Show = "both") => {
  cleanup();
  show(() => (
    <DraftView show={view}>
      <div data-testid="said">
        <ColumnWaitingFact field={field} />
        <ColumnWaitingNames field={field} />
      </div>
    </DraftView>
  ));
  return screen.getByTestId("said").textContent;
};

describe("Edit column under a private change over a published draft", () => {
  it("says a change waits, naming the waiting name, then the live one", () => {
    expect(
      said(column("Work rhythm", { state: "waiting", name: "Schedule" })),
    ).toBe(
      "A change is waiting for approval.Schedule, DraftWork pattern, live",
    );
  });

  it("says a change was rejected, naming its name", () => {
    expect(
      said(column("Work rhythm", { state: "rejected", name: "Schedule" })),
    ).toMatch(/^A change was rejected\.Schedule, Rejected/u);
  });

  it("names no other name where the user's is the waiting one", () => {
    expect(
      said(column("Schedule", { state: "waiting", name: "Schedule" })),
    ).toBe("A change is waiting for approval.");
  });

  it("names no other name where the view shows no Live line", () => {
    const renamed = column("Work rhythm", {
      state: "waiting",
      name: "Schedule",
    });
    expect([said(renamed, "drafts"), said(renamed, "live")]).toEqual([
      "A change is waiting for approval.",
      "A change is waiting for approval.",
    ]);
  });

  it("says nothing without a published draft under a private change", () => {
    expect(said(column("Work rhythm", undefined))).toBe("");
    expect(
      said(
        column("Work rhythm", { state: "waiting", name: "Schedule" }, false),
      ),
    ).toBe("");
    // As when a column is being added
    expect(said(undefined)).toBe("");
  });
});
