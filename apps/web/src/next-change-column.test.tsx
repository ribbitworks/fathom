// SPDX-License-Identifier: Apache-2.0

// Tests for People's Next change column: the day as a link to People on it, in a cell and in a
// person's details.

import type { Person } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { nextChangeColumn } from "./next-change-column.tsx";
import { testTheme } from "./test-support.tsx";

const person = (nextChange: string | null): Person => ({
  id: "p1",
  keyNumber: 1,
  preferredName: "Fictional Person",
  employeeId: "E1",
  positionId: "position-1",
  values: {},
  links: {},
  nextChange,
});

const shown = (content: ReactNode) =>
  render(<MantineProvider theme={testTheme}>{content}</MantineProvider>);

describe("the Next change column", () => {
  it("shows People on the day when its date in a cell is selected, keeping focus on the cell", async () => {
    // Given a cell with a person's next change
    const onShow = vi.fn();
    const column = nextChangeColumn(() => onShow);
    shown(
      <div role="gridcell" tabIndex={-1} aria-label="Next change cell">
        {column.content?.(person("2027-01-04"))}
      </div>,
    );
    const link = screen.getByRole("button", { name: "Jan 4, 2027" });

    // When its date is selected
    await userEvent.click(link);

    // Then People shows that day, the cell keeps focus, and Tab passes the link by
    expect(onShow).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(
      screen.getByLabelText("Next change cell"),
    );
    expect(link.getAttribute("tabindex")).toBe("-1");
  });

  it("is reached with Tab in a person's details", async () => {
    const onShow = vi.fn();
    shown(nextChangeColumn(() => onShow).details?.(person("2027-01-04")));

    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Jan 4, 2027" }),
    );
    expect(onShow).toHaveBeenCalledOnce();
  });

  it("is plain where the reader may not choose the day, and empty with nothing planned", () => {
    const column = nextChangeColumn(() => undefined);
    shown(column.content?.(person("2027-01-04")));

    expect(screen.getByText("Jan 4, 2027")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
    expect(column.content?.(person(null))).toBeUndefined();
    expect(column.value(person("2027-01-04"))).toBe("2027-01-04");
  });

  it("is plain for a person a draft removes, and in a Live row", () => {
    const column = nextChangeColumn(() => vi.fn());
    shown(
      column.content?.({
        ...person("2027-01-04"),
        draft: {
          action: "deleted",
          changed: [],
          live: { values: {}, links: {} },
          state: "waiting",
          madeBy: null,
          madeAt: null,
        },
      }),
    );

    expect(screen.getByText("Jan 4, 2027")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
    expect(column.liveContent?.(person("2027-01-04"))).toBeUndefined();
  });
});
