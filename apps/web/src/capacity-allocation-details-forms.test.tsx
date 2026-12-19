// SPDX-License-Identifier: Apache-2.0

// Tests for an allocation's Change and End forms on Capacity's Allocations, with the server's
// responses simulated: where the cursor stays, asking before leaving unsaved choices, and refusals.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gridNow } from "./test-support.tsx";
import { allocates, open, openDetails } from "./test-allocation-details.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("An allocation's Change and End", () => {
  it("keeps the cursor where it's typed in Change", async () => {
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const form = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    // Choosing a share redraws the page, which once put the cursor back in From
    await userEvent.click(form.getByText("25%"));
    await userEvent.keyboard("{ArrowRight}");
    expect(
      form.getByRole<HTMLInputElement>("radio", { name: "50%" }).checked,
    ).toBe(true);
    expect(document.activeElement).toBe(
      form.getByRole("radio", { name: "50%" }),
    );
  });

  it("opens Change afresh once its changes are discarded for Change itself", async () => {
    // Given 25% chosen in Change
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    await userEvent.click(
      within(
        await screen.findByRole("region", { name: "Change allocation" }),
      ).getByText("25%"),
    );

    // When Change is chosen again, and the changes discarded
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    await userEvent.click(
      within(
        await screen.findByRole("dialog", {
          name: "Discard changes to the allocation?",
        }),
      ).getByRole("button", { name: "Discard" }),
    );

    // Then it opens on the run's share again
    await waitFor(() => {
      expect(
        within(
          screen.getByRole("region", { name: "Change allocation" }),
        ).getByRole<HTMLInputElement>("radio", { name: "50%" }).checked,
      ).toBe(true);
    });
  });

  it("asks before Change is left with a share chosen, and opens afresh once discarded", async () => {
    // Given 25% chosen in Change
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const form = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    await userEvent.click(form.getByText("25%"));

    // When it's cancelled, and the changes discarded
    await userEvent.click(form.getByRole("button", { name: "Cancel" }));
    const question = await screen.findByRole("dialog", {
      name: "Discard changes to the allocation?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Discard" }),
    );

    // Then Change opens again on the run's share
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    const again = within(
      await screen.findByRole("region", { name: "Change allocation" }),
    );
    expect(
      again.getByRole<HTMLInputElement>("radio", { name: "50%" }).checked,
    ).toBe(true);
  });

  it("asks before End is left with its month changed, and opens End afresh once discarded", async () => {
    // Given another month typed in End
    open();
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    const form = within(
      await screen.findByRole("region", { name: "End allocation" }),
    );
    await userEvent.clear(form.getByLabelText("Last month"));
    await userEvent.type(form.getByLabelText("Last month"), "202704");

    // When Change is chosen, and End's month discarded
    await userEvent.click(panel.getByRole("button", { name: "Change" }));
    await userEvent.click(
      within(
        await screen.findByRole("dialog", {
          name: "Discard changes to the allocation?",
        }),
      ).getByRole("button", { name: "Discard" }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("region", { name: "Change allocation" }),
      ).getByRole("button", { name: "Cancel" }),
    );

    // Then Cancel asked nothing, and End opens again on the current month
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /^Discard/u })).toBeNull();
    });
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    expect(
      within(
        await screen.findByRole("region", { name: "End allocation" }),
      ).getByLabelText<HTMLInputElement>("Last month").value,
    ).toBe(gridNow.slice(0, 7));
  });

  it("asks for End's last month, and shows the server's refusal of it under it", async () => {
    // Given End open, its month emptied
    open(allocates, {
      saved: () =>
        Response.json(
          {
            worded: true,
            error: "Choose a month before Casey Fictional leaves",
            field: "to",
          },
          { status: 400 },
        ),
    });
    const panel = within(await openDetails());
    await userEvent.click(panel.getByRole("button", { name: "End" }));
    const form = within(
      await screen.findByRole("region", { name: "End allocation" }),
    );
    await userEvent.clear(form.getByLabelText("Last month"));

    // When ended, then ended again with a month the server refuses
    await userEvent.click(form.getByRole("button", { name: "End" }));
    expect(await form.findByText("Month needed")).toBeTruthy();
    await userEvent.type(form.getByLabelText("Last month"), "202704");
    await userEvent.click(form.getByRole("button", { name: "End" }));

    // Then the refusal shows under it, and the form stays open
    expect(
      await form.findByText("Choose a month before Casey Fictional leaves"),
    ).toBeTruthy();
  });
});
