// SPDX-License-Identifier: Apache-2.0

// Requests between a UI test's page and the server: those a test sends straight from the page, such
// as to discard what it drafted, and those the page sends to save a change or to read.

import {
  draftsAskedOf,
  unpublishedPublishedSchema,
  unpublishedSchema,
} from "@fathom/shared";
import { expect, type Page, type Request } from "@playwright/test";

// A person as the server lists them, by what the tests read.
export interface PersonRow {
  id: string;
  preferredName: string;
  draft?: unknown;
}

const noDrafts = {
  people: [],
  plannedHires: [],
  featureTeams: [],
  lists: [],
  choices: [],
  orders: [],
  columns: [],
  records: [],
};

// The changes to one record of a kind, as publishing and discarding ask for them.
const only = (kind: keyof typeof noDrafts) => (id: string) => ({
  drafts: { ...noDrafts, [kind]: [id] },
});

export const personOnly = only("people");
export const listOnly = only("lists");

// Expects a request sent from the page to have been done, naming its answer where it wasn't.
export const ok = async (sent: Promise<{ ok: boolean; body: unknown }>) => {
  const answer = await sent;
  expect(answer.ok, JSON.stringify(answer.body)).toBe(true);
};

// A request sent from the page, signed in as it is, answering whether it was done and its body.
export const send = (page: Page, method: string, path: string, body?: object) =>
  page.evaluate(
    async ({ method, path, body }) => {
      // The server refuses a JSON content type with no body, as a DELETE has.
      const response = await fetch(path, {
        method,
        ...(body === undefined
          ? {}
          : {
              headers: { "content-type": "application/json" },
              body: JSON.stringify(body),
            }),
      });
      return { ok: response.ok, body: await response.json() };
    },
    { method, path, body },
  );

// The start of the path a page saves the view it shows to, as the account's last view.
export const lastViewPaths = "/api/last-views/";

const accountSettingsPath = "/api/account-settings";

// Whether a request only keeps where the account is, rather than changing anything: the view shown,
// which a page saves a second after the view changes, or the sidebar's last page in a section, which
// it saves as a page opens. On a busy computer either may come within a test.
function keepsPlace(request: Request, path: string): boolean {
  if (path.startsWith(lastViewPaths)) return true;
  if (path !== accountSettingsPath) return false;
  const body: unknown = request.postDataJSON();
  return (
    typeof body === "object" &&
    body !== null &&
    Object.keys(body).every((key) => key === "lastPages")
  );
}

// The page's requests to the API, from when it starts watching, as each is described, leaving out
// those not described.
function requestsSent(
  page: Page,
  describe: (request: Request, path: string) => string | undefined,
): string[] {
  const sent: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    const described = path.startsWith("/api/")
      ? describe(request, path)
      : undefined;
    if (described !== undefined) sent.push(described);
  });
  return sent;
}

// The changes the page sends to be saved, as method and path, leaving out the requests that only
// keep where the account is.
export const changesSent = (page: Page): string[] =>
  requestsSent(page, (request, path) =>
    request.method() === "GET" || keepsPlace(request, path)
      ? undefined
      : `${request.method()} ${path}`,
  );

// The paths the page reads, once for each read.
export const readsSent = (page: Page): string[] =>
  requestsSent(page, (request, path) =>
    request.method() === "GET" ? path : undefined,
  );

// The account's unpublished changes, read through the page's context rather than the page, so it
// works before the page opens Fathom.
export async function unpublishedChanges(page: Page) {
  const answer = await page.request.get("/api/unpublished");
  return unpublishedSchema.parse(await answer.json()).changes;
}

// The keys of the account's unpublished changes, noted before a test so that afterwards it acts on
// only the changes it made, leaving the seeded ones for the tests after it. A change is told by its
// record, so a test's edit to a record the account already had a change to isn't taken as its own.
export const unpublishedKeys = async (page: Page): Promise<Set<string>> =>
  new Set((await unpublishedChanges(page)).map(({ key }) => key));

// Publishes or discards the account's unpublished changes made since the keys noted, answering
// whether every one of them was.
export async function settleChangesSince(
  page: Page,
  noted: ReadonlySet<string>,
  how: "publish" | "discard",
): Promise<boolean> {
  const made = [...(await unpublishedKeys(page))].filter(
    (key) => !noted.has(key),
  );
  if (made.length === 0) return true;
  const answer = await send(page, "POST", `/api/unpublished/${how}`, {
    drafts: draftsAskedOf(made),
  });
  return (
    answer.ok &&
    (how === "discard" ||
      unpublishedPublishedSchema.parse(answer.body).left === 0)
  );
}

// The top bar's Private link, which names how many changes the account has, and that name for a
// count.
export const privateLink = (page: Page) =>
  page.getByRole("link", { name: /^Private \(\d+\)$/u });
export const privateNamed = (count: number) => `Private (${String(count)})`;

// The server's answer to what the page sends to an address, by default adding, as a New form
// closes before it comes.
export const answeredAt = (page: Page, path: string, method = "POST") =>
  page.waitForResponse(
    (response) =>
      response.request().method() === method &&
      new URL(response.url()).pathname === path,
  );

// Holds what the page sends to an address, by default adding, until the release returned is called.
export async function holdSending(page: Page, path: string, method = "POST") {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${path}`, async (route) => {
    if (route.request().method() === method) await held;
    await route.continue();
  });
  return release;
}
