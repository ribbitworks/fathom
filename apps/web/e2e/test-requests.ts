// SPDX-License-Identifier: Apache-2.0

// Requests between a UI test's page and the server: those a test sends straight from the page, such
// as to discard what it drafted, and those the page sends to save a change.

import {
  draftsAskedOf,
  unpublishedPublishedSchema,
  unpublishedSchema,
} from "@fathom/shared";
import type { Page } from "@playwright/test";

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

// The changes the page sends to be saved, from when it starts watching, as method and path. Saving
// the view shown isn't one: a page does it a second after the view changes, on a busy computer even
// within a test.
export function changesSent(page: Page): string[] {
  const changes: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (
      request.method() !== "GET" &&
      path.startsWith("/api/") &&
      !path.startsWith(lastViewPaths)
    )
      changes.push(`${request.method()} ${path}`);
  });
  return changes;
}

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

// The top bar's Publish button, which names how many changes the account has, and that name for a
// count.
export const publishButton = (page: Page) =>
  page.getByRole("button", { name: /^Publish \d+ changes?$/u });
export const publishNamed = (count: number) =>
  `Publish ${String(count)} change${count === 1 ? "" : "s"}`;
