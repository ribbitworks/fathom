// SPDX-License-Identifier: Apache-2.0

// Tests for the dialog that asks before approving drafts: the drafts it names, and those approving
// all leaves for another approver.

import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DecisionModal } from "./decision-dialog.tsx";
import { noDrafts } from "./drafts.ts";
import { type Decision } from "./draft-decisions.ts";
import { serverAnswers, testTheme } from "./test-support.tsx";
import { unpublishedQuery } from "./unpublished-read.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const fictional = (total: number, from = 1) =>
  Array.from(
    { length: total },
    (_, index) => `Fictional ${String(from + index)}`,
  );

function showDecision(decision: Decision, client = new QueryClient()) {
  const saved = () =>
    Response.json({ changeSetId: "00000000-0000-4000-8000-000000000001" });
  const fetch = serverAnswers({
    "POST /api/drafts/approval": saved,
    "POST /api/drafts/rejection": saved,
  });
  render(
    <QueryClientProvider client={client}>
      <MantineProvider theme={testTheme}>
        <Notifications />
        <DecisionModal
          decision={decision}
          opened
          onClose={() => undefined}
          onDone={() => undefined}
        />
      </MantineProvider>
    </QueryClientProvider>,
  );
  return fetch;
}

const approving = (named: string[], othersLeft: string[]): Decision => ({
  asking: "approve",
  selection: { ...noDrafts(), people: named },
  named,
  othersLeft,
});

describe("the dialog before approving", () => {
  it("names five drafts, counts the rest, and names those left for another approver", async () => {
    // Given seven drafts to approve, and two another approver must approve
    showDecision(approving(fictional(7), fictional(2, 8)));
    const dialog = await screen.findByRole("dialog", {
      name: "Approve 7 drafts?",
    });

    // Then five are named, then the rest counted, then the two left
    expect(dialog.textContent).toContain(
      [...fictional(5), "and 2 others"].join(""),
    );
    expect(dialog.textContent).not.toContain("Fictional 6");
    expect(dialog.textContent).toContain(
      "These need another approver and stay waiting:Fictional 8Fictional 9",
    );

    // When they are approved
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));

    // Then the notice counts those left
    expect(
      await screen.findByText("Approved 7 drafts. 2 need another approver."),
    ).toBeDefined();
  });

  it("counts one more draft as one other, and one left for another approver alone", async () => {
    // Given six drafts to approve, and one another approver must approve
    showDecision(approving(fictional(6), ["Fictional 9"]));
    const dialog = await screen.findByRole("dialog");

    // Then the sixth is counted, and the one left named alone
    expect(dialog.textContent).toContain("and 1 other");
    expect(dialog.textContent).toContain(
      "This needs another approver and stays waiting:Fictional 9",
    );

    // When they are approved
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));

    // Then the notice counts the one left
    expect(
      await screen.findByText("Approved 6 drafts. 1 needs another approver."),
    ).toBeDefined();
  });

  it("says several drafts waiting on rejected drafts can't be decided yet", async () => {
    showDecision({
      asking: "approve",
      selection: { ...noDrafts(), people: fictional(2) },
      named: [],
      waiting: true,
    });
    expect(
      await screen.findByText(
        "These drafts can't be decided until the rejected drafts they wait on are resubmitted.",
      ),
    ).toBeDefined();
  });

  it("names the drafts taken along holding details the role can't see, approving none", async () => {
    showDecision({
      asking: "approve",
      selection: { ...noDrafts(), people: fictional(2) },
      named: [],
      takesUnseen: ["Fictional 2"],
    });
    const dialog = await screen.findByRole("dialog", {
      name: "Another approver needed",
    });
    expect(dialog.textContent).toContain(
      "Approving takes along these drafts, which hold details this role can't see, so another approver must approve them:Fictional 2",
    );
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("names five drafts with no count after them, and nothing left for another approver", async () => {
    showDecision(approving(fictional(5), []));
    const dialog = await screen.findByRole("dialog", {
      name: "Approve 5 drafts?",
    });
    expect(dialog.textContent).toContain(fictional(5).join(""));
    expect(dialog.textContent).not.toContain("other");
  });

  it.each([
    [
      1,
      "The draft goes back to its maker with the reason. This can't be undone.",
    ],
    [
      2,
      "The drafts go back to their makers with the reason. This can't be undone.",
    ],
  ])("says where %i rejected drafts go", async (total, words) => {
    showDecision({
      asking: "reject",
      selection: { ...noDrafts(), people: fictional(total) },
      named: fictional(total),
    });
    expect(
      within(await screen.findByRole("dialog")).getByText(words),
    ).toBeDefined();
  });

  it("puts focus in Reason when rejecting without one, rejecting nothing", async () => {
    // Given the dialog asking to reject a draft
    const fetch = showDecision({
      asking: "reject",
      selection: { ...noDrafts(), people: fictional(1) },
      named: fictional(1),
    });
    const dialog = await screen.findByRole("dialog");

    // When it is rejected with no reason
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Reject" }),
    );

    // Then the reason is asked for under Reason, which has the focus
    expect(within(dialog).getByText("Reason needed")).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(dialog).getByRole("textbox", { name: "Reason" }),
      );
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads the decider's unpublished changes again once rejected", async () => {
    // Given the dialog asking to reject a draft, with the decider's unpublished changes read
    const client = new QueryClient();
    client.setQueryData(unpublishedQuery.queryKey, { changes: [] });
    showDecision(
      {
        asking: "reject",
        selection: { ...noDrafts(), people: fictional(1) },
        named: fictional(1),
      },
      client,
    );
    const dialog = await screen.findByRole("dialog");

    // When it is rejected with a reason
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Reason" }),
      "Fictional reason",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Reject" }),
    );

    // Then those changes are read again, as the rejection may give some back
    await waitFor(() => {
      expect(
        client.getQueryState(unpublishedQuery.queryKey)?.isInvalidated,
      ).toBe(true);
    });
  });
});
