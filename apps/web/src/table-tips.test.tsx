// SPDX-License-Identifier: Apache-2.0

// Tests for a table's one tooltip.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, it } from "vitest";
import { TableTips, Tipped } from "./table-tips.tsx";
import { testTheme } from "./test-support.tsx";

it("shows a tip once for a timeline in a table that gives its own tips", async () => {
  render(
    <MantineProvider theme={testTheme}>
      <TableTips>
        <TableTips>
          <Tipped tip="2027-03-31">Go-live</Tipped>
        </TableTips>
      </TableTips>
    </MantineProvider>,
  );
  await userEvent.hover(screen.getByText("Go-live"));
  expect(screen.getAllByText("2027-03-31")).toHaveLength(1);
});
