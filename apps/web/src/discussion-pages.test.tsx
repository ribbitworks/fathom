// SPDX-License-Identifier: Apache-2.0

// Tests for a record's discussion on Releases, for a release and a schedule, and on Projects, where
// starting a new record closes it.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  discussionPanel,
  message,
  openButton,
  page,
} from "./test-discussions.tsx";
import { setUpEachTest } from "./test-person-panel.tsx";
import {
  customerId,
  newButton,
  openPage,
  plan,
} from "./test-projects-page.tsx";
import { openRelease, release } from "./test-release-tab.tsx";
import { openStream } from "./test-releases-page.tsx";
import { fictionalStream, streamId } from "./test-releases.ts";

setUpEachTest();

// The answers for one record's discussion, holding one message.
const discussed = (kind: string, id: string) => ({
  [`GET /api/discussions/counts/${kind}`]: () =>
    Response.json({ counts: [{ id, messages: 1, new: 0 }] }),
  [`GET /api/discussions/${kind}/${id}`]: () =>
    Response.json(page([message(1)])),
});

async function openDiscussion() {
  await waitFor(() => {
    expect(openButton()).toBeDefined();
  });
  await userEvent.click(openButton());
  return discussionPanel();
}

describe("on Releases", () => {
  it("opens a release's discussion under its details", async () => {
    await openRelease([fictionalStream({ releases: [release] })], {
      answers: discussed("release", release.id),
    });
    expect(
      await within(await openDiscussion()).findByText("Fictional message 1"),
    ).toBeDefined();
  });

  it("opens a schedule's discussion under its panel", async () => {
    await openStream([fictionalStream()], {
      answers: discussed("schedule", streamId),
    });
    expect(
      await within(await openDiscussion()).findByText("Fictional message 1"),
    ).toBeDefined();
  });
});

describe("on Projects", () => {
  it("closes a customer's discussion on New customer", async () => {
    await openPage(
      `/projects?tab=customers&open=${customerId}`,
      plan(),
      discussed("customer", customerId),
    );
    await openDiscussion();
    await userEvent.click(await newButton("customer"));
    await screen.findByRole("region", { name: "New customer" });
    expect(screen.queryByRole("region", { name: "Discussion" })).toBeNull();
  });
});
