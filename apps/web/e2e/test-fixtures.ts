// SPDX-License-Identifier: Apache-2.0

// The test every UI test runs in: Playwright's, with each browser context kept from saving the view
// its pages show as the account's last view on the server, so each test opens a page on its default;
// and what each test changed, undone once it ends.

import {
  type BrowserContext,
  expect,
  type Page,
  test as playwrightTest,
} from "@playwright/test";
import {
  lastViewPaths,
  send,
  settleChangesSince,
  unpublishedKeys,
} from "./test-requests.ts";

const noContent = 204;

// A page saves its view a second after the view last changes, so whether a test leaves one behind
// for the next test on the same account depends on how fast the computer runs it.
export const keepViewsInBrowser = (context: BrowserContext) =>
  context.route(`**${lastViewPaths}*`, (route) =>
    route.fulfill({ status: noContent }),
  );

export const test = playwrightTest.extend({
  context: async ({ context }, use) => {
    await keepViewsInBrowser(context);
    await use(context);
  },
});

// Asks for a request to be sent once the test ends, to undo a change it made.
export type SendAfter = (method: string, path: string, body?: object) => void;

// Undoes what each test changed once it ends: the requests it asks to send, newest first, as an
// undo may need what came after it undone first, then whatever drafts the account made since the
// test began, discarded, or published where the test means to keep them. From afterEach, since a test
// that times out has its page closed before its own finally block runs, and what it left would break
// the tests after it; and by the drafts themselves, so a test that times out before asking for an
// undo still has them taken back. The requests' answers go unchecked, as the test itself may have
// undone the change already.
export function undoneAfterEach(settle: "discard" | "publish" = "discard"): {
  sendAfter: SendAfter;
  // Asks for an undo of the test's own, run once it ends among the requests asked for.
  undoAfter: (undo: (page: Page) => Promise<unknown>) => void;
  // The account's drafts as the test began.
  noted: () => ReadonlySet<string>;
} {
  const queued: ((page: Page) => Promise<unknown>)[] = [];
  let noted: ReadonlySet<string> = new Set();
  test.beforeEach(async ({ page }) => {
    noted = await unpublishedKeys(page);
  });
  test.afterEach(async ({ page }) => {
    for (const undo of queued.splice(0).reverse()) {
      await undo(page);
      // Settled before the next, which may need it published, as a taking back waits until then.
      await settleChangesSince(page, noted, settle);
    }
    // Again until none is left, as a save the page has already shown can reach the server after.
    await expect(async () => {
      expect(await settleChangesSince(page, noted, settle)).toBe(true);
      const left = [...(await unpublishedKeys(page))];
      expect(left.filter((key) => !noted.has(key))).toEqual([]);
    }).toPass({ timeout: 10_000 });
  });
  const undoAfter = (undo: (page: Page) => Promise<unknown>) => {
    queued.push(undo);
  };
  return {
    sendAfter: (method, path, body) => {
      undoAfter((page) => send(page, method, path, body));
    },
    undoAfter,
    noted: () => noted,
  };
}

export { expect } from "@playwright/test";
