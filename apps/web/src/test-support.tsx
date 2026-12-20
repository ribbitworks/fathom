// SPDX-License-Identifier: Apache-2.0

// Helpers for the front-end tests: a simulated server and the changes sent to it, a fictional
// signed-in user, fictional records, and Fathom's front end started on a page of the test's
// choosing. The gadgets for the shared table's own tests are in test-gadgets.tsx.

import type {
  Choice,
  Feature,
  TeamSizeSettings,
  ColumnTable,
  Field,
  FileRef,
  ValuedDraft,
  List,
  RecordDraft,
  TeamMonths,
} from "@fathom/shared";
import {
  defaultClasses,
  defaultPasswordSettings,
  monthsBetween,
  noColumnValues,
} from "@fathom/shared";
import { mergeThemeOverrides } from "@mantine/core";
import type { DraftLike } from "./draft-marks.ts";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import { App } from "./app.tsx";
import { columnWidthVariable } from "./column-widths.ts";
import { recordCellSelector } from "./grid-row.tsx";
import { lastViewsPath } from "./last-views.ts";
import type { TableChoices } from "./projects.ts";
import type { GridRecord, RecordActions } from "./record-table.ts";
import { theme } from "./theme.ts";
import { refusal } from "./test-refusal.ts";

type Answer = Response | Promise<Response>;

// Simulates the server: each request is answered by the first matching answer, given the request,
// and recorded.
export function serverAnswers(
  answers: Record<string, (init?: RequestInit) => Answer>,
) {
  const byRequest = new Map(Object.entries(answers));
  const fetch = vi.fn((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    const answer = byRequest.get(key);
    if (answer === undefined) throw new Error(`No answer for ${key}`);
    return Promise.resolve(answer(init));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// Any stand-in for fetch whose calls are recorded, the server's simulation or the global one mocked.
type MockedFetch = {
  mock: {
    calls: readonly (readonly [unknown, (RequestInit | undefined)?])[];
  };
};

// The bodies of the requests sent with a method to an address, in order.
export function bodyOf(
  fetch: MockedFetch,
  method: string,
  url: string,
): unknown[] {
  return fetch.mock.calls
    .filter(([called, init]) => called === url && init?.method === method)
    .map(([, init]) => JSON.parse(init?.body as string) as unknown);
}

// The change sets the page asked the server to undo, in order.
export function undone(fetch: ReturnType<typeof serverAnswers>): string[] {
  return fetch.mock.calls
    .filter(
      ([url, init]) => url.startsWith("/api/undo/") && init?.method === "POST",
    )
    .map(([url]) => url.slice("/api/undo/".length));
}

// How many times the app asked for an address, by any method or by the one given, a fetch given
// none being a read.
export const timesAsked = (fetch: MockedFetch, url: string, method?: string) =>
  fetch.mock.calls.filter(
    ([called, init]) =>
      called === url &&
      (method === undefined || (init?.method ?? "GET") === method),
  ).length;

// How many times an address was read.
export const readsOf = (fetch: ReturnType<typeof serverAnswers>, url: string) =>
  timesAsked(fetch, url, "GET");

// The view a page with saved views keeps, which it sends on its own a second after its view
// settles, so it can land in any test that runs past that.
const lastViewSaves = `${lastViewsPath}/`;

// The changes a page sent, as each one's address and body, in order: those with the method given,
// or every one but a read, leaving out the view the page keeps.
export function changesSent(
  fetch: ReturnType<typeof serverAnswers>,
  method?: string,
): [string, unknown][] {
  return fetch.mock.calls.flatMap(([url, init]): [string, unknown][] => {
    const sentWith = init?.method;
    if (
      sentWith === undefined ||
      sentWith === "GET" ||
      (method !== undefined && sentWith !== method) ||
      (sentWith === "PUT" && url.startsWith(lastViewSaves))
    )
      return [];
    const body = init?.body;
    return [
      [
        url,
        body === undefined || body === null
          ? undefined
          : (JSON.parse(body as string) as unknown),
      ],
    ];
  });
}

// A draft waiting for approval, and one rejected with a reason, for tests of draft marks.
export const waitingDraft: DraftLike = { action: "changed", state: "waiting" };
export const rejectedDraft: DraftLike = {
  action: "changed",
  state: "rejected",
  reason: "Fictional reason.",
};

export const fictionalUser = {
  user: {
    id: "10000000-0000-4000-8000-000000000001",
    keyNumber: 1,
    name: "Fictional Person",
    email: "person@example.test",
  },
  role: {
    id: "00000000-0000-4000-8000-0000000000a1",
    key: "team-member",
    name: "Team Member",
    description: "Sees the plan, including everyone's work assignments.",
  },
  roles: [{ id: "00000000-0000-4000-8000-0000000000a1", name: "Team Member" }],
  defaultRoleId: "00000000-0000-4000-8000-0000000000a1",
  permissions: ["plan:view", "features:view"],
  mustChangePassword: false,
  settings: {
    timeZone: "America/Vancouver",
    passwords: defaultPasswordSettings,
    dataClasses: defaultClasses,
    workingDays: [0, 1, 2, 3, 4],
  },
};
export const signedIn = () => Response.json(fictionalUser);
export const signedOut = () => refusal(401, "Unauthorized", { worded: false });
// The sidebar of Fathom's sections, holding a link to each page the role opens.
export const sidebar = () =>
  screen.getByRole("navigation", { name: "Sections" });
export const findSidebar = () =>
  screen.findByRole("navigation", { name: "Sections" });

// The Overview's greeting, at any time of day, which shows a signed-in page has loaded.
export const overviewGreeting = /^Good (?:morning|afternoon|evening), /u;

// A list's choice, named by its ID.
export const fictionalChoice = (id: string): Choice => ({
  id,
  label: `Fictional ${id}`,
  description: "",
  retired: false,
});

export function renderApp(path: string) {
  // Failed requests are not retried, so each test sees the server's first answer.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const history = createMemoryHistory({ initialEntries: [path] });
  render(<App queryClient={queryClient} history={history} theme={testTheme} />);
  return history;
}

// Makes every matchMedia query match, which the components' narrow-screen checks read; the
// simulated browser's own styles still see a window 1024 pixels wide.
export function onNarrowScreen() {
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: true,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
}

// Mantine's hiddenFrom rule hides this button at the simulated browser's fixed 1024 pixels, and a
// hidden element has no accessible name, so it is found by its label; no test can tell whether a
// narrow screen shows it.
export const sectionsButton = () => screen.findByLabelText("Show sections");

// The choices in an open menu under a group's label, such as Group by's.
export const choicesUnder = async (group: string) =>
  within(await screen.findByRole("group", { name: group }));

export const choiceUnder = async (group: string, choice: string) =>
  (await choicesUnder(group)).getByRole("menuitem", { name: choice });

// A record's cell in a column of the shared table, in the record's first row.
export const recordCell = (id: string, columnKey: string) =>
  document.querySelector<HTMLElement>(recordCellSelector(id, columnKey)) ??
  undefined;

// The cell of a record's name, in a table whose records have details: the one saying the least besides
// the name, so a longer name holding it isn't taken for it.
export const nameCell = (name: string): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>("[data-names-details]")]
    .filter(({ textContent }) => textContent.includes(name))
    .sort((a, b) => a.textContent.length - b.textContent.length)[0];

export const findNameCell = (name: string): Promise<HTMLElement> =>
  waitFor(() => {
    const found = nameCell(name);
    if (found === undefined) throw new Error(`No name cell says ${name}`);
    return found;
  });

// Opens a record's details from its name, once it's drawn, with focus on their title.
export async function openDetailsOf(name: string) {
  const cell = await findNameCell(name);
  act(() => {
    cell.focus();
  });
  await userEvent.keyboard("{Control>}{Enter}{/Control}");
}

// The two ways a key pressed while composing a word arrives: marked as composing, or, as Safari
// sends the Enter that accepts the word, marked only by the old key code 229.
export const composingKeys = [
  ["while composing", { isComposing: true }],
  ["as Safari sends it to end composing", { keyCode: 229 }],
] as const;

export type ComposingMark = (typeof composingKeys)[number][1];

// The simulated browser has no layout, so everything seems off screen, and a tooltip or menu would
// hide itself once placed, sometimes before the test looked.
export const testTheme = mergeThemeOverrides(theme, {
  components: {
    Tooltip: { defaultProps: { hideDetached: false } },
    Popover: { defaultProps: { hideDetached: false } },
  },
});

// A row of a details panel by its label, which may be a link showing the records it lists on their
// own page; none where the panel has no such row.
export const queryDetailRow = (
  label: string,
  container: HTMLElement = document.body,
): HTMLElement | null =>
  within(container)
    .queryByText(label, { selector: "dt, dt > button" })
    ?.closest("dt")?.parentElement ?? null;

// A row of a details panel, by its label, within the panel given or the whole page.
export const detailRow = (
  label: string,
  container: HTMLElement = document.body,
): HTMLElement => {
  const row = queryDetailRow(label, container);
  if (row === null) throw new Error(`No details row ${label}`);
  return row;
};

// What a row of a details panel reads, by its label: its value, and any marks and live value under
// it.
export const detailValue = (
  label: string,
  container: HTMLElement = document.body,
): string => detailRow(label, container).querySelector("dd")?.textContent ?? "";

export const wholeText =
  (expected: string | RegExp) =>
  (_content: string, element: Element | null): boolean => {
    const matches = (found: Element) =>
      typeof expected === "string"
        ? found.textContent === expected
        : expected.test(found.textContent);
    return (
      element !== null &&
      matches(element) &&
      ![...element.children].some((child) => matches(child))
    );
  };

// A fictional draft of a record, for each test to override what it needs, fitting a record with or
// without added columns.
export const recordDraft = (fields: Partial<RecordDraft> = {}) =>
  ({
    action: "changed",
    changed: [],
    uses: [],
    state: "waiting",
    madeBy: "Fictional Editor",
    madeAt: "2026-10-30T15:00:00.000Z",
    discardable: true,
    ...fields,
    live: { values: {}, ...noColumnValues(), ...fields.live },
  }) as RecordDraft & ValuedDraft;

export const noPlanColumns = { fields: [], order: [], lists: [] };

// A number column drafted to be added to a table.
export const numberColumnDraft = (
  table: ColumnTable,
  id: string,
  name: string,
): Field => ({
  table,
  id,
  keyNumber: 7,
  name,
  type: "number",
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
  draft: {
    action: "created",
    changed: [],
    live: {},
    state: "waiting",
    madeBy: "Fictional Editor",
    madeAt: "2026-10-30T15:00:00.000Z",
  },
});

// A draft of a feature, whose added columns' live values are held by type.
export const featureDraft = ({
  live = {},
  ...fields
}: Omit<Partial<RecordDraft>, "live"> & {
  live?: Record<string, unknown>;
} = {}): ValuedDraft => ({
  ...recordDraft(fields),
  live: { ...recordDraft().live, ...live },
});

export const fictionalFeature = (fields: Partial<Feature> = {}): Feature => ({
  id: "60000000-0000-4000-8000-000000000001",
  keyNumber: 1,
  name: "Fictional Feature",
  statusId: "50000000-0000-4000-8000-000000000001",
  priorityId: null,
  sizeId: null,
  riskId: null,
  neededBy: null,
  customerIds: [],
  targetStreamId: null,
  targetCycle: null,
  startStreamId: null,
  startCycle: null,
  estimateHours: null,
  featureTeamId: null,
  description: null,
  note: null,
  values: {},
  links: {},
  staffed: false,
  staffedLive: false,
  colour: null,
  ...fields,
});

export const choices = (more: Partial<TableChoices> = {}): TableChoices => ({
  people: [],
  customers: [],
  proposals: [],
  projects: [],
  features: [],
  statuses: [],
  featureStatuses: [
    { ...cycleChoice("possible-first", "Long shot"), meaning: "possible" },
    { ...cycleChoice("planned", "Planned"), meaning: "planned" },
  ],
  featureTeams: [],
  featureTeamColours: new Map(),
  priorities: [],
  sizes: [],
  risks: [],
  cycles: [],
  streams: [],
  releaseOfCycle: new Map(),
  releaseById: new Map(),
  releases: [],
  featureColumns: noPlanColumns,
  activityColumns: noPlanColumns,
  proposalColumns: noPlanColumns,
  projectColumns: noPlanColumns,
  customerColumns: noPlanColumns,
  milestoneColumns: noPlanColumns,
  drafted: { projects: [], proposals: [], features: [] },
  ...more,
});

export const feature = (more: Partial<Feature> = {}): Feature =>
  fictionalFeature({
    id: "f1",
    statusId: "planned",
    featureTeamId: "t1",
    ...more,
  });

// Team sizes worked out at 128 h a month, with a 10% buffer.
export const teamSizeSettings: TeamSizeSettings = {
  hoursPerDay: 8,
  daysPerMonth: 20,
  focusPercent: 80,
  bufferPercent: 10,
  workingDays: [0, 1, 2, 3, 4],
};

export const cycleChoice = (id: string, label: string) => ({
  id,
  label,
  description: "",
  retired: false,
});

// The server's answer giving the plan's features.
export const planAnswers = (features: readonly Feature[]) => ({
  "GET /api/projects": () =>
    Response.json({
      customers: [],
      projects: [],
      proposals: [],
      features,
      featureColumns: noPlanColumns,
      activities: [],
      customerColumns: noPlanColumns,
      projectColumns: noPlanColumns,
      milestoneColumns: noPlanColumns,
      proposalColumns: noPlanColumns,
      activityColumns: noPlanColumns,
      canEdit: false,
      canEditFeatures: false,
      canColourFeatures: false,
    }),
});

// The tab and the record a link on the Releases page opened, from the page's address.
export function openedIn(history: { location: { search: string } }) {
  const search = new URLSearchParams(history.location.search);
  return { tab: search.get("tab"), open: search.get("open") };
}

// Where a link to Features went: its page, the filters in its address, and the Board's place, if
// any.
export function featuresAddress(history: {
  location: { pathname: string; search: string };
}) {
  const search = new URLSearchParams(history.location.search);
  return {
    page: history.location.pathname,
    filters: JSON.parse(search.get("filters") ?? "null") as unknown,
    board: Object.fromEntries(
      ["mode", "stream", "from"].flatMap((key) => {
        const value = search.get(key);
        return value === null ? [] : [[key, value]];
      }),
    ),
  };
}

// Catches each file the browser is handed to save, by name, with its text, in place of the
// browser's download. The page needs no Save dialog of the browser's own, as jsdom offers none.
export function savedFiles(): { name: string; text: () => Promise<string> }[] {
  const blobs = new Map<string, Blob>();
  const files: { name: string; text: () => Promise<string> }[] = [];
  vi.stubGlobal(
    "URL",
    class extends URL {
      static override createObjectURL = (blob: Blob) => {
        const url = `blob:fictional-${String(blobs.size)}`;
        blobs.set(url, blob);
        return url;
      };
      static override revokeObjectURL = () => undefined;
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.href);
    if (blob !== undefined) {
      files.push({ name: this.download, text: async () => blob.text() });
    }
  });
  return files;
}

// The day the month grids' tests are run on, and the months the grids read around it.
export const gridNow = "2027-03-10";
export const monthsUrl =
  "GET /api/feature-teams/months?from=2026-01&to=2028-03";

export const mobile = {
  id: "t-mobile",
  name: "Mobile apps",
  colour: "teal" as const,
};
const payments = {
  id: "t-payments",
  name: "Payments core",
  colour: "grape" as const,
};
export const platform = {
  id: "t-platform",
  name: "Platform reliability",
  colour: null,
};

// Three fictional people and their feature teams, month by month.
export const fictionalTeamMonths: TeamMonths = {
  months: monthsBetween("2026-03", "2028-02"),
  teams: [payments, platform, mobile],
  people: [
    {
      id: "p-casey",
      preferredName: "Casey Fictional",
      manager: { id: "p-blair", name: "Blair Fictional" },
      managers: {},
      teams: { "2027-03": [platform.id] },
    },
    {
      id: "p-avery",
      preferredName: "Avery Fictional",
      manager: { id: "p-blair", name: "Blair Fictional" },
      managers: {},
      teams: { "2027-03": [payments.id, mobile.id] },
      outside: ["2026-03"],
    },
    {
      id: "p-blair",
      preferredName: "Blair Fictional",
      manager: null,
      managers: {},
      teams: {},
    },
  ],
};

// The ⋯ at the end of a record's row, apart from the one in its details panel.
const atRowsEnd = (buttons: HTMLElement[], name: string) => {
  const found = buttons.find((button) => button.closest("tr") !== null);
  if (found === undefined) throw new Error(`No ⋯ at the end of ${name}'s row`);
  return found;
};

export const rowActions = (name: string) =>
  atRowsEnd(
    screen.getAllByRole("button", { name: `Actions for ${name}` }),
    name,
  );

export const findRowActions = async (name: string) =>
  atRowsEnd(
    await screen.findAllByRole("button", { name: `Actions for ${name}` }),
    name,
  );

// Opens a drop-down list, named by its label, within what holds it, and gives its options' words.
export async function optionsIn(holder: HTMLElement, label: string) {
  await userEvent.click(within(holder).getByLabelText(label));
  return (await screen.findAllByRole("option")).map(
    ({ textContent }) => textContent,
  );
}

// Chooses an option, by its words, in a drop-down list named by its label, within what holds it;
// choosing the one already chosen empties a list that may be empty.
export async function chooseIn(
  holder: HTMLElement,
  label: string,
  option: string,
) {
  await userEvent.click(within(holder).getByLabelText(label));
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

const undoRequests = (fetch: ReturnType<typeof serverAnswers>) =>
  fetch.mock.calls.filter(
    ([url, init]) => url.startsWith("/api/undo/") && init?.method === "POST",
  ).length;

// Undoes the latest change with Cmd+Z. A change becomes undoable only once it has finished saving,
// which nothing on screen shows, so the keys are pressed until the page asks the server to undo.
export async function undoWithKeys(fetch: ReturnType<typeof serverAnswers>) {
  const before = undoRequests(fetch);
  await waitFor(async () => {
    await userEvent.keyboard("{Meta>}z{/Meta}");
    expect(undoRequests(fetch)).toBeGreaterThan(before);
  });
}

export const waiting = {
  state: "waiting" as const,
  madeBy: "Fictional Maker",
  changed: [] as string[],
  live: { values: {}, links: {} },
};

export const noop = () => undefined;

// The width each column of the table shown starts at, as the table's style holds it.
export function startingWidths(): string[] {
  const table = document.querySelector("table") as HTMLElement;
  return [...document.querySelectorAll("col")].map((_col, index) =>
    table.style.getPropertyValue(columnWidthVariable(index)),
  );
}

// Where a frozen cell sits, by the CSS variable its style names, as the table's panel sets it.
export function frozenPlace(cell: HTMLElement | null | undefined): string {
  const variable = /^var\((.+)\)$/.exec(cell?.style.left ?? "")?.[1];
  if (variable === undefined) return "";
  const panel = cell?.closest("table")?.parentElement?.parentElement;
  return panel?.style.getPropertyValue(variable) ?? "";
}

// The built-in Positions list, with the one position the fictional people have.
export const positions: List = {
  id: "positions",
  keyNumber: 1,
  name: "Positions",
  description: "",
  visibility: "general",
  retired: false,
  builtIn: "positions",
  choices: [
    {
      id: "position-1",
      label: "Fictional Engineer",
      description: "",
      retired: false,
    },
  ],
};

// A note column on People.
export const background = {
  id: "f1",
  keyNumber: 1,
  name: "Background",
  type: "note",
  listId: null,
  visibility: "general",
  multiple: false,
  required: false,
};

// Every action a table takes doing nothing, with those given in its place.
export const noopActions = <Row extends GridRecord, Change, Request>(
  more: Partial<RecordActions<Row, Change, Request>> = {},
): RecordActions<Row, Change, Request> => ({
  add: noop,
  update: noop,
  remove: noop,
  discard: noop,
  resubmit: noop,
  decide: noop,
  editColumn: noop,
  discardColumn: noop,
  resubmitColumn: noop,
  ...more,
});

// A waiting draft with no maker, the base of the drafts in the tests of deciding drafts.
export const draftToDecide = {
  state: "waiting" as const,
  madeBy: null,
  madeAt: null,
};

export const addedChoice = (id: string): Choice => ({
  id,
  label: id.toUpperCase(),
  description: "",
  retired: false,
  draft: { ...draftToDecide, action: "created", changed: [], live: {} },
});

export const liveChoice = (id: string): Choice => ({
  id,
  label: id.toUpperCase(),
  description: "",
  retired: false,
});

// A list drafted to be added, whose order places one choice drafted to be added before a live one,
// and leaves another at the end, where it would go anyway.
export const teamsList: List = {
  id: "l1",
  keyNumber: 1,
  name: "Teams",
  description: "",
  visibility: "general",
  retired: false,
  choices: [addedChoice("b"), liveChoice("a"), addedChoice("c")],
  draft: { ...draftToDecide, action: "created", changed: [], live: {} },
  orderDraft: { ...draftToDecide, live: ["a"], uses: ["b"] },
};

// A live list whose order puts a choice drafted to be added first.
export const sitesList: List = {
  id: "l2",
  keyNumber: 1,
  name: "Sites",
  description: "",
  visibility: "general",
  retired: false,
  choices: [addedChoice("f"), liveChoice("d"), addedChoice("e")],
  orderDraft: { ...draftToDecide, live: ["d"], uses: ["f"] },
};

export const bothLists = [teamsList, sitesList];

// The colour of the square drawn before a name, if any.
export const squareIn = (element: Element | null | undefined) =>
  element?.querySelector("[data-colour]")?.getAttribute("data-colour") ??
  undefined;

// A Files column, and a fictional file it may hold, named as given.
export const filesField = (id: string, name: string): Field => ({
  id,
  keyNumber: 3,
  name,
  type: "files",
  listId: null,
  visibility: "general",
  multiple: true,
  required: false,
});

export const fictionalFile = (name: string): FileRef => ({
  id: crypto.randomUUID(),
  name,
  type: "pdf",
  size: 1024,
});

// What a paste carries, as fireEvent.paste takes it: files, as a screenshot is, or else text.
export const pasting = (carried: readonly File[] | string) => ({
  clipboardData: {
    files: typeof carried === "string" ? [] : carried,
    getData: (type: string) =>
      type === "text/plain" && typeof carried === "string" ? carried : "",
  },
});

// A screenshot as the browser pastes it, under a name of its own.
export const screenshot = () =>
  new File(["png"], "image.png", { type: "image/png" });

// Now, as a test pins it, for what is named by when it happens, such as a pasted screenshot.
export const pastedOn = "2026-12-03";

// When a pasted screenshot is named as, by the computer's clock that pinToday pins.
export const pastedWhen = `${pastedOn} at 14.05.32`;

export const pinToday = () => {
  vi.useFakeTimers({
    now: new Date(2026, 11, 3, 14, 5, 32),
    toFake: ["Date"],
  });
};

// Answers Discard to the question that discarding a submitted draft asks.
export async function confirmDiscard(): Promise<void> {
  const question = await screen.findByRole("dialog", {
    name: /^Discard (the draft|adding) /u,
  });
  await userEvent.click(
    within(question).getByRole("button", { name: "Discard" }),
  );
}
