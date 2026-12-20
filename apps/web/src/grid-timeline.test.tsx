// SPDX-License-Identifier: Apache-2.0

// Tests for a table's timeline of dates in the shared table, with a made-up kind of record, gadgets:
// when the table offers one, Add to timeline in a row's menu with its notification and Undo, the
// timeline drawn in place of the table, Add all from its empty line and the Views menu, and a row
// taken off from its bar's menu and put back with the keyboard's undo.

import { MantineProvider } from "@mantine/core";
import { Notifications, notifications } from "@mantine/notifications";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordGrid } from "./record-grid.tsx";
import type { RecordTable } from "./record-table.ts";
import { type View, emptyView } from "./table-view.ts";
import { recordDraft, rowActions, testTheme } from "./test-support.tsx";
import {
  type Gadget,
  type GadgetChange,
  actions,
  colour,
  gadget,
  gadgetTable,
  nameThen,
  nextColumn,
} from "./test-gadgets.tsx";
import { detailsItem } from "./test-menus.tsx";

afterEach(() => {
  act(() => {
    notifications.clean();
  });
});

// A gadget with its Next date, which the date column reads as one of the gadget's own details.
const dated = (id: string, next: string): Gadget =>
  Object.assign(gadget(id), { next });

const datedTable = nameThen(nextColumn("date"));

// The shared table of gadgets, keeping its view and whether it offers a timeline as a page does.
function TimelineGadgets({
  gadgets,
  table,
  shows,
  initial,
  timeline = true,
}: {
  gadgets: Gadget[];
  table: RecordTable<Gadget, GadgetChange, GadgetChange>;
  shows: boolean;
  initial: View;
  timeline?: boolean;
}) {
  const [view, setView] = useState(initial);
  const [offered, setOffered] = useState<boolean>();
  // Whether the table is still on the page, as it isn't once the page or tab changes.
  const [left, setLeft] = useState(false);
  return (
    <MantineProvider theme={testTheme}>
      <Notifications />
      <button
        type="button"
        onClick={() => {
          setLeft(true);
        }}
      >
        Leave
      </button>
      {!left && (
        <RecordGrid
          records={gadgets}
          table={table}
          fields={[]}
          order={[]}
          lists={[]}
          canEdit
          canEditColumns={false}
          view={view}
          onView={setView}
          actions={actions()}
          timeline={timeline ? { shows, onOffered: setOffered } : undefined}
        />
      )}
      <output aria-label="Offered">{String(offered)}</output>
      <output aria-label="On the timeline">
        {(view.onTimeline ?? []).join(" ")}
      </output>
      <input aria-label="Notes" />
    </MantineProvider>
  );
}

const twoGadgets = [dated("a", "2027-01-04"), dated("b", "2027-03-01")];

const renderTimeline = ({
  gadgets = twoGadgets,
  table = datedTable,
  shows = false,
  initial = emptyView,
  timeline = true,
}: {
  gadgets?: Gadget[];
  table?: RecordTable<Gadget, GadgetChange, GadgetChange>;
  shows?: boolean;
  initial?: View;
  timeline?: boolean;
} = {}) =>
  render(
    <TimelineGadgets
      gadgets={gadgets}
      table={table}
      shows={shows}
      initial={initial}
      timeline={timeline}
    />,
  );

const onTimeline = () => screen.getByLabelText("On the timeline").textContent;

const menuItems = async () =>
  within(await screen.findByRole("menu"))
    .getAllByRole("menuitem")
    .map((item) => item.textContent);

describe("a column a draft adds", () => {
  it("shows its days with no Live lane, since a row's other marks stay where they are", () => {
    render(
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={[gadget("a", { days: { due: "2027-05-01" } })]}
          table={gadgetTable()}
          fields={[
            {
              ...colour,
              id: "due",
              name: "Due",
              type: "date",
              listId: null,
              draft: recordDraft({ action: "created" }),
            },
          ]}
          order={[]}
          lists={[]}
          canEdit
          canEditColumns={false}
          view={{ ...emptyView, onTimeline: ["a.0"] }}
          onView={vi.fn()}
          actions={actions()}
          timeline={{ shows: true, onOffered: vi.fn() }}
        />
      </MantineProvider>,
    );
    const lane = screen.getByRole("list", { name: "Gadget a" });
    expect(within(lane).getByText("Due, May 1, 2027")).toBeDefined();
    expect(screen.queryByRole("list", { name: /as it is live$/u })).toBeNull();
  });
});

describe("whether a table offers its timeline", () => {
  it("does while it shows a Date column, so its page offers the switch", () => {
    renderTimeline();
    expect(screen.getByLabelText("Offered").textContent).toBe("true");
  });

  it("doesn't with no Date column, or with its Date column hidden", () => {
    const { unmount } = renderTimeline({ table: gadgetTable() });
    expect(screen.getByLabelText("Offered").textContent).toBe("false");
    unmount();
    renderTimeline({ initial: { ...emptyView, hidden: ["next"] } });
    expect(screen.getByLabelText("Offered").textContent).toBe("false");
  });

  it("offers no Add to timeline on a page without a timeline", async () => {
    renderTimeline({ timeline: false });
    await userEvent.click(rowActions("Gadget a"));
    expect(await menuItems()).toEqual(["Remove gadget"]);
  });
});

describe("adding a row from its menu", () => {
  it("adds it at once, set apart, saying so with Undo, and offers it no more", async () => {
    renderTimeline();
    await userEvent.click(rowActions("Gadget a"));
    expect(await menuItems()).toEqual(["Add to timeline", "Remove gadget"]);

    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Add to timeline" }),
    );

    expect(onTimeline()).toBe("a.0");
    expect(
      await screen.findByText("Added Gadget a to the timeline."),
    ).toBeTruthy();
    await userEvent.click(rowActions("Gadget a"));
    expect(await menuItems()).toEqual(["Remove gadget"]);
  });

  it("is set apart from the table's own items", async () => {
    renderTimeline({ table: { ...datedTable, showDetails: () => undefined } });
    await userEvent.click(rowActions("Gadget a"));
    const menu = await screen.findByRole("menu");
    expect(
      [
        ...menu.querySelectorAll('[role="menuitem"], .mantine-Menu-divider'),
      ].map((item) => item.textContent),
    ).toEqual(["", detailsItem, "", "Add to timeline", "", "Remove gadget"]);
  });

  it("takes the row off again with Undo, keeping any row added since", async () => {
    renderTimeline();
    await userEvent.click(rowActions("Gadget a"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Add to timeline" }),
    );
    const undo = within(
      (await screen.findByText("Added Gadget a to the timeline."))
        .parentElement as HTMLElement,
    ).getByRole("button", { name: "Undo" });
    await userEvent.click(rowActions("Gadget b"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Add to timeline" }),
    );

    await userEvent.click(undo);

    expect(onTimeline()).toBe("b.1");
  });
});

describe("the timeline in place of the table", () => {
  it("draws the rows on it, in place of the table", () => {
    renderTimeline({
      shows: true,
      initial: { ...emptyView, onTimeline: ["b.0"] },
    });
    expect(screen.queryByRole("grid")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Actions for Gadget b" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Actions for Gadget a" }),
    ).toBeNull();
  });

  it("draws the table while the page asks for the timeline but the table offers none", () => {
    renderTimeline({ shows: true, table: gadgetTable() });
    expect(screen.getByRole("grid", { name: "Gadgets" })).toBeTruthy();
  });

  it("while empty, offers to add every row shown", async () => {
    renderTimeline({ shows: true });
    expect(screen.getByText("No gadgets on the timeline yet")).toBeTruthy();

    await userEvent.click(
      screen.getByRole("button", { name: "Add all 2 gadgets" }),
    );

    expect(onTimeline()).toBe("a.0 b.1");
  });

  it("offers to add the one row shown by its count", () => {
    renderTimeline({ shows: true, gadgets: [dated("a", "2027-01-04")] });
    expect(screen.getByRole("button", { name: "Add 1 gadget" })).toBeTruthy();
  });

  it("says none match while the view leaves out the rows on it", () => {
    renderTimeline({
      shows: true,
      initial: { ...emptyView, search: "zzz", onTimeline: ["a.0"] },
    });
    expect(screen.getByText("No matching gadgets")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Add all/ })).toBeNull();
  });

  it("adds every row shown from the Views menu, while any is left to add", async () => {
    renderTimeline({
      shows: true,
      initial: { ...emptyView, onTimeline: ["b.0"] },
    });
    await userEvent.click(screen.getByRole("button", { name: /^Views/ }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Add all" }),
    );
    expect(onTimeline()).toBe("b.0 a.1");

    await userEvent.click(screen.getByRole("button", { name: /^Views/ }));
    expect(await menuItems()).not.toContain("Add all");
  });

  it("says so when the timeline's limit cuts Add all short", async () => {
    const full = Array.from({ length: 199 }, (_, at) => `x${String(at)}.0`);
    renderTimeline({
      shows: true,
      initial: { ...emptyView, onTimeline: full },
    });
    await userEvent.click(screen.getByRole("button", { name: /^Views/ }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Add all" }),
    );

    expect(
      await screen.findByText("Added 1 gadget. A timeline holds 200 at most."),
    ).toBeTruthy();
  });

  it("shows a row's details from its bar's menu", async () => {
    const shown: string[] = [];
    renderTimeline({
      shows: true,
      table: {
        ...datedTable,
        showDetails: (one) => {
          shown.push(one.id);
        },
      },
      initial: { ...emptyView, onTimeline: ["a.0"] },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Gadget a" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^Show details/ }),
    );
    expect(shown).toEqual(["a"]);
  });

  it("takes a row off from its bar's menu, saying nothing, and puts it back in its place with the keyboard's undo", async () => {
    renderTimeline({
      shows: true,
      initial: { ...emptyView, onTimeline: ["a.0", "b.1"] },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Gadget a" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove from timeline" }),
    );
    expect(onTimeline()).toBe("b.1");
    expect(screen.queryByText(/timeline\./)).toBeNull();

    // Undo in a field undoes its typing, not the row.
    await userEvent.type(screen.getByLabelText("Notes"), "Fictional");
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(onTimeline()).toBe("b.1");

    await userEvent.click(document.body);
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(() => {
      expect(onTimeline()).toBe("a.0 b.1");
    });

    // With nothing more taken off, the key is left to the page.
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(onTimeline()).toBe("a.0 b.1");
  });

  it("puts back no row once the view has changed otherwise since, such as by Clear view", async () => {
    renderTimeline({
      shows: true,
      initial: { ...emptyView, onTimeline: ["a.0", "b.1"] },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Gadget a" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove from timeline" }),
    );
    await userEvent.click(screen.getByRole("button", { name: /^Views/ }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Clear view" }),
    );
    expect(onTimeline()).toBe("");

    await userEvent.click(document.body);
    await userEvent.keyboard("{Control>}z{/Control}");

    expect(onTimeline()).toBe("");
  });
});

describe("Undo once the table is gone", () => {
  it("closes the notification and changes nothing", async () => {
    renderTimeline();
    await userEvent.click(rowActions("Gadget a"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Add to timeline" }),
    );
    const notice = await screen.findByText("Added Gadget a to the timeline.");
    const undo = within(notice.parentElement as HTMLElement).getByRole(
      "button",
      { name: "Undo" },
    );

    await userEvent.click(screen.getByRole("button", { name: "Leave" }));

    // Pressed as it closes, it does nothing.
    act(() => {
      undo.click();
    });
    expect(onTimeline()).toBe("a.0");
    await waitFor(() => {
      expect(screen.queryByText("Added Gadget a to the timeline.")).toBeNull();
    });
  });

  it("puts back no row taken off by the keyboard's undo, which would set the view of a table no longer there", async () => {
    // Given a row taken off the timeline
    renderTimeline({
      shows: true,
      initial: { ...emptyView, onTimeline: ["a.0", "b.1"] },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Gadget a" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove from timeline" }),
    );

    // When the table goes, then the keyboard's undo is pressed
    await userEvent.click(screen.getByRole("button", { name: "Leave" }));
    await userEvent.click(document.body);
    await userEvent.keyboard("{Control>}z{/Control}");

    // Then the view is left as it was
    expect(onTimeline()).toBe("b.1");
  });
});
