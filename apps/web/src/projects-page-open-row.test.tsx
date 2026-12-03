// SPDX-License-Identifier: Apache-2.0

// Tests for the Projects page's row marked as the record whose details are open beside its table,
// and for a menu or an edit on Features and Proposals drawing only its own row again.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  newId,
  open,
  openPage,
  plan,
  proposal,
  proposalId,
  rowMenu,
  second,
} from "./test-projects-page.tsx";
import { currentRows, markedUntilClosed } from "./test-open-row.tsx";
import { recordsRedrawn, typeThenCancel } from "./test-redrawn-rows.ts";
import { recordCell } from "./test-support.tsx";

vi.mock("./grid-row.tsx", async (actual) =>
  (await import("./test-redrawn-rows.ts")).countingRows(await actual()),
);

afterEach(() => {
  vi.unstubAllGlobals();
});

const twoProposals = plan({
  proposals: [
    proposal(),
    proposal({ id: newId, keyNumber: 2, name: "Fictional Bid" }),
  ],
});

describe("a proposal's row", () => {
  it("is marked while the proposal's details are open, until they close", async () => {
    // Given two proposals, the first's details open beside the Proposals table
    await openPage(`/projects?tab=proposals&open=${proposalId}`, twoProposals);
    // Then its row alone is marked, until the details close
    await markedUntilClosed("Fictional Proposal");
  });

  it("is not marked while a new proposal's form takes the details' place", async () => {
    // Given a proposal's details open beside the Proposals table
    await openPage(
      `/projects?tab=proposals&open=${proposalId}`,
      plan({ proposals: [proposal()] }),
    );
    await waitFor(() => {
      expect(currentRows()).toHaveLength(1);
    });
    // When a new proposal is started
    await userEvent.click(screen.getByRole("button", { name: "New proposal" }));
    // Then no row is marked
    await waitFor(() => {
      expect(currentRows()).toEqual([]);
    });
  });
});

describe.each([
  {
    table: "Features",
    show: () => open(),
    id: second.id,
    name: second.name,
  },
  {
    table: "Proposals",
    show: () => openPage("/projects?tab=proposals", twoProposals),
    id: proposalId,
    name: "Fictional Proposal",
  },
])("$table's rows", ({ show, id, name }) => {
  it("are drawn again only where a menu opens", async () => {
    await show();
    expect(await recordsRedrawn(() => rowMenu(name))).toEqual([id]);
  });

  it("are drawn again only where a cell is edited", async () => {
    await show();
    expect(
      await recordsRedrawn(() => typeThenCancel(recordCell(id, "name"))),
    ).toEqual([id]);
  });
});
