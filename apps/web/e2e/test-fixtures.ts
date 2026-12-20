// SPDX-License-Identifier: Apache-2.0

// The test every UI test runs in: Playwright's, with each browser context kept from saving the view
// its pages show as the account's last view on the server, so each test opens a page on its default;
// and the requests a test asks to send once it ends, to undo what it changed.

import {
  type BrowserContext,
  type Page,
  test as playwrightTest,
} from "@playwright/test";
import { lastViewPaths, send } from "./test-requests.ts";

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

// Requests that undo what a test changed, sent once it ends: from afterEach, since a test that times
// out has its page closed before its own finally block runs, and what it left would break the tests
// after it. Their answers go unchecked, as the test itself may have undone the change already.
export function sentAfterEach(): (
  method: string,
  path: string,
  body?: object,
) => void {
  const queued: ((page: Page) => Promise<unknown>)[] = [];
  test.afterEach(async ({ page }) => {
    for (const sent of queued.splice(0)) await sent(page);
  });
  return (method, path, body) => {
    queued.push((page) => send(page, method, path, body));
  };
}

export { expect } from "@playwright/test";
