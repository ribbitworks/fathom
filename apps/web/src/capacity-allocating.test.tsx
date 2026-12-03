// SPDX-License-Identifier: Apache-2.0

// Tests for allocating from Capacity's Allocations, with the server's responses simulated, and for
// the rows it draws again.

import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { grid, openAllocations, seesAllocations } from "./test-capacity.tsx";
import { noStreams } from "./test-drafts-page.tsx";
import {
  activity,
  choices,
  feature,
  plan,
  rowMenu,
  withRelease,
} from "./test-projects-page.tsx";
import { recordsRedrawn } from "./test-redrawn-rows.ts";
import { bodyOf, detailValue, gridNow, recordCell } from "./test-support.tsx";

vi.mock("./grid-row.tsx", async (actual) =>
  (await import("./test-redrawn-rows.ts")).countingRows(await actual()),
);

const offlineSync = {
  ...feature("Offline Sync", null),
  id: crypto.randomUUID(),
};
const allocates = [...seesAllocations, "allocations:edit", "plan:view"];

// An activity of the fictional release, which its list names under it.
const hardening = activity({
  id: crypto.randomUUID(),
  name: "Hardening",
  releaseId: "30000000-0000-4000-8000-000000000001",
});

const workAnswers = {
  "GET /api/projects": () =>
    Response.json(plan({ features: [offlineSync], activities: [hardening] })),
  "GET /api/projects/choices": choices,
  "GET /api/release-streams": noStreams,
  // The count of unpublished changes the top bar reads once a draft is made.
  "GET /api/unpublished": () => Response.json({ changes: [] }),
  // The view kept a second after it changes, in a test that waits that long.
  "PUT /api/last-views/capacity": () => new Response(null, { status: 204 }),
};

const open = (
  saved: () => Response = () =>
    Response.json({ changeSetId: crypto.randomUUID() }),
) =>
  openAllocations("", {
    permissions: allocates,
    more: { ...workAnswers, "POST /api/allocations/changes": saved },
  });

// The row of a name, the drafted one where a draft adds a Live row under it.
const rowOf = (name: string) =>
  screen.getAllByText(name)[0]?.closest("tr") as HTMLElement;

async function chooseWork(region: HTMLElement) {
  const [work] = within(region).getAllByLabelText("Work");
  await userEvent.click(work as HTMLElement);
  await userEvent.click(
    await screen.findByRole("option", { name: /Offline Sync/u }),
  );
}

async function openNew(name: string) {
  await grid();
  const [more] = within(rowOf(name)).getAllByRole("button", {
    name: `Actions for ${name}`,
  });
  await userEvent.click(more as HTMLElement);
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "New allocation" }),
  );
  return screen.findByRole("region", { name: "New allocation" });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("New allocation from a row's menu", () => {
  it("isn't offered to a role that doesn't allocate", async () => {
    openAllocations("", { more: workAnswers });
    await grid();
    expect(
      within(rowOf("Casey Fictional")).queryByRole("button", {
        name: "Actions for Casey Fictional",
      }),
    ).toBeNull();
  });

  it("reads none of the work to allocate to for a role that doesn't allocate", async () => {
    openAllocations("", { more: workAnswers });
    await grid();
    const asked = vi
      .mocked(fetch)
      .mock.calls.flatMap(([url]) => (typeof url === "string" ? [url] : []))
      .filter((url) => Object.keys(workAnswers).includes(`GET ${url}`));
    expect(asked).toEqual([]);
  });

  it("says under Work when the work to allocate to couldn't be read", async () => {
    openAllocations("", {
      permissions: allocates,
      more: {
        ...workAnswers,
        "GET /api/projects": () =>
          Response.json({ error: "Fictional failure" }, { status: 500 }),
      },
    });
    const form = within(await openNew("Casey Fictional"));
    expect(
      await form.findByText(
        "Fathom could not load the features and activities.",
      ),
    ).toBeDefined();
  });

  it("opens for the row's person from the current month, and saves the work chosen as a draft", async () => {
    // Given a role that allocates, in New allocation for Casey
    open();
    const form = within(await openNew("Casey Fictional"));
    expect(
      detailValue(
        "Person",
        screen.getByRole("region", { name: "New allocation" }),
      ),
    ).toBe("Casey Fictional");
    expect(form.getByLabelText<HTMLInputElement>("From").value).toBe(
      gridNow.slice(0, 7),
    );

    // When Offline Sync is chosen at 50% until May 2027, and added
    await userEvent.click(form.getByLabelText("Work"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Offline Sync" }),
    );
    await userEvent.click(form.getByText("50%"));
    await userEvent.type(form.getByLabelText("To (optional)"), "202705");
    await userEvent.click(form.getByRole("button", { name: "Add" }));

    // Then the change is sent, and the form closes once saved
    await waitFor(() => {
      expect(
        bodyOf(vi.mocked(fetch), "POST", "/api/allocations/changes"),
      ).toEqual([
        {
          personId: "p-casey",
          featureId: offlineSync.id,
          percentage: 50,
          from: gridNow.slice(0, 7),
          to: "2027-05",
        },
      ]);
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "New allocation" }),
      ).toBeNull();
    });
  });

  it("starts a planned hire's from the month it's expected, and names the hire", async () => {
    open();
    const form = within(await openNew("Payments tester"));
    expect(form.getByLabelText<HTMLInputElement>("From").value).toBe("2027-04");
  });

  it("shows the server's refusal of a month under From, keeping the form", async () => {
    open(() =>
      Response.json(
        {
          error: "Casey Fictional starts in Apr 2027",
          field: "from",
        },
        { status: 400 },
      ),
    );
    const form = within(await openNew("Casey Fictional"));
    await userEvent.click(form.getByLabelText("Work"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Offline Sync" }),
    );
    await userEvent.click(form.getByRole("button", { name: "Add" }));
    expect(
      await form.findByText("Casey Fictional starts in Apr 2027"),
    ).toBeDefined();
  });

  it("shows the server's refusal of a last month under To", async () => {
    open(() =>
      Response.json(
        {
          error: "Casey Fictional leaves in Apr 2027",
          field: "to",
        },
        { status: 400 },
      ),
    );
    const region = await openNew("Casey Fictional");
    const form = within(region);
    await chooseWork(region);
    await userEvent.type(form.getByLabelText("To (optional)"), "202706");
    await userEvent.click(form.getByRole("button", { name: "Add" }));
    expect(
      await form.findByText("Casey Fictional leaves in Apr 2027"),
    ).toBeDefined();
    expect(document.activeElement).toBe(form.getByLabelText("To (optional)"));
  });

  it("asks before discarding work chosen, and keeps the form on Keep adding", async () => {
    open();
    const region = await openNew("Casey Fictional");
    const form = within(region);
    await chooseWork(region);
    await userEvent.click(form.getByRole("button", { name: "Cancel" }));
    const question = await screen.findByRole("dialog", {
      name: "Discard the new allocation?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Keep adding" }),
    );
    expect(
      screen.getByRole("region", { name: "New allocation" }),
    ).toBeDefined();
    await userEvent.click(form.getByRole("button", { name: "Cancel" }));
    await userEvent.click(
      within(
        await screen.findByRole("dialog", {
          name: "Discard the new allocation?",
        }),
      ).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "New allocation" }),
      ).toBeNull();
    });
  });

  it("closes at once with nothing entered", async () => {
    open();
    const form = within(await openNew("Casey Fictional"));
    await userEvent.click(form.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "New allocation" }),
      ).toBeNull();
    });
  });

  it("finds work by what's under its name, such as an activity's release, and nothing for other words", async () => {
    openAllocations("", {
      permissions: allocates,
      more: {
        ...workAnswers,
        "GET /api/release-streams": withRelease["GET /api/release-streams"],
      },
    });
    const form = within(await openNew("Casey Fictional"));
    const [work] = form.getAllByLabelText("Work");
    await userEvent.type(work as HTMLElement, "Fictional Release");
    expect(
      (await screen.findAllByRole("option")).map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(["HardeningFictional Release"]);
    await userEvent.clear(work as HTMLElement);
    await userEvent.type(work as HTMLElement, "Nowhere");
    await waitFor(() => {
      expect(screen.queryAllByRole("option")).toEqual([]);
    });
  });

  it("says a refusal of the work in a notification, keeping the form", async () => {
    open(() =>
      Response.json(
        { error: "This feature is waiting for approval" },
        { status: 400 },
      ),
    );
    const region = await openNew("Casey Fictional");
    await chooseWork(region);
    await userEvent.click(within(region).getByRole("button", { name: "Add" }));
    expect(
      await screen.findByText("This feature is waiting for approval"),
    ).toBeDefined();
    expect(
      within(region).queryByText("This feature is waiting for approval"),
    ).toBeNull();
  });
});

describe("New allocation from a month's cell", () => {
  it("draws one pencil, in the cell pointed at, which opens from that month, once for a double click", async () => {
    // Given Casey's June 2027 cell, pointed at
    open();
    await grid();
    await userEvent.hover(recordCell("p-casey", "2027-06") as HTMLElement);

    // Then its pencil is the only one
    const pencils = screen.getAllByRole("button", {
      name: /^New allocation for /u,
    });
    expect(pencils.map((pencil) => pencil.getAttribute("aria-label"))).toEqual([
      "New allocation for Casey Fictional from Jun 2027",
    ]);

    // And none once the pointer leaves the grid
    await userEvent.unhover(await grid());
    expect(
      screen.queryByRole("button", { name: /^New allocation for /u }),
    ).toBeNull();
    await userEvent.hover(recordCell("p-casey", "2027-06") as HTMLElement);
    pencils[0] = screen.getByRole("button", {
      name: "New allocation for Casey Fictional from Jun 2027",
    });

    // And a double click on it opens New allocation from June
    await userEvent.dblClick(pencils[0]);
    const form = within(
      await screen.findByRole("region", { name: "New allocation" }),
    );
    expect(form.getByLabelText<HTMLInputElement>("From").value).toBe("2027-06");
  });

  it("draws the pencil in the cell with focus while none is pointed at, until focus leaves the grid", async () => {
    open();
    await grid();
    act(() => {
      (recordCell("p-casey", "2027-05") as HTMLElement).focus();
    });
    expect(
      await within(rowOf("Casey Fictional")).findByRole("button", {
        name: "New allocation for Casey Fictional from May 2027",
      }),
    ).toBeDefined();
    act(() => {
      (recordCell("p-casey", "2027-05") as HTMLElement).blur();
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: /^New allocation for /u }),
      ).toBeNull();
    });
  });

  it("opens from Enter on the cell, but not from typing in it, and puts focus back on it", async () => {
    open();
    await grid();
    const cell = recordCell("p-casey", "2027-05") as HTMLElement;
    act(() => {
      cell.focus();
    });
    await userEvent.keyboard("5");
    expect(screen.queryByRole("region", { name: "New allocation" })).toBeNull();
    await userEvent.keyboard("{Enter}");
    const form = within(
      await screen.findByRole("region", { name: "New allocation" }),
    );
    expect(form.getByLabelText<HTMLInputElement>("From").value).toBe("2027-05");
    await userEvent.click(form.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell("p-casey", "2027-05"));
    });
  });

  it("opens from F2, but not from Space, on a cell of a row that can't be changed", async () => {
    // Given Casey's May 2027 cell, with focus
    open();
    await grid();
    act(() => {
      (recordCell("p-casey", "2027-05") as HTMLElement).focus();
    });

    // When Space, then F2, is pressed
    await userEvent.keyboard(" ");
    const opened = screen.queryByRole("region", { name: "New allocation" });
    await userEvent.keyboard("{F2}");

    // Then only F2 opens New allocation from that month
    expect(opened).toBeNull();
    expect(
      within(
        await screen.findByRole("region", { name: "New allocation" }),
      ).getByLabelText<HTMLInputElement>("From").value,
    ).toBe("2027-05");
  });

  it("offers no pencil in a planned hire's months before it's expected, nor opens from Enter there", async () => {
    open();
    await grid();
    act(() => {
      (recordCell("h-tester", "2027-03") as HTMLElement).focus();
    });
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByRole("region", { name: "New allocation" })).toBeNull();
    const hire = within(rowOf("Payments tester"));
    await userEvent.hover(recordCell("h-tester", "2027-03") as HTMLElement);
    expect(
      hire.queryByRole("button", { name: /^New allocation for /u }),
    ).toBeNull();
    await userEvent.hover(recordCell("h-tester", "2027-04") as HTMLElement);
    expect(
      hire.getByRole("button", {
        name: "New allocation for Payments tester from Apr 2027",
      }),
    ).toBeDefined();
  });
});

describe("Allocations drawn before the work to allocate to is read", () => {
  it("draws the grid, each row's ⋯ included, before the work and the unpublished changes are read, and fills in Work once the work is", async () => {
    // Given the work to allocate to and the unpublished changes not yet answered
    let answerWork: () => void = () => undefined;
    const workRead = new Promise<void>((resolve) => {
      answerWork = resolve;
    });
    const later = (answer: () => Response) => async () => {
      await workRead;
      return answer();
    };
    openAllocations("", {
      permissions: allocates,
      more: {
        "GET /api/projects": later(workAnswers["GET /api/projects"]),
        "GET /api/projects/choices": later(choices),
        "GET /api/release-streams": later(noStreams),
        "GET /api/unpublished": () => new Promise<Response>(() => undefined),
      },
    });

    // When New allocation is opened from a row's ⋯ on the grid
    const form = within(await openNew("Casey Fictional"));

    // Then Work shows loading, and offers the work once it's read
    expect(form.getByRole("status", { name: "Loading" })).toBeDefined();
    answerWork();
    await userEvent.click(await form.findByRole("combobox", { name: "Work" }));
    expect(
      await screen.findByRole("option", { name: "Offline Sync" }),
    ).toBeDefined();
    expect(form.queryByRole("status", { name: "Loading" })).toBeNull();
  });
});

describe("Allocations' rows", () => {
  it("are not drawn again as an allocation's details open and close", async () => {
    // Given Allocations, with Casey on Checkout
    open();
    const [line] = await screen.findAllByRole("button", {
      name: "Show details of Checkout",
    });

    // When the allocation's details open, then close
    const redrawn = await recordsRedrawn(async () => {
      await userEvent.click(line as HTMLElement);
      const details = await screen.findByRole("region", {
        name: "Casey Fictional: Checkout",
      });
      await userEvent.click(
        within(details).getByRole("button", { name: /^Close/u }),
      );
      await waitFor(() => {
        expect(details.isConnected).toBe(false);
      });
    });

    // Then no row is drawn again, since none marks the details open
    expect(redrawn).toEqual([]);
  });

  it("are drawn again only where a menu opens", async () => {
    open();
    await grid();
    expect(await recordsRedrawn(() => rowMenu("Casey Fictional"))).toEqual([
      "p-casey",
    ]);
  });
});
