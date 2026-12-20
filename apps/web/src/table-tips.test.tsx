// SPDX-License-Identifier: Apache-2.0

// Tests for a table's one tooltip.

import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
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

it("shows a tip under its cell for keyboard focus, and over it for the pointer", async () => {
  render(
    <MantineProvider theme={testTheme}>
      <TableTips>
        <button type="button">
          <Tipped tip="Confidential">Fictional Ratings</Tipped>
        </button>
      </TableTips>
    </MantineProvider>,
  );
  await userEvent.tab();
  expect(screen.getByRole("tooltip").getAttribute("data-place")).toBe("bottom");
  await userEvent.hover(screen.getByText("Fictional Ratings"));
  const tip = screen.getByRole("tooltip");
  expect(tip.getAttribute("data-place")).toBe("top");
  // Moving over the same words keeps the tip shown.
  fireEvent.mouseOver(screen.getByText("Fictional Ratings"));
  expect(screen.getByRole("tooltip")).toBe(tip);
});

it("shows no tip for focus the page sets with no key pressed, as on opening a link", async () => {
  render(
    <MantineProvider theme={testTheme}>
      <TableTips>
        <h2 tabIndex={-1}>
          Hardening <Tipped tip="Draft">•</Tipped>
        </h2>
      </TableTips>
    </MantineProvider>,
  );
  fireEvent.pointerDown(document.body);
  act(() => {
    screen.getByRole("heading").focus();
  });
  expect(screen.queryByRole("tooltip")).toBeNull();
  await userEvent.keyboard("{Shift}");
  act(() => {
    screen.getByRole("heading").blur();
    screen.getByRole("heading").focus();
  });
  expect(screen.getByRole("tooltip").textContent).toBe("Draft");
});
