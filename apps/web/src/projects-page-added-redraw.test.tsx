// SPDX-License-Identifier: Apache-2.0

// Tests that opening a customer's details draws again only the row it marks, with a column added to
// Customers.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { columnsOf, size } from "./test-feature-columns.tsx";
import { customer, openPage, plan } from "./test-projects-page.tsx";
import { recordsRedrawn } from "./test-redrawn-rows.ts";

vi.mock("./grid-row.tsx", async (actual) =>
  (await import("./test-redrawn-rows.ts")).countingRows(await actual()),
);

afterEach(() => {
  vi.unstubAllGlobals();
});

const other = "11111111-0000-4000-8000-000000000002";

describe("opening a customer's details", () => {
  it("draws only the row it marks, with a column added to the table", async () => {
    await openPage(
      "/projects?tab=customers",
      plan({
        customers: [
          customer(),
          customer({ id: other, name: "Fictional Other", keyNumber: 2 }),
        ],
        customerColumns: columnsOf([{ ...size, table: "customers" }]),
      }),
    );
    const drawn = await recordsRedrawn(async () => {
      await userEvent.click(
        screen.getByRole("button", { name: "Show details of Fictional Other" }),
      );
      await waitFor(() => {
        expect(document.getElementById("project-record-panel")).not.toBeNull();
      });
    });
    expect(drawn).toEqual([other]);
  });
});
