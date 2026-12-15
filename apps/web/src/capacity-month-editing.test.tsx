// SPDX-License-Identifier: Apache-2.0

// Tests for editing a month's allocations in its cell on Capacity's People and Features, with the
// server's responses simulated.

import { MantineProvider } from "@mantine/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type LineChange,
  lineChanges,
  MonthLinesEditor,
  shareTyped,
} from "./month-lines-editor.tsx";
import {
  allocations,
  grid,
  openAllocations,
  seesAllocations,
} from "./test-capacity.tsx";
import { noStreams } from "./test-drafts-page.tsx";
import { activity, choices, feature, plan } from "./test-projects-page.tsx";
import {
  fictionalTeamMonths,
  gridNow,
  monthsUrl,
  recordCell,
  testTheme,
} from "./test-support.tsx";
import { tipAttribute } from "./table-tips.tsx";

const offlineSync = {
  ...feature("Offline Sync", null),
  id: crypto.randomUUID(),
};
const hardening = activity({ id: crypto.randomUUID(), name: "Hardening" });
const allocates = [...seesAllocations, "allocations:edit", "plan:view"];
const saved = "POST /api/allocations/change-sets";

// Blair's half of the General activity, from the current month.
const withActivity = {
  ...allocations,
  allocations: [
    ...allocations.allocations,
    {
      id: "a-3",
      personId: "p-blair",
      plannedHireId: null,
      featureId: null,
      activityId: "act-general",
      months: { "2027-03": 50 },
    },
  ],
  activities: [
    {
      id: "act-general",
      name: "General",
      meaning: "in-progress" as const,
      colour: null,
    },
  ],
};

const open = (
  search = "",
  answer: () => Response = () =>
    Response.json({ changeSetId: crypto.randomUUID() }),
  work: () => Response | Promise<Response> = () =>
    Response.json(plan({ features: [offlineSync], activities: [hardening] })),
) =>
  openAllocations(search, {
    permissions: allocates,
    allocationsAnswer: () => Response.json(withActivity),
    more: {
      "GET /api/projects": work,
      "GET /api/projects/choices": choices,
      "GET /api/release-streams": noStreams,
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      [saved]: answer,
    },
  });

// The bodies sent to save a month's changes.
const sentChanges = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(
      ([url, init]) =>
        url === "/api/allocations/change-sets" && init?.method === "POST",
    )
    .map(([, init]) => JSON.parse(init?.body as string) as unknown);

const focusCell = (row: string, month: string) => {
  const cell = recordCell(row, month) as HTMLElement;
  act(() => {
    cell.focus();
  });
  return cell;
};

const editor = (name: string) => screen.findByRole("group", { name });

// No editor opens in a cell: the pencil, shown wherever one can open from any key, is absent.
async function noEditorIn(row: string, month: string) {
  await userEvent.hover(recordCell(row, month) as HTMLElement);
  expect(screen.queryByRole("button", { name: /^Change / })).toBeNull();
  expect(
    screen.queryByRole("group", { name: /, [A-Z][a-z]{2} \d{4}$/u }),
  ).toBeNull();
}

const linesOf = (group: HTMLElement) =>
  within(within(group).getAllByRole("listbox")[0] as HTMLElement)
    .getAllByRole("option")
    .map((line) => line.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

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

describe("A month's cell on People", () => {
  it("draws one pencil, in the cell pointed at, which opens the month's lines", async () => {
    open();
    await grid();
    await userEvent.hover(recordCell("p-casey", "2027-04") as HTMLElement);
    const pencils = screen.getAllByRole("button", { name: /^Change /u });
    expect(pencils.map((pencil) => pencil.getAttribute("aria-label"))).toEqual([
      "Change Casey Fictional, Apr 2027",
    ]);
    await userEvent.dblClick(pencils[0] as HTMLElement);
    const lines = await editor("Casey Fictional, Apr 2027");
    expect(linesOf(lines)).toEqual(["Checkout50%"]);
  });

  it("keeps a past month read only, shaded, saying why", async () => {
    open();
    await grid();
    const cell = focusCell("p-casey", "2027-02");
    expect(cell.getAttribute(tipAttribute)).toBe(
      "Past months can't be changed",
    );
    expect(cell.getAttribute("aria-readonly")).toBe("true");
    expect(cell.hasAttribute("data-shaded")).toBe(true);
    await userEvent.keyboard("{Enter}");
    await noEditorIn("p-casey", "2027-02");
  });

  it("changes a line's share from a digit typed on the cell, saving it from that month on as Enter moves down", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("7");
    const lines = await editor("Casey Fictional, Apr 2027");
    expect(linesOf(lines)).toEqual(["Checkout75%"]);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              personId: "p-casey",
              featureId: "f-checkout",
              percentage: 75,
              from: "2027-04",
            },
          ],
        },
      ]);
    });
    expect(screen.queryByRole("group", { name: /Apr 2027/u })).toBeNull();
    expect(document.activeElement).not.toBe(recordCell("p-casey", "2027-04"));
  });

  it("ends a line with Delete, and brings it back with Delete again", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{F2}");
    const lines = await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{Delete}");
    expect(linesOf(lines)).toEqual(["CheckoutEnds"]);
    await userEvent.keyboard("{Delete}");
    expect(linesOf(lines)).toEqual(["Checkout50%"]);
    await userEvent.keyboard("{Backspace}{Tab}");
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              personId: "p-casey",
              featureId: "f-checkout",
              percentage: null,
              from: "2027-04",
            },
          ],
        },
      ]);
    });
  });

  it("adds work found by its name in the empty line, Tab then a digit giving its share", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{Enter}");
    const lines = await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{ArrowDown}offl");
    expect(
      await within(lines).findByRole("option", { name: /Offline Sync/u }),
    ).toBeDefined();
    await userEvent.keyboard("{Tab}2");
    expect(linesOf(lines)).toEqual(["Checkout50%", "Offline Sync25%"]);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              personId: "p-casey",
              featureId: offlineSync.id,
              percentage: 25,
              from: "2027-04",
            },
          ],
        },
      ]);
    });
  });

  it("adds work at a whole share from Enter, or a click on its choice, and takes an added line away with Delete", async () => {
    open();
    await grid();
    focusCell("p-avery", "2027-04");
    await userEvent.keyboard("o");
    const lines = await editor("Avery Fictional, Apr 2027");
    await userEvent.keyboard("ffline{Enter}");
    expect(linesOf(lines)).toEqual(["Offline Sync100%"]);
    await userEvent.keyboard("{ArrowUp}{Delete}");
    expect(within(lines).queryAllByRole("option")).toEqual([]);
    await userEvent.keyboard("offline");
    await userEvent.click(
      await within(lines).findByRole("option", { name: /Offline Sync/u }),
    );
    expect(linesOf(lines)).toEqual(["Offline Sync100%"]);
  });

  it("says when nothing matches what's typed", async () => {
    open();
    await grid();
    focusCell("p-avery", "2027-04");
    await userEvent.keyboard("z");
    const lines = await editor("Avery Fictional, Apr 2027");
    expect(within(lines).getByText("No matches")).toBeDefined();
  });

  it("finds no work while the work to allocate to is still read", async () => {
    open("", undefined, () => new Promise<Response>(() => undefined));
    await grid();
    focusCell("p-avery", "2027-04");
    await userEvent.keyboard("o");
    const lines = await editor("Avery Fictional, Apr 2027");
    expect(within(lines).getByText("No matches")).toBeDefined();
  });

  it("draws the pencil in the cell with focus, a double click on it opening the editor once", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    const pencil = await screen.findByRole("button", {
      name: "Change Casey Fictional, Apr 2027",
    });
    fireEvent.doubleClick(pencil);
    await userEvent.click(pencil);
    expect(
      await screen.findAllByRole("group", {
        name: "Casey Fictional, Apr 2027",
      }),
    ).toHaveLength(1);
  });

  it("takes the pencil away once the pointer leaves the grid", async () => {
    open();
    await grid();
    await userEvent.hover(recordCell("p-casey", "2027-04") as HTMLElement);
    expect(
      screen.getByRole("button", { name: "Change Casey Fictional, Apr 2027" }),
    ).toBeDefined();
    await userEvent.unhover(await grid());
    expect(screen.queryByRole("button", { name: /^Change / })).toBeNull();
  });

  it("opens nothing from Delete on the cell", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{Delete}{Enter}");
    // Enter, had Delete opened the editor, would have saved it; it opens the lines as they were.
    const lines = await editor("Casey Fictional, Apr 2027");
    expect(linesOf(lines)).toEqual(["Checkout50%"]);
    expect(screen.getAllByRole("group", { name: /Apr 2027/u })).toHaveLength(1);
    expect(sentChanges()).toEqual([]);
  });

  it("opens from Space with nothing typed", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard(" ");
    const lines = await editor("Casey Fictional, Apr 2027");
    expect(within(lines).getByRole<HTMLInputElement>("combobox").value).toBe(
      "",
    );
  });

  it("does nothing with Space on a line", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{Enter}");
    const lines = await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard(" ");
    expect(linesOf(lines)).toEqual(["Checkout50%"]);
    expect(within(lines).getByRole<HTMLInputElement>("combobox").value).toBe(
      "",
    );
  });

  it("saves nothing when Esc cancels, or when nothing changed", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("5");
    await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("group", { name: /Apr 2027/u })).toBeNull();
    });
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{Enter}");
    await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(screen.queryByRole("group", { name: /Apr 2027/u })).toBeNull();
    });
    expect(sentChanges()).toEqual([]);
  });

  it("saves what's changed as focus leaves, a click on a line moving to it first", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{Enter}");
    const lines = await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.click(
      within(lines).getByRole("option", { name: /Checkout/u }),
    );
    await userEvent.keyboard("9");
    act(() => {
      (document.activeElement as HTMLElement).blur();
    });
    await waitFor(() => {
      expect(sentChanges()).toHaveLength(1);
    });
  });

  it("types 1, 0, 0 as 100%, and a digit after a pause as a share of its own", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{Enter}");
    const lines = await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("100");
    expect(linesOf(lines)).toEqual(["Checkout100%"]);
    await userEvent.keyboard("3");
    expect(linesOf(lines)).toEqual(["Checkout100%"]);
    vi.setSystemTime(new Date(`${gridNow}T12:00:05Z`));
    await userEvent.keyboard("{ArrowDown}{ArrowUp}2");
    expect(linesOf(lines)).toEqual(["Checkout25%"]);
  });

  it("says a refusal in a notification", async () => {
    open("", () =>
      Response.json({ error: "Fictional refusal" }, { status: 400 }),
    );
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("2");
    await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByText("Fictional refusal")).toBeDefined();
  });

  it("names the row and month in a failure the server gives no reason for", async () => {
    open("", () => new Response(null, { status: 500 }));
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("2");
    await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{Enter}");
    expect(
      await screen.findByText(
        "Fathom could not change the allocations of Casey Fictional in Apr 2027.",
        { exact: false },
      ),
    ).toBeDefined();
  });

  it("isn't offered in a planned hire's months before it's expected", async () => {
    open();
    await grid();
    focusCell("h-tester", "2027-03");
    await userEvent.keyboard("{Enter}");
    await noEditorIn("h-tester", "2027-03");
    focusCell("h-tester", "2027-04");
    await userEvent.keyboard("{Enter}");
    await editor("Payments tester, Apr 2027");
  });

  it("isn't offered under Live only", async () => {
    open("?show=live");
    await grid();
    expect(focusCell("p-casey", "2027-04").getAttribute("aria-readonly")).toBe(
      "true",
    );
    await userEvent.keyboard("{Enter}");
    await noEditorIn("p-casey", "2027-04");
  });

  it("isn't offered to a role that doesn't allocate", async () => {
    openAllocations();
    await grid();
    expect(focusCell("p-casey", "2027-04").getAttribute("aria-readonly")).toBe(
      "true",
    );
    await userEvent.keyboard("{Enter}");
    await noEditorIn("p-casey", "2027-04");
  });

  it("puts focus on the cell across after Tab, back before Shift+Tab, and on its own after Esc", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{Enter}");
    await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{Tab}");
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell("p-casey", "2027-05"));
    });
    await userEvent.keyboard("{Enter}");
    await editor("Casey Fictional, May 2027");
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell("p-casey", "2027-04"));
    });
    await userEvent.keyboard("{Enter}");
    await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell("p-casey", "2027-04"));
    });
  });

  it("puts focus on the same month a row down after Enter", async () => {
    open();
    await grid();
    const cell = focusCell("p-avery", "2027-04");
    await userEvent.keyboard("{Enter}");
    await editor("Avery Fictional, Apr 2027");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      const focused = document.activeElement?.closest("td");
      expect([
        focused?.getAttribute("aria-colindex"),
        focused === cell,
      ]).toEqual([cell.getAttribute("aria-colindex"), false]);
    });
  });

  it("takes 1, 0, 0 typed on the cell as 100%, and says each share as it changes", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("100");
    const lines = await editor("Casey Fictional, Apr 2027");
    expect(linesOf(lines)).toEqual(["Checkout100%"]);
    await userEvent.keyboard("5");
    expect(within(lines).getByRole("status").textContent).toBe("Checkout 50%");
    await userEvent.keyboard("{Delete}");
    expect(within(lines).getByRole("status").textContent).toBe("Checkout ends");
  });

  it("starts a share of its own from digits typed after the pause the cell's digits allow", async () => {
    open();
    await grid();
    vi.useFakeTimers({
      toFake: ["Date", "setTimeout", "clearTimeout"],
      shouldAdvanceTime: true,
    });
    vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("1");
    const lines = await editor("Casey Fictional, Apr 2027");
    expect(linesOf(lines)).toEqual(["Checkout10%"]);
    await vi.advanceTimersByTimeAsync(5_000);
    await userEvent.keyboard("00");
    expect(linesOf(lines)).toEqual(["Checkout10%"]);
  });

  it("keeps Enter on the empty line saving when Down finds no choice", async () => {
    open();
    await grid();
    focusCell("p-casey", "2027-04");
    await userEvent.keyboard("{Enter}");
    await editor("Casey Fictional, Apr 2027");
    await userEvent.keyboard("{ArrowDown}zz{ArrowDown}{Enter}");
    await waitFor(() => {
      expect(screen.queryByRole("group", { name: /Apr 2027/u })).toBeNull();
    });
    expect(sentChanges()).toEqual([]);
  });
});

describe("A month's cell naming an activity", () => {
  it("ends an activity's line and adds another activity on People, naming each as an activity", async () => {
    open();
    await grid();
    focusCell("p-blair", "2027-04");
    await userEvent.keyboard("{Enter}");
    const lines = await editor("Blair Fictional, Apr 2027");
    expect(linesOf(lines)).toEqual(["General50%"]);
    await userEvent.keyboard("{Delete}{ArrowDown}hard");
    expect(
      await within(lines).findByRole("group", { name: "Activities" }),
    ).toBeDefined();
    await userEvent.keyboard("{Tab}{Enter}");
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              personId: "p-blair",
              activityId: "act-general",
              percentage: null,
              from: "2027-04",
            },
            {
              personId: "p-blair",
              activityId: hardening.id,
              percentage: 100,
              from: "2027-04",
            },
          ],
        },
      ]);
    });
  });

  it("changes someone's line in an activity's month on Features", async () => {
    open("?mode=features");
    await screen.findByRole("grid", { name: "Features by month" });
    focusCell("act-general", "2027-04");
    await userEvent.keyboard("9");
    await editor("General, Apr 2027");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              personId: "p-blair",
              activityId: "act-general",
              percentage: 90,
              from: "2027-04",
            },
          ],
        },
      ]);
    });
  });
});

describe("A month's cell on Features", () => {
  it("finds people and planned hires with their month, and adds one as their allocation's draft", async () => {
    open("?mode=features");
    await screen.findByRole("grid", { name: "Features by month" });
    focusCell("f-checkout", "2027-04");
    await userEvent.keyboard("{Enter}");
    const lines = await editor("Checkout, Apr 2027");
    expect(linesOf(lines)).toEqual([
      "Casey Fictional50%",
      "Payments tester100%",
    ]);
    await userEvent.keyboard(
      "{ArrowDown}{ArrowDown}fictional{ArrowDown}{ArrowUp}",
    );
    const people = within(lines).getByRole("group", { name: "People" });
    const found = within(people)
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(found).toEqual([
      "Avery FictionalNot allocated in Apr 2027",
      "Blair Fictional50% allocated in Apr 2027",
    ]);
    await userEvent.keyboard("{ArrowDown}{Enter}{Enter}");
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              personId: "p-blair",
              featureId: "f-checkout",
              percentage: 100,
              from: "2027-04",
            },
          ],
        },
      ]);
    });
  });

  it("leaves out someone outside their employment that month", async () => {
    openAllocations("?mode=features", {
      permissions: allocates,
      more: {
        [monthsUrl]: () =>
          Response.json({
            ...fictionalTeamMonths,
            people: fictionalTeamMonths.people.map((person) =>
              person.id === "p-avery"
                ? { ...person, outside: ["2027-04"] }
                : person,
            ),
          }),
      },
    });
    await screen.findByRole("grid", { name: "Features by month" });
    focusCell("f-checkout", "2027-04");
    await userEvent.keyboard("fictional");
    const lines = await editor("Checkout, Apr 2027");
    expect(
      within(within(lines).getByRole("group", { name: "People" }))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Blair FictionalNot allocated in Apr 2027"]);
  });

  it("turns off a planned hire before it's expected, saying when it is", async () => {
    open("?mode=features");
    await screen.findByRole("grid", { name: "Features by month" });
    focusCell("f-checkout", "2027-03");
    await userEvent.keyboard("e");
    const lines = await editor("Checkout, Mar 2027");
    expect(
      within(lines)
        .getAllByRole("group")
        .map((group) => group.getAttribute("aria-label")),
    ).toEqual(["People", "Planned hires"]);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    const tester = await within(lines).findByRole("option", {
      name: /Payments tester/u,
    });
    expect(tester.textContent).toBe("Payments testerExpected Apr 2027");
    expect(tester.getAttribute("aria-disabled")).toBe("true");
    await userEvent.keyboard("{Enter}");
    await userEvent.click(tester);
    expect(linesOf(lines)).toEqual(["Casey Fictional50%"]);
  });

  it("changes a planned hire's line as theirs, Tab saving it", async () => {
    open("?mode=features");
    await screen.findByRole("grid", { name: "Features by month" });
    focusCell("f-checkout", "2027-04");
    await userEvent.keyboard("{Enter}");
    await editor("Checkout, Apr 2027");
    await userEvent.keyboard("{ArrowDown}5{Tab}");
    await waitFor(() => {
      expect(sentChanges()).toEqual([
        {
          changes: [
            {
              plannedHireId: "h-tester",
              featureId: "f-checkout",
              percentage: 50,
              from: "2027-04",
            },
          ],
        },
      ]);
    });
  });
});

describe("Keys typed into a cell before its editor takes focus", () => {
  const editorOf = (typed: string) => (
    <MantineProvider theme={testTheme}>
      <MonthLinesEditor
        id="month"
        title="Casey Fictional, Apr 2027"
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

  it("carries on a search typed as letters", async () => {
    const { rerender } = render(editorOf("o"));
    const lines = await editor("Casey Fictional, Apr 2027");
    rerender(editorOf("of"));
    expect(within(lines).getByRole<HTMLInputElement>("combobox").value).toBe(
      "of",
    );
  });
});
