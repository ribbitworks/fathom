// SPDX-License-Identifier: Apache-2.0

// Tests for a record's details: its rows, their editors and colours, its links and sections, and its
// panel opening each record at its top.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import {
  ColumnRows,
  RecordLink,
  RecordPanel,
  RecordSection,
  factsInDetails,
} from "./record-details.tsx";
import { Row } from "./record-detail-row.tsx";
import { testTheme, waiting } from "./test-support.tsx";
import { type Gadget, gadget, gadgetTable } from "./test-gadgets.tsx";

const column = {
  key: "code",
  label: "Code",
  kind: "text" as const,
  multiple: false,
  choices: [],
  required: false,
};

function renderRow(onStart: () => void, action?: ReactNode) {
  render(
    <MantineProvider theme={testTheme}>
      <dl>
        <Row
          column={column}
          value="FX-1"
          editing={{
            scope: "record",
            open: false,
            editor: null,
            onStart,
            problem: undefined,
          }}
          action={action}
        />
      </dl>
    </MantineProvider>,
  );
}

describe("a row of a record's details", () => {
  it("opens its editor from a click on its label", async () => {
    const onStart = vi.fn();
    renderRow(onStart);

    await userEvent.click(screen.getByText("Code"));

    expect(onStart).toHaveBeenCalledOnce();
  });

  it("opens its editor from its change button once", async () => {
    const onStart = vi.fn();
    renderRow(onStart);

    await userEvent.click(screen.getByRole("button", { name: "Change Code" }));

    expect(onStart).toHaveBeenCalledOnce();
  });

  it("leaves a click in what its own control draws elsewhere, such as a menu", async () => {
    const onStart = vi.fn();
    renderRow(onStart, createPortal(<p>Choose a unit</p>, document.body));

    await userEvent.click(screen.getByText("Choose a unit"));

    expect(onStart).not.toHaveBeenCalled();
  });

  it("leaves a click on a control of its own to that control", async () => {
    const onStart = vi.fn();
    const onAction = vi.fn();
    renderRow(
      onStart,
      <button type="button" onClick={onAction}>
        Units
      </button>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Units" }));

    expect(onAction).toHaveBeenCalledOnce();
    expect(onStart).not.toHaveBeenCalled();
  });
});

describe("a row's colour", () => {
  const renderColoured = (
    colour: string | null,
    changed?: { live: string; liveColour: string | null },
  ) =>
    render(
      <MantineProvider theme={testTheme}>
        <dl>
          <Row
            column={column}
            value="FX-2"
            colour={colour}
            changed={
              changed && {
                ...changed,
                draft: { action: "changed", state: "waiting" },
              }
            }
          />
        </dl>
      </MantineProvider>,
    );
  const squares = () =>
    [...document.querySelectorAll<HTMLElement>("[data-colour]")].map(
      (square) => square.dataset.colour,
    );

  it("draws the value's colour as its square before it", () => {
    renderColoured("grape");
    const [square] = document.querySelectorAll("[data-colour]");
    expect([
      squares(),
      square?.compareDocumentPosition(screen.getByText("FX-2")),
    ]).toEqual([["grape"], Node.DOCUMENT_POSITION_FOLLOWING]);
  });

  it("draws no square for a value with no colour", () => {
    renderColoured(null);
    expect(squares()).toEqual([]);
  });

  it("draws the live value's colour under a draft", () => {
    renderColoured("grape", { live: "FX-1", liveColour: "teal" });
    expect(squares()).toEqual(["grape", "teal"]);
  });

  it("sets a value a draft changes in semibold beside live, and its live value under it not", () => {
    renderColoured(null, { live: "FX-1", liveColour: null });
    expect([
      screen.getByText("FX-2").closest('[class*="changedValue"]') !== null,
      screen.getByText("FX-1").closest('[class*="changedValue"]') !== null,
    ]).toEqual([true, false]);
  });

  it("draws no square beside an empty value or an empty live one", () => {
    render(
      <MantineProvider theme={testTheme}>
        <dl>
          <Row
            column={column}
            value=""
            colour="grape"
            changed={{
              live: "",
              liveColour: "teal",
              draft: { action: "changed", state: "waiting" },
            }}
          />
        </dl>
      </MantineProvider>,
    );
    expect(squares()).toEqual([]);
  });
});

describe("a row's live value under a draft", () => {
  it("is named in its draft's words as the details give it, with its unit", () => {
    // The details hand a row their whole column, unit included.
    const effort = {
      ...column,
      key: "effort",
      label: "Effort",
      kind: "number" as const,
      unit: {
        key: "hours",
        label: "Hours",
        code: "h",
        name: "hours",
        one: "hour",
      },
    };
    render(
      <MantineProvider theme={testTheme}>
        <dl>
          <Row
            column={effort}
            value="800"
            changed={{
              live: "640",
              liveColour: null,
              draft: { action: "changed", state: "waiting" },
            }}
          />
        </dl>
      </MantineProvider>,
    );
    expect(
      screen.getByText("Draft: changed from “640 hours”", { exact: false }),
    ).toBeDefined();
  });
});

describe("a record's link in its details", () => {
  it("inherits its row's weight, which a draft's change sets to semibold", () => {
    render(
      <MantineProvider theme={testTheme}>
        <RecordLink name="Fictional Manager" onShow={() => undefined} />
      </MantineProvider>,
    );
    expect(
      screen.getByRole("button", { name: "Fictional Manager" }).style
        .fontWeight,
    ).toBe("inherit");
  });
});

describe("a section of a record's details", () => {
  it("holds a body other than rows, such as a small table, under its heading", () => {
    render(
      <MantineProvider theme={testTheme}>
        <RecordSection id="fictional-parts" title="Parts" body={<table />} />
      </MantineProvider>,
    );

    const section = screen.getByRole("region", { name: "Parts" });
    expect([
      section.querySelector("table") !== null,
      section.querySelector("dl"),
    ]).toEqual([true, null]);
  });
});

describe("the rows of a record's columns", () => {
  it("mark a value another record's draft changes by that draft, not the record's", () => {
    // Given a gadget whose rename was rejected, and whose code another record's waiting draft changes
    const live = { values: {}, links: {} };
    const draft = {
      ...waiting,
      state: "rejected" as const,
      reason: "Fictional reason",
      action: "changed" as const,
      changed: ["name", "code"],
      live: { ...live, name: "Gadget g1", code: "G0" },
    };
    const shown: Gadget = gadget("g1", {
      name: "Renamed",
      draft,
      cellDrafts: new Map([
        [
          "code",
          { ...waiting, action: "changed" as const, changed: ["code"], live },
        ],
      ]),
    });
    render(
      <MantineProvider theme={testTheme}>
        <dl>
          <ColumnRows
            columns={gadgetTable().columnsFor([], [], [], [])}
            shown={shown}
            draft={draft}
            live={gadget("g1")}
            changeOf={() => undefined}
          />
        </dl>
      </MantineProvider>,
    );

    // Then the name is marked rejected and the code waiting
    const [name, code] = screen.getAllByRole("definition");
    expect([
      name?.textContent.includes("Rejected"),
      code?.textContent.includes("Rejected"),
      code?.textContent.includes("Draft: changed"),
    ]).toEqual([true, false, true]);
  });

  it("mark a value that changes with one its draft changes, as its cell does", () => {
    // Given a renamed gadget, whose code is shown with its name
    const draft = {
      ...waiting,
      action: "changed" as const,
      changed: ["name"],
      live: { values: {}, links: {}, name: "Gadget g1", code: "G1" },
    };
    const columns = gadgetTable()
      .columnsFor([], [], [], [])
      .map((each) =>
        each.key === "code"
          ? {
              ...each,
              changesWith: ["name"],
              live: (_draft: unknown, record?: Gadget) =>
                `Was ${String(record?.code)}`,
            }
          : each,
      );
    render(
      <MantineProvider theme={testTheme}>
        <dl>
          <ColumnRows
            columns={columns}
            shown={gadget("g1", { name: "Renamed", draft })}
            draft={draft}
            live={gadget("g1")}
            changeOf={() => undefined}
          />
        </dl>
      </MantineProvider>,
    );

    // Then its code is marked changed too, with its live value, worked out from the record, under it
    const [, code] = screen.getAllByRole("definition");
    expect([
      code?.querySelector('[class*="changedValue"]') !== null,
      code?.textContent.includes("Was G1"),
    ]).toEqual([true, true]);
  });
});

describe("a value of several coloured choices in a panel", () => {
  const teams = {
    key: "teams",
    label: "Feature teams",
    kind: "choice" as const,
    multiple: true,
    required: false,
    emptyLabel: "No feature team",
    choices: [
      { id: "t1", label: "Mobile apps", retired: false, description: "" },
      { id: "t2", label: "Data platform", retired: false, description: "" },
    ],
    choiceColour: (id: string) => (id === "t1" ? "teal" : "grape"),
  };
  const renderTeams = (value: string[]) =>
    render(
      <MantineProvider theme={testTheme}>
        <dl>
          <Row column={teams} value={value} />
        </dl>
      </MantineProvider>,
    );

  it("names each, one to a line, after its square, leaving out one no longer known", () => {
    renderTeams(["t2", "gone", "t1"]);
    const value = screen.getByText("Data platform").closest("dd");
    expect([
      value?.textContent,
      [...(value?.querySelectorAll<HTMLElement>("[data-colour]") ?? [])].map(
        (square) => square.dataset.colour,
      ),
    ]).toEqual(["Data platformMobile apps", ["grape", "teal"]]);
  });

  it("names none by the column's words, with no square", () => {
    renderTeams([]);
    const none = screen.getByText("No feature team").closest("dd");
    expect(none?.querySelector("[data-colour]")).toBeNull();
  });
});

describe("a value's warning in a panel", () => {
  const code = {
    key: "code",
    label: "Code",
    kind: "text" as const,
    required: false,
    multiple: false,
    choices: [],
    emptyLabel: "None",
  };
  const renderWarned = (value: string) =>
    render(
      <MantineProvider theme={testTheme}>
        <dl>
          <Row
            column={code}
            value={value}
            warning={{ words: "Too short", spoken: "it needs four letters" }}
          />
        </dl>
      </MantineProvider>,
    );

  it("follows the value, as in its cell", () => {
    renderWarned("ab");
    const value = screen.getByText("ab").closest("dd");
    expect(value?.textContent).toContain("Too short");
    expect(value?.textContent).toContain("it needs four letters");
  });

  it("stands in an empty value's place", () => {
    renderWarned("");
    const value = screen.getByText("Too short").closest("dd");
    expect(value?.textContent).not.toContain("None");
  });
});

describe("a record's details panel", () => {
  const panel = (recordId: string, name = recordId) => (
    <MantineProvider theme={testTheme}>
      <RecordPanel
        id="panel"
        titleId="title"
        recordId={recordId}
        title={name}
        narrow={false}
        onClose={vi.fn()}
      >
        <p>Details of {name}</p>
      </RecordPanel>
    </MantineProvider>
  );
  const scrolling = () =>
    screen.getByText(/^Details of/).parentElement?.parentElement as HTMLElement;

  it("opens each record at its top, however far down the last one was", () => {
    const { rerender } = render(panel("First"));
    scrolling().scrollTop = 120;

    rerender(panel("Second"));

    expect(scrolling().scrollTop).toBe(0);
  });

  it("stays where it is while its record only changes", () => {
    const { rerender } = render(panel("First"));
    scrolling().scrollTop = 120;

    rerender(panel("First", "First renamed"));

    expect(scrolling().scrollTop).toBe(120);
  });
});

describe("a record's details panel's title", () => {
  const recoloured = {
    action: "changed" as const,
    state: "waiting" as const,
    changed: ["colour"],
    live: { colour: "Grape" },
  };
  const titled = (colour: string | null) => (
    <MantineProvider theme={testTheme}>
      <RecordPanel
        id="panel"
        titleId="title"
        recordId="Fictional Release"
        title="Fictional Release"
        colour={colour}
        nameDraft={recoloured}
        narrow={false}
        onClose={vi.fn()}
      >
        <p>Details</p>
      </RecordPanel>
    </MantineProvider>
  );

  it("is marked by a draft of the colour it shows", () => {
    render(titled("var(--mantine-color-teal-6)"));
    expect(screen.getByText(/Draft/u)).toBeDefined();
  });

  it("isn't marked by a draft of a colour it doesn't show", () => {
    render(titled(null));
    expect(screen.queryByText(/Draft/u)).toBeNull();
  });
});

describe("a column's facts in a record's details", () => {
  it("are those its cells show, then those only the details do", () => {
    const column = {
      facts: () => "Built in",
      detailFacts: () => " from Mar 1, 2027",
    };
    render(<p>{factsInDetails(column, gadget("a"))}</p>);
    expect(screen.getByText("Built in from Mar 1, 2027")).toBeDefined();
  });
});
