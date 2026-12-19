// SPDX-License-Identifier: Apache-2.0

// Tests for adding and changing a column on a page under Mine, with the server's responses
// simulated: the types and classes offered, what each change sends, and Undo.

import {
  type Calculation,
  type PrivateColumn,
  startingEffortConversions,
} from "@fathom/shared";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dueField,
  followUps,
  maker,
  pageAnswers,
  pageId,
  pagePath,
  row,
} from "./test-private-pages.ts";
import { featurePlan } from "./test-projects-page.tsx";
import { noStreams } from "./test-drafts-page.tsx";
import {
  changesSent,
  chooseIn,
  draftToDecide,
  renderApp,
  serverAnswers,
  teamSizeSettings,
  undoWithKeys,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const changeSetId = "40000000-0000-4000-8000-000000000001";
const undoAnswer = {
  [`POST /api/undo/${changeSetId}`]: () =>
    Response.json({ changeSetId: "40000000-0000-4000-8000-000000000002" }),
};
const before = followUps([row("r1", "Check offline conflicts")]);

const withColumns = (columns: PrivateColumn[]) => ({ ...before, columns });

const changedDue = (changes: Partial<PrivateColumn>) =>
  withColumns(
    before.columns.map((column) =>
      column.id === dueField ? { ...column, ...changes } : column,
    ),
  );

// Opens the page, where each change to its columns is answered with the page as it then is.
const openPage = async (
  saves: Record<string, ReturnType<typeof followUps>> = {},
  permissions: string[] = [],
  {
    start = before,
    answers = {},
  }: {
    start?: ReturnType<typeof followUps>;
    answers?: Record<string, () => Response>;
  } = {},
) => {
  let page = start;
  const fetch = serverAnswers({
    ...pageAnswers(start),
    ...answers,
    "GET /api/session": () =>
      Response.json({
        ...maker,
        permissions: [...maker.permissions, ...permissions],
      }),
    [`GET ${pagePath}`]: () => Response.json(page),
    ...Object.fromEntries(
      Object.entries(saves).map(([request, saved]) => [
        request,
        () => {
          page = saved;
          return Response.json({ page, changeSetId });
        },
      ]),
    ),
    ...undoAnswer,
  });
  renderApp(`/mine/${pageId}`);
  await screen.findByRole("grid", { name: "Follow-ups" });
  return fetch;
};

const newColumn = async () => {
  await userEvent.click(screen.getByRole("button", { name: "New column" }));
  return screen.findByRole("dialog", { name: "New column" });
};

const fromDueMenu = async (item: string) => {
  await userEvent.click(screen.getByRole("button", { name: /^Due column/u }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
};

describe("New column on a page under Mine", () => {
  it("offers Calculated date and duration, but no team size or end date without an Effort column", async () => {
    await openPage({}, ["configuration:view"]);
    const dialog = await newColumn();
    await userEvent.click(
      within(dialog).getByRole("combobox", { name: "Type" }),
    );
    const types = (await screen.findAllByRole("option")).map(
      ({ textContent }) => textContent,
    );
    expect(types).toEqual(
      expect.arrayContaining([
        "Duration",
        "Calculated date",
        "Calculated duration",
      ]),
    );
    expect(types).not.toContain("Calculated team size");
    expect(types).not.toContain("Calculated end date");
  });

  it("adds a Calculated date from the page's Due column, which its rows then show", async () => {
    // Given a row due Jan 4, 2027, and New column as a Calculated date
    const calculation: Calculation = {
      start: { column: dueField },
      add: { length: { amount: 2, unit: "wk" } },
    };
    const dated = followUps([
      row("r1", "Check offline conflicts", "2027-01-04"),
    ]);
    let page = dated;
    const fetch = serverAnswers({
      ...pageAnswers(dated),
      [`GET ${pagePath}`]: () => Response.json(page),
      [`POST ${pagePath}/columns`]: () => {
        page = {
          ...dated,
          columns: [
            ...dated.columns,
            {
              id: "follow-up",
              name: "Follow up",
              type: "calculated_date",
              listId: null,
              visibility: "general",
              multiple: false,
              calculation,
            },
          ],
        };
        return Response.json({ page, changeSetId });
      },
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    const dialog = await newColumn();
    await userEvent.type(within(dialog).getByLabelText("Name"), "Follow up");
    await chooseIn(dialog, "Type", "Calculated date");

    // When it starts from Due, adds two weeks, and is added
    await chooseIn(dialog, "Start", "Due");
    await chooseIn(dialog, "Add", "A fixed duration");
    await userEvent.type(within(dialog).getByLabelText("Duration"), "2 wk");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );

    // Then it asks for the calculation, and the row shows the end of two weeks from its Due
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([
        [
          `${pagePath}/columns`,
          expect.objectContaining({ type: "calculated_date", calculation }),
        ],
      ]);
    });
    expect(
      await within(screen.getByRole("grid")).findByText("Jan 17, 2027"),
    ).toBeDefined();
  });

  it("offers a lookup only the linked table's live columns, as a page shows nothing drafted", async () => {
    const added = (id: string, name: string, more = {}) => ({
      id,
      keyNumber: 1,
      name,
      type: "number" as const,
      listId: null,
      visibility: "general" as const,
      multiple: false,
      required: false,
      ...more,
    });
    const budget = added("10000000-0000-4000-8000-0000000000e1", "Budget");
    const drafted = added("10000000-0000-4000-8000-0000000000e2", "Reach", {
      draft: { ...draftToDecide, action: "created", changed: [], live: {} },
    });
    const feature: PrivateColumn = {
      id: "10000000-0000-4000-8000-0000000000e3",
      name: "Feature",
      type: "record",
      listId: null,
      visibility: "general",
      multiple: false,
      linkedTable: "features",
    };
    serverAnswers({
      ...pageAnswers(withColumns([...before.columns, feature])),
      "GET /api/projects": () =>
        Response.json(
          featurePlan({
            featureColumns: {
              fields: [budget, drafted],
              order: ["name", budget.id, drafted.id],
              lists: [],
            },
          }),
        ),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    const dialog = await newColumn();
    await chooseIn(dialog, "Type", "Lookup");
    await userEvent.click(
      within(dialog).getByRole("combobox", { name: "Shows" }),
    );
    const shown = (await screen.findAllByRole("option")).map(
      ({ textContent }) => textContent,
    );
    expect(shown).toContain("Budget");
    expect(shown).not.toContain("Reach");
  });

  it("adds the column at once, and Cmd+Z takes it away", async () => {
    // Given New column, named, as a Duration
    const fetch = await openPage({
      [`POST ${pagePath}/columns`]: withColumns([
        ...before.columns,
        {
          id: "length",
          name: "Length",
          type: "duration",
          listId: null,
          visibility: "general",
          multiple: false,
          unit: "wk",
        },
      ]),
    });
    const dialog = await newColumn();
    await userEvent.type(within(dialog).getByLabelText("Name"), "Length");
    await chooseIn(dialog, "Type", "Duration");

    // When it's added
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );

    // Then the page shows it
    expect(
      await screen.findByRole("button", { name: /^Length column/u }),
    ).toBeDefined();
    expect(changesSent(fetch)).toEqual([
      [
        `${pagePath}/columns`,
        expect.objectContaining({ name: "Length", type: "duration" }),
      ],
    ]);

    // And Cmd+Z undoes it
    await undoWithKeys(fetch);
  });

  it("offers no class to a role that can't classify data", async () => {
    await openPage();
    const dialog = await newColumn();
    expect(within(dialog).queryByRole("radiogroup")).toBeNull();
  });

  it("turns off a class the role doesn't see", async () => {
    await openPage({}, ["data:classify", "personal:view"]);
    const dialog = await newColumn();
    const offered = (name: RegExp) =>
      !within(dialog).getByRole<HTMLInputElement>("radio", { name }).disabled;
    expect(offered(/^General/u)).toBe(true);
    expect(offered(/^Personal/u)).toBe(true);
    expect(offered(/^Confidential/u)).toBe(false);
  });
});

describe("a column's menu on a page under Mine", () => {
  it("starts with sorting, as a page's columns have no link to copy", async () => {
    await openPage();
    await userEvent.click(screen.getByRole("button", { name: /^Due column/u }));
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).queryByRole("menuitem", { name: "Copy link" }),
    ).toBeNull();
  });

  it("renames the column", async () => {
    const fetch = await openPage({
      [`PUT ${pagePath}/columns/${dueField}`]: changedDue({ name: "Needed" }),
    });
    await fromDueMenu("Edit column…");
    const dialog = await screen.findByRole("dialog", { name: "Edit column" });
    const name = within(dialog).getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Needed");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(
      await screen.findByRole("button", { name: /^Needed column/u }),
    ).toBeDefined();
    expect(changesSent(fetch)).toEqual([
      [
        `${pagePath}/columns/${dueField}`,
        expect.objectContaining({ name: "Needed", type: "date" }),
      ],
    ]);
  });

  it("asks before removing the column from its dialog", async () => {
    const fetch = await openPage({
      [`DELETE ${pagePath}/columns/${dueField}`]: withColumns(
        before.columns.slice(0, 1),
      ),
    });
    await fromDueMenu("Edit column…");
    await userEvent.click(
      await screen.findByRole("button", { name: "Remove column…" }),
    );
    const question = await screen.findByRole("dialog", {
      name: "Remove the Due column?",
    });
    expect(changesSent(fetch)).toEqual([]);
    await userEvent.click(
      within(question).getByRole("button", { name: "Remove" }),
    );
    expect(await screen.findByText("Removed the Due column.")).toBeDefined();
  });

  it("offers no removal in the dialog of the column naming each row", async () => {
    await openPage();
    await userEvent.click(
      screen.getByRole("button", { name: /^Name column/u }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit column…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Edit column" });
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDefined();
    expect(
      within(dialog).queryByRole("button", { name: "Remove column…" }),
    ).toBeNull();
  });

  it("offers no removal of the column naming each row in place of one the role doesn't see", async () => {
    const shown = {
      ...before,
      firstFieldId: null,
      columns: before.columns.slice(1),
    };
    serverAnswers(pageAnswers(shown));
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    await fromDueMenu("Edit column…");
    const dialog = await screen.findByRole("dialog", { name: "Edit column" });
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDefined();
    expect(
      within(dialog).queryByRole("button", { name: "Remove column…" }),
    ).toBeNull();
  });

  it("moves the column to another class, which Cmd+Z undoes", async () => {
    const fetch = await openPage(
      {
        [`PUT ${pagePath}/columns/${dueField}`]: changedDue({
          visibility: "personal",
        }),
      },
      ["data:classify", "personal:view"],
    );
    await fromDueMenu("Change class…");
    const dialog = await screen.findByRole("dialog", {
      name: "Change class of Due",
    });
    await userEvent.click(
      within(dialog).getByRole("radio", { name: "Personal" }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Change" }),
    );
    await waitFor(() => {
      expect(changesSent(fetch)).toEqual([
        [
          `${pagePath}/columns/${dueField}`,
          {
            name: "Due",
            type: "date",
            visibility: "personal",
            multiple: false,
            required: false,
          },
        ],
      ]);
    });
    await undoWithKeys(fetch);
  });

  it("offers no change of class to a role that can't classify data", async () => {
    await openPage();
    await userEvent.click(screen.getByRole("button", { name: /^Due column/u }));
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).queryByRole("menuitem", { name: "Change class…" }),
    ).toBeNull();
  });
});

const kickOffField = "30000000-0000-4000-8000-000000000003";
const estimateField = "30000000-0000-4000-8000-000000000004";
const general = {
  listId: null,
  visibility: "general",
  multiple: false,
} as const;

// The page with a Kick-off date and an Estimate, and the columns given after them.
const planned = (more: PrivateColumn[] = [], rows = before.rows) => ({
  ...withColumns([
    ...before.columns,
    { id: kickOffField, name: "Kick-off", type: "date", ...general },
    { id: estimateField, name: "Estimate", type: "effort", ...general },
    ...more,
  ]),
  rows,
});

// The planning settings, as the plan's choices carry them to a reader who sees them: 6.4 h a
// working day, with no buffer.
const teamAnswers = {
  "GET /api/projects/choices": () =>
    Response.json({
      owners: [],
      statuses: [],
      featureStatuses: [],
      priorities: [],
      sizes: [],
      risks: [],
      featureTeams: [],
      teamSize: { ...teamSizeSettings, bufferPercent: 0 },
    }),
  "GET /api/release-streams": noStreams,
  "GET /api/effort-conversions": () => Response.json(startingEffortConversions),
};

// A team size from Kick-off to Due with the Estimate.
const team: PrivateColumn = {
  id: "30000000-0000-4000-8000-000000000005",
  name: "Team",
  type: "calculated_team_size",
  ...general,
  calculation: {
    start: { column: kickOffField },
    end: { column: dueField },
    effort: { column: estimateField },
  },
};

const readsChoices = (fetch: ReturnType<typeof serverAnswers>) =>
  fetch.mock.calls.some(([url]) => url.endsWith("/api/projects/choices"));

describe("a team size or end date on a page under Mine", () => {
  it("is offered once the page has an Effort column, to a role that sees the planning settings", async () => {
    // Given a page with an Effort column, opened by a role that sees the planning settings
    await openPage({}, ["configuration:view"], {
      start: planned(),
      answers: teamAnswers,
    });

    // When New column's types are listed
    const dialog = await newColumn();
    await userEvent.click(
      within(dialog).getByRole("combobox", { name: "Type" }),
    );
    const types = (await screen.findAllByRole("option")).map(
      ({ textContent }) => textContent,
    );

    // Then a team size and an end date are among them
    expect(types).toEqual(
      expect.arrayContaining(["Calculated team size", "Calculated end date"]),
    );
  });

  it("shows a team size worked out with the planning settings", async () => {
    // Given 128 h from Mon Jan 4 to Fri Jan 15, 2027: ten working days of 6.4 h each
    const sized = {
      ...row("r1", "Check offline conflicts", "2027-01-15"),
      efforts: { [estimateField]: 128 },
    };
    sized.days = { ...sized.days, [kickOffField]: "2027-01-04" };

    // When the page is opened by a role that sees the planning settings
    await openPage({}, ["configuration:view"], {
      start: planned([team], [sized]),
      answers: teamAnswers,
    });

    // Then the row needs 2 people
    expect(
      await within(screen.getByRole("grid")).findByRole("gridcell", {
        name: "2",
      }),
    ).toBeDefined();
  });

  it("keeps the table drawn while a page's first team size waits for the planning settings", async () => {
    // Given a page with an Effort column whose planning settings take a while to read
    const fetch = await openPage(
      { [`POST ${pagePath}/columns`]: planned([team]) },
      ["configuration:view"],
      {
        start: planned(),
        answers: {
          ...teamAnswers,
          "GET /api/projects/choices": () =>
            new Promise<Response>(() => {}) as unknown as Response,
        },
      },
    );

    // When a team size is added
    const dialog = await newColumn();
    await userEvent.type(within(dialog).getByLabelText("Name"), "Team");
    await chooseIn(dialog, "Type", "Calculated team size");
    await chooseIn(dialog, "Start", "Kick-off");
    await chooseIn(dialog, "End", "Due");
    await chooseIn(dialog, "Effort", "Estimate");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );

    // Then the table stays, waiting for nothing, while the settings are read
    await waitFor(() => {
      expect(readsChoices(fetch)).toBe(true);
    });
    expect(screen.getByRole("grid", { name: "Follow-ups" })).toBeDefined();
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
  });

  it("says the page couldn't load when the planning settings fail to be read, reading them again on Try again", async () => {
    // Given a page with a team size, whose planning settings fail to be read at first
    let failing = true;
    serverAnswers({
      ...pageAnswers(planned([team])),
      ...teamAnswers,
      "GET /api/session": () =>
        Response.json({
          ...maker,
          permissions: [...maker.permissions, "configuration:view"],
        }),
      "GET /api/projects/choices": () =>
        failing
          ? Response.json({ worded: true, error: "Down" }, { status: 500 })
          : teamAnswers["GET /api/projects/choices"](),
    });

    // When it is opened, then read again
    renderApp(`/mine/${pageId}`);
    expect(await screen.findByText(/could not load the page/u)).toBeDefined();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    // Then the page shows its team size
    await screen.findByRole("grid", { name: "Follow-ups" });
    expect(screen.getByRole("columnheader", { name: /^Team/u })).toBeDefined();
  });

  it("shows no team size to a role refused the plan's choices", async () => {
    // Given a page with a team size, opened by a role refused the plan's choices
    await openPage({}, [], {
      start: planned([team]),
      answers: {
        ...teamAnswers,
        "GET /api/projects/choices": () =>
          Response.json({ worded: true, error: "No" }, { status: 403 }),
      },
    });

    // Then the page shows without it
    expect(screen.queryByRole("columnheader", { name: /^Team/u })).toBeNull();
  });

  it("reads no planning settings for a page with no team size or end date", async () => {
    const fetch = await openPage({}, ["configuration:view"], {
      start: planned(),
      answers: teamAnswers,
    });
    expect(readsChoices(fetch)).toBe(false);
  });
});
