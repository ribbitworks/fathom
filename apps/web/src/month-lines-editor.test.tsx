// SPDX-License-Identifier: Apache-2.0

// Tests for the editor of a month's lines: the share its digits mean, the changes its lines make,
// and the keys typed before it takes focus.

import { MantineProvider } from "@mantine/core";
import { fireEvent, render, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  type LineChange,
  lineChanges,
  MonthLinesEditor,
  shareTyped,
} from "./month-lines-editor.tsx";
import { editor, linesOf } from "./test-capacity.tsx";
import { testTheme } from "./test-support.tsx";

describe("A share typed for a month's line", () => {
  it.each([
    ["5", 50],
    ["2", 25],
    ["7", 75],
    ["9", 90],
    ["1", 10],
    ["10", 10],
    ["100", 100],
  ])("takes %s as %i%", (digits, share) => {
    expect(shareTyped(digits)).toBe(share);
  });

  it("takes no share from digits no share starts with", () => {
    expect(shareTyped("3")).toBeUndefined();
    expect(shareTyped("0")).toBeUndefined();
  });
});

describe("The changes a month's lines make", () => {
  it("names each share changed, each line ended, and each line added, leaving out one added and ended", () => {
    const changes: LineChange[] = lineChanges([
      { key: "kept", name: "Kept", before: 50, percentage: 50 },
      { key: "changed", name: "Changed", before: 50, percentage: 25 },
      { key: "ended", name: "Ended", before: 50, percentage: null },
      { key: "added", name: "Added", before: null, percentage: 100 },
      { key: "dropped", name: "Dropped", before: null, percentage: null },
    ]);
    expect(changes).toEqual([
      { key: "changed", percentage: 25 },
      { key: "ended", percentage: null },
      { key: "added", percentage: 100 },
    ]);
  });
});

describe("Keys typed into a cell before its editor takes focus", () => {
  const editorOf = (typed: string) => (
    <MantineProvider theme={testTheme}>
      <MonthLinesEditor
        id="month"
        title="Casey Fictional, Apr 2027"
        adds="Add work"
        lines={[{ key: "f-checkout", name: "Checkout", percentage: 50 }]}
        choices={[]}
        typed={typed}
        onDone={vi.fn()}
        onCancel={vi.fn()}
      />
    </MantineProvider>
  );

  it("carries on a share typed as digits", async () => {
    const { rerender } = render(editorOf("1"));
    const lines = await editor("Casey Fictional, Apr 2027");
    rerender(editorOf("10"));
    expect(linesOf(lines)).toEqual(["Checkout10%"]);
  });

  it("finishes once, leaves Up on the first line there, and passes over keys composing a word", async () => {
    const onDone = vi.fn();
    render(
      <MantineProvider theme={testTheme}>
        <MonthLinesEditor
          id="month"
          title="Casey Fictional, Apr 2027"
          adds="Add work"
          lines={[{ key: "f-checkout", name: "Checkout", percentage: 50 }]}
          choices={[]}
          typed=""
          onDone={onDone}
          onCancel={vi.fn()}
        />
      </MantineProvider>,
    );
    const lines = await editor("Casey Fictional, Apr 2027");
    const input = within(lines).getByRole("combobox");
    await userEvent.keyboard("{ArrowUp}");
    fireEvent.keyDown(input, { key: "7", isComposing: true });
    expect(linesOf(lines)).toEqual(["Checkout50%"]);
    expect(input.getAttribute("aria-activedescendant")).toBe("month-line-0");
    await userEvent.keyboard("{Enter}");
    fireEvent.blur(input);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("keeps a share typed off a first line that can only be ended, saying why", async () => {
    const endsOnlyOf = (typed: string) => (
      <MantineProvider theme={testTheme}>
        <MonthLinesEditor
          id="month"
          title="Checkout, Apr 2027"
          adds="Add person"
          lines={[
            {
              key: "p-casey",
              name: "Casey Fictional",
              percentage: 50,
              endsOnly: "Not employed this month",
            },
          ]}
          choices={[]}
          typed={typed}
          onDone={vi.fn()}
          onCancel={vi.fn()}
        />
      </MantineProvider>
    );
    const { rerender } = render(endsOnlyOf(""));
    const lines = await editor("Checkout, Apr 2027");
    rerender(endsOnlyOf("7"));
    expect(linesOf(lines)).toEqual(["Casey Fictional50%"]);
    expect(within(lines).getByRole<HTMLInputElement>("combobox").value).toBe(
      "",
    );
    expect(within(lines).getByRole("status").textContent).toBe(
      "Not employed this month",
    );
  });

  it("carries on a search typed as letters", async () => {
    const { rerender } = render(editorOf("o"));
    const lines = await editor("Casey Fictional, Apr 2027");
    rerender(editorOf("of"));
    expect(within(lines).getByRole<HTMLInputElement>("combobox").value).toBe(
      "of",
    );
  });
});

describe("The one line marked", () => {
  const twoLines = () => {
    render(
      <MantineProvider theme={testTheme}>
        <MonthLinesEditor
          id="month"
          title="Casey Fictional, Apr 2027"
          adds="Add work"
          lines={[
            { key: "f-checkout", name: "Checkout", percentage: 50 },
            { key: "f-search", name: "Search", percentage: 25 },
          ]}
          choices={[]}
          typed=""
          onDone={vi.fn()}
          onCancel={vi.fn()}
        />
      </MantineProvider>,
    );
  };
  // Each line marked, by its words, and the empty line by its placeholder.
  const marked = (lines: HTMLElement) => [
    ...within(lines)
      .getAllByRole("option")
      .filter((line) => line.dataset.comboboxSelected !== undefined)
      .map((line) => line.textContent),
    ...within(lines)
      .getAllByPlaceholderText("Add work")
      .filter((line) => line.dataset.at !== undefined)
      .map(() => "Add work"),
  ];

  it("follows the arrows from line to line, then to the empty line", async () => {
    twoLines();
    const lines = await editor("Casey Fictional, Apr 2027");
    expect(marked(lines)).toEqual(["Checkout50%"]);
    await userEvent.keyboard("{ArrowDown}");
    expect(marked(lines)).toEqual(["Search25%"]);
    await userEvent.keyboard("{ArrowDown}");
    expect(marked(lines)).toEqual(["Add work"]);
    await userEvent.keyboard("{ArrowUp}");
    expect(marked(lines)).toEqual(["Search25%"]);
  });

  it("is the empty line once something is typed in it, or it is selected", async () => {
    twoLines();
    const lines = await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("o");
    expect(marked(lines)).toEqual(["Add work"]);
    await userEvent.click(within(lines).getByText("Search"));
    expect(marked(lines)).toEqual(["Search25%"]);
    await userEvent.click(within(lines).getByRole("combobox"));
    expect(marked(lines)).toEqual(["Add work"]);
  });
});

describe("The empty line's search", () => {
  const found = async (typed: string) => {
    render(
      <MantineProvider theme={testTheme}>
        <MonthLinesEditor
          id="month"
          title="Checkout, Jan 2027"
          adds="Add person"
          lines={[]}
          choices={[
            {
              value: "p-alex",
              label: "Alex Rivers",
              group: "People",
              namedOnly: true,
              description: "Not allocated in Jan 2027",
            },
            {
              value: "p-casey",
              label: "Casey Rivers",
              group: "People",
              namedOnly: true,
              description: "50% allocated in Jan 2027",
            },
            {
              value: "f-search",
              label: "Search",
              group: "Features",
              description: "Platform team",
            },
          ]}
          typed={typed}
          onDone={vi.fn()}
          onCancel={vi.fn()}
        />
      </MantineProvider>,
    );
    const lines = await editor("Checkout, Jan 2027");
    return within(lines)
      .getAllByRole("option")
      .map((option) => option.textContent);
  };

  it("finds a person by name alone, not by the month their line under it names", async () => {
    expect(await found("al")).toEqual(["Alex RiversNot allocated in Jan 2027"]);
  });

  it("finds work by what is under its name too", async () => {
    expect(await found("platform")).toEqual(["SearchPlatform team"]);
  });
});
