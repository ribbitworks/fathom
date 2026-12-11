// SPDX-License-Identifier: Apache-2.0

// Tests for People's Next change column: the day as a link to People on it, in a cell and in a
// person's details.

import type { Person } from "@fathom/shared";
import { MantineProvider, Menu } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  comingMarkedOnNextChange,
  nextChangeColumn,
  nextChangeDraftedWords,
} from "./next-change-column.tsx";
import { personPanelTitleId } from "./person-editing.tsx";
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

  it("leaves focus on the details' title when its date is followed to a day with none after it", async () => {
    // Given a person's details with their next change's date focused
    const column = nextChangeColumn(() => vi.fn());
    const details = (nextChange: string | null) => (
      <MantineProvider theme={testTheme}>
        <h2 id={personPanelTitleId} tabIndex={-1}>
          Fictional Person
        </h2>
        {column.details?.(person(nextChange))}
      </MantineProvider>
    );
    const { rerender } = render(details("2027-01-04"));
    screen.getByRole("button", { name: "Jan 4, 2027" }).focus();

    // When the day shown moves on to one with a later change, then to one with none
    rerender(details("2027-03-01"));
    const moved = document.activeElement?.textContent;
    rerender(details(null));

    // Then the date keeps focus while it shows, and the title takes it once it goes
    expect(moved).toBe("Mar 1, 2027");
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Fictional Person" }),
      );
    });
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

  it("is followed from the row's menu, where its date is a link", async () => {
    const onShow = vi.fn();
    const column = nextChangeColumn(() => onShow);
    shown(
      <Menu opened>
        <Menu.Target>
          <button type="button">Actions</button>
        </Menu.Target>
        <Menu.Dropdown>{column.menuItem?.(person("2027-01-04"))}</Menu.Dropdown>
      </Menu>,
    );

    await userEvent.click(
      screen.getByRole("menuitem", { name: "Open Next change" }),
    );

    expect(onShow).toHaveBeenCalledOnce();
    expect(column.menuItem?.(person(null))).toBeNull();
    expect(
      nextChangeColumn(() => undefined).menuItem?.(person("2027-01-04")),
    ).toBeNull();
  });
});

describe("the tip of a drafted Next change", () => {
  const manager = (name: string) => ({ id: name, name });
  const drafted = (removed?: true): Person => ({
    ...person("2027-01-04"),
    nextChangeDrafted: {
      day: "2027-01-04",
      change: {
        field: "manager",
        value: manager("Fictional Ana"),
        was: manager("Fictional Leo"),
        draft: {
          state: "waiting",
          unpublished: false,
          ...(removed ? { removed } : {}),
        },
      },
    },
  });

  it("names the change the draft makes, as the timeline words it, and its day", () => {
    expect(nextChangeDraftedWords(drafted())).toBe(
      "Reports to Fictional Ana changed from Fictional Leo on Jan 4, 2027",
    );
    expect(nextChangeColumn(undefined).draftedChange?.(drafted())).toBe(
      nextChangeDraftedWords(drafted()),
    );
  });

  it("says a change the draft takes away is taken away, and nothing without a drafted change", () => {
    expect(nextChangeDraftedWords(drafted(true))).toBe(
      "Reports to Fictional Ana changed from Fictional Leo on Jan 4, 2027, taken away",
    );
    expect(nextChangeDraftedWords(person("2027-01-04"))).toBeUndefined();
  });

  it("gives a column's change with its values, where the column's values can be read", () => {
    const at = (text: string) => ({ links: {}, texts: { f1: text } });
    const moved: Person = {
      ...person("2027-01-04"),
      nextChangeDrafted: {
        day: "2027-01-04",
        change: {
          field: "column",
          column: { id: "f1", name: "Desk" },
          columnValue: at("North 2"),
          columnWas: at("North 4-12"),
          draft: { state: "waiting", unpublished: true },
        },
      },
    };
    const column = nextChangeColumn(undefined, (id, held) =>
      id === "f1" ? held.texts?.["f1"] : undefined,
    );

    expect(column.draftedChange?.(moved)).toBe(
      "Desk North 2 changed from North 4-12 on Jan 4, 2027",
    );
  });
});

describe("a column with a coming value beside Next change", () => {
  it("leaves a draft of only its coming value to mark Next change", () => {
    const column = nextChangeColumn(undefined);
    expect(
      comingMarkedOnNextChange({
        ...column,
        changesWith: [
          "managerId",
          "comingManagerId",
          "comingFrom",
          "comingPositionId",
        ],
      }).changesWith,
    ).toEqual(["managerId"]);
    expect(
      comingMarkedOnNextChange({
        ...column,
        changesWith: ["f1", "comingValue:f1", "comingValueFrom:f1"],
      }).changesWith,
    ).toEqual(["f1"]);
    expect(comingMarkedOnNextChange(column)).toBe(column);
  });
});
