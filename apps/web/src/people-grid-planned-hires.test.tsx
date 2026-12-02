// SPDX-License-Identifier: Apache-2.0

// Tests for planned hires beside people in the People table.

import type { List, Person } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { act, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { type Column, columnsFor, PeopleGrid } from "./people-grid.tsx";
import { emptyView } from "./table-view.ts";
import { noop, positions, testTheme } from "./test-support.tsx";
import { peopleActions, site } from "./test-people-grid.tsx";

describe("planned hires beside people", () => {
  const states: List = {
    id: "states",
    keyNumber: 1,
    name: "Hiring states",
    description: "",
    visibility: "general",
    retired: false,
    builtIn: "hiring-states",
    choices: [
      {
        id: "s-proposed",
        label: "Request to hire",
        description: "",
        retired: false,
        meaning: "proposed",
      },
      {
        id: "s-hired",
        label: "Hired",
        description: "",
        retired: false,
        meaning: "hired",
      },
      {
        id: "s-left",
        label: "Fictional Resigned",
        description: "",
        retired: false,
        meaning: "left",
      },
    ],
  };
  const rows: Person[] = [
    {
      id: "p1",
      keyNumber: 1,
      preferredName: "Avery Fictional",
      employeeId: "E1",
      positionId: "position-1",
      stateId: "s-hired",
      values: {},
      links: {},
    },
    {
      id: "h1",
      keyNumber: 1,
      kind: "planned-hire",
      preferredName: "",
      employeeId: "TBD-1",
      positionId: "position-1",
      stateId: "s-proposed",
      expected: "2027-03",
      values: {},
      links: {},
    },
  ];

  const dated = { ...(rows[1] as Person), startDate: "2027-03-03" };
  const undated = { ...(rows[1] as Person), id: "h2", undated: true as const };
  const startOf = (showDates: boolean, showHireDates: boolean) =>
    columnsFor(
      [],
      [positions, states],
      [],
      showDates,
      rows,
      true,
      showHireDates,
    ).find(({ label }) => label === "Start") as Column;
  const grid = (seesHiringPlan: boolean) =>
    render(
      <MantineProvider theme={testTheme}>
        <PeopleGrid
          people={[{ ...(rows[0] as Person), startDate: "2026-04-06" }, dated]}
          fields={[]}
          order={[]}
          lists={[positions, states]}
          canEdit
          canEditColumns={false}
          canEditHires
          showDates
          seesHiringPlan={seesHiringPlan}
          view={emptyView}
          onView={noop}
          actions={peopleActions()}
        />
      </MantineProvider>,
    );

  it("shows a hire's target date in Start, marked Expected, which those who may change hires change", () => {
    grid(true);
    const start = document.getElementById("cell-h1-startDate") as HTMLElement;
    expect(start.textContent).toBe("Mar 3, 2027Expected");
    expect(start.getAttribute("aria-readonly")).toBeNull();
    expect(
      document.getElementById("cell-p1-startDate")?.textContent,
    ).not.toContain("Expected");
  });

  it("shows the month a hire is expected in Start, read only, to readers not sent its target date", () => {
    grid(false);
    const start = document.getElementById("cell-h1-startDate") as HTMLElement;
    expect(start.textContent).toBe("Mar 2027Expected");
    expect(start.getAttribute("aria-readonly")).toBe("true");
  });

  it("keeps people's Start open to change for readers not sent hires' target dates", () => {
    const column = startOf(true, false);
    expect(column.readOnlyOn?.("planned-hire")).toBe(true);
    expect(column.readOnlyOn?.("person")).toBe(false);
  });

  it("gives readers sent no dates the General month in Start, under a key of its own, which nobody changes", () => {
    const start = startOf(false, false);
    expect([start.key, start.kind, start.readOnly]).toEqual([
      "expected",
      "month",
      true,
    ]);
    expect(start.change("2027-03")).toEqual({});
  });

  it("shows readers sent no dates a hire's month in Start, leaving people's rows and undated hires empty", () => {
    const start = startOf(false, false);
    expect(start.offeredOn?.("person")).toBe(false);
    expect(start.value(rows[1] as Person)).toBe("2027-03");
    expect(start.value(undated)).toBe("");
    expect(
      start.value({ ...(rows[0] as Person), startDate: "2026-04-06" }),
    ).toBe("");
    expect(
      start.live({
        action: "changed",
        changed: [],
        live: { values: {}, links: {} },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      }),
    ).toBe("");
  });

  it("shows readers sent hires' target dates but not people's Start for hires alone", () => {
    const start = startOf(false, true);
    expect(start.key).toBe("startDate");
    expect(start.offeredOn?.("person")).toBe(false);
  });

  it("has no Expected or Team name column, whatever the reader sees", () => {
    for (const [showDates, showHireDates] of [
      [true, true],
      [false, false],
    ] as const) {
      const labels = columnsFor(
        [],
        [positions, states],
        [],
        showDates,
        rows,
        true,
        showHireDates,
      ).map(({ label }) => label);
      expect(labels).not.toContain("Expected");
      expect(labels).not.toContain("Team name");
    }
  });

  it("offers a hire every added column, never required of it", () => {
    const required = { ...site, required: true };
    const offered = columnsFor([required], [positions], [], true, rows).find(
      (column) => column.key === "f1",
    ) as Column;
    expect(offered.offeredOn?.("planned-hire") ?? true).toBe(true);
    expect(offered.requiredOn?.("planned-hire")).toBe(false);
    expect(offered.requiredOn?.("person")).toBe(true);
  });

  it("offers a person states of the meaning they show, a new person Hired or Left, and a hire only Proposed or Open", () => {
    const state = columnsFor([], [positions, states], [], true, rows).find(
      ({ key }) => key === "stateId",
    ) as Column;
    const offered = (record: Person | undefined, kind: string) =>
      states.choices
        .filter((option) => state.pickableOn?.(option, record, kind))
        .map(({ id }) => id);
    expect(state.readOnlyOn).toBeUndefined();
    expect(offered(rows[0], "person")).toEqual(["s-hired"]);
    expect(
      offered({ ...(rows[0] as Person), stateId: "s-left" }, "person"),
    ).toEqual(["s-left"]);
    expect(offered(undefined, "person")).toEqual(["s-hired", "s-left"]);
    expect(offered(rows[1], "planned-hire")).toEqual(["s-proposed"]);
    expect(state.newRowValue?.("planned-hire")).toEqual(["s-proposed"]);
    expect(state.newRowValue?.("person")).toEqual(["s-hired"]);
    expect(state.required).toBe(true);
    const proposedOnly = { ...states, choices: states.choices.slice(0, 1) };
    const bare = columnsFor([], [positions, proposedOnly], [], true, rows).find(
      ({ key }) => key === "stateId",
    ) as Column;
    expect(bare.newRowValue?.("person")).toEqual([]);
  });

  it("refuses a typed ID that looks temporary", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <PeopleGrid
          people={rows}
          fields={[]}
          order={[]}
          lists={[positions, states]}
          canEdit
          canEditColumns={false}
          canEditHires
          showDates
          seesHiringPlan
          view={emptyView}
          onView={noop}
          actions={peopleActions()}
        />
      </MantineProvider>,
    );
    act(() => {
      document.getElementById("cell-p1-employeeId")?.focus();
    });
    await userEvent.keyboard("tbd-5{Enter}");
    expect(screen.getByRole("alert").textContent).toBe(
      "An ID cannot start with TBD-, which temporary IDs use",
    );
  });

  it.each([
    ["one of each", [0, 1], "1 person and 1 planned hire"],
    ["planned hires alone", [1, 1], "2 planned hires"],
    ["people alone", [0, 0], "2 people"],
  ])(
    "counts %s by kind, above the table and in Metrics",
    (_case, picked, line) => {
      render(
        <MantineProvider theme={testTheme}>
          <PeopleGrid
            people={picked.map((index, at) => ({
              ...(rows.at(index) as Person),
              id: `r${String(at)}`,
              employeeId: `X${String(at)}`,
            }))}
            fields={[]}
            order={[]}
            lists={[positions, states]}
            canEdit={false}
            canEditColumns={false}
            showDates
            seesHiringPlan
            view={{ ...emptyView, breakdown: ["positionId"] }}
            onView={noop}
            actions={peopleActions()}
          />
        </MantineProvider>,
      );
      const panel = screen.getByRole("region", { name: "Metrics" });
      expect(panel.textContent).toContain(line);
      expect(
        screen.getAllByRole("status").map(({ textContent }) => textContent),
      ).toContain(line);
      expect(
        within(panel)
          .getAllByRole("columnheader")
          .map((th) => th.textContent),
      ).toContain("Count");
    },
  );

  it("names a hire by its live position and ID on its Live row while a draft names it", () => {
    const named: Person = {
      ...(rows[1] as Person),
      preferredName: "Fictional test lead",
      draft: {
        action: "changed",
        changed: ["preferredName"],
        live: { preferredName: "", values: {}, links: {} },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
    };
    render(
      <MantineProvider theme={testTheme}>
        <PeopleGrid
          people={[named]}
          fields={[]}
          order={[]}
          lists={[positions, states]}
          canEdit
          canEditColumns={false}
          canEditHires
          showDates
          seesHiringPlan
          view={emptyView}
          onView={noop}
          actions={peopleActions()}
        />
      </MantineProvider>,
    );
    expect(
      document.getElementById("cell-h1-preferredName")?.textContent,
    ).toContain("Fictional test lead");
    const liveRow = document.querySelector("tr[aria-hidden='true']");
    expect(liveRow?.querySelector("td")?.textContent).toBe(
      "Fictional Engineer, TBD-1, live",
    );
  });

  it("names a hire with no name by its position and ID, which sorts it", () => {
    render(
      <MantineProvider theme={testTheme}>
        <PeopleGrid
          people={rows}
          fields={[]}
          order={[]}
          lists={[positions, states]}
          canEdit
          canEditColumns={false}
          canEditHires
          showDates
          seesHiringPlan
          view={{
            ...emptyView,
            sort: [{ key: "preferredName", descending: true }],
          }}
          onView={noop}
          actions={peopleActions()}
        />
      </MantineProvider>,
    );
    const nameCell = document.getElementById("cell-h1-preferredName");
    expect(nameCell?.textContent).toBe("Fictional Engineer, TBD-1");
    expect(
      document.getElementById("cell-p1-stateId")?.getAttribute("aria-readonly"),
    ).toBeNull();
    expect(
      document.getElementById("cell-h1-stateId")?.getAttribute("aria-readonly"),
    ).toBeNull();
    const names = [...document.querySelectorAll("[id$='-preferredName']")]
      .map((cell) => cell.id)
      .filter((id) => !id.includes("new"));
    expect(names).toEqual(["cell-h1-preferredName", "cell-p1-preferredName"]);
  });
});
