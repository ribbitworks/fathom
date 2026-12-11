// SPDX-License-Identifier: Apache-2.0

// Times a few main actions on a base's and a change's builds, for the Speed workflow alone, since it
// edits records. Usage: node scripts/speed.mjs <base URL> <its password file> <change's URL> <its
// password file>

/* global document, window, MutationObserver */

import { appendFileSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { signIn } from "../apps/web/e2e/sign-in.ts";
import { budgets, failures, judgeTwice, report } from "./speed-results.mjs";

const { chromium } = createRequire(
  new URL("../apps/web/package.json", import.meta.url),
)("@playwright/test");

const rounds = 10;
const account = "superuser@fathom.test";
const rowIndex = 3;
const firstPaint = "first paint";

const pages = [
  {
    name: "People",
    path: "/people",
    edited: "employeeId",
    draftOf: (id) => `/api/people/${id}/draft`,
    discussed: true,
  },
  {
    name: "Features",
    path: "/features",
    edited: "name",
    draftOf: (id) => `/api/records/feature/${id}/draft`,
    discussed: true,
    noted: true,
  },
  // A month's cell opens a form rather than being edited in place.
  { name: "Allocations", path: "/capacity?mode=allocations" },
];

// Times from the press or key that starts an action until what it shows is in the page and laid out,
// all in the page, so the time taken to drive it isn't counted. It doesn't wait for a frame, which
// would round every time to 16 ms.
function installTimer() {
  let startedAt;
  for (const event of ["pointerdown", "keydown"])
    document.addEventListener(
      event,
      () => (startedAt ??= performance.now()),
      true,
    );
  const stop = () => {
    document.body.getBoundingClientRect();
    window.timeTaken = performance.now() - startedAt;
  };
  // Settling waits a task more, so the page drawn again by what a panel does once it shows counts.
  window.startTimer = (shown, from, settles = false) => {
    startedAt = from;
    window.timeTaken = undefined;
    const observer = new MutationObserver(() => {
      if (!shown()) return;
      observer.disconnect();
      if (settles) setTimeout(stop, 0);
      else stop();
    });
    observer.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  };
  // The page's clock starts with its navigation, so its first paint is timed from 0.
  window.startTimer(
    () => document.querySelector("main [role=grid] tbody [role=gridcell]"),
    0,
  );
}

async function timeTaken(page) {
  const taken = await page.waitForFunction(() => window.timeTaken);
  return taken.jsonValue();
}

// Times an action until what it shows is in the page, or until what it closes is gone.
async function timeUntil(
  page,
  selector,
  act,
  { gone = false, settles = false } = {},
) {
  await page.evaluate(
    ([selector, gone, settles]) => {
      window.startTimer(
        () => Boolean(document.querySelector(selector)) !== gone,
        undefined,
        settles,
      );
    },
    [selector, gone, settles],
  );
  await act();
  return timeTaken(page);
}

// So a panel that makes the page draw again fails.
async function timePanel(page, name, closeLabel, open) {
  const close = `[aria-label='${closeLabel}']`;
  return {
    [`opening ${name}`]: await timeUntil(page, close, open, { settles: true }),
    [`closing ${name}`]: await timeUntil(
      page,
      close,
      () => page.getByRole("button", { name: closeLabel }).click(),
      { gone: true, settles: true },
    ),
  };
}

// Takes the edit's draft back afterwards, so each round edits a record with no draft.
async function timeEdit(page, row, { edited, draftOf }) {
  const cell = row.locator(`[role=gridcell][id$='-${edited}']`);
  const id = await cell.getAttribute("id");
  const value = `S${Date.now().toString(36)}`;
  await cell.click();
  await page.keyboard.type(value);
  await page.evaluate(
    ([id, value]) => {
      window.startTimer(() => {
        const cell = document.getElementById(id);
        return (
          cell?.textContent.includes(value) &&
          !cell.querySelector("input, textarea") &&
          // Main and a branch are timed alike, whichever name the mark has.
          cell.querySelector("[class*=unpublishedMark], [class*=privateMark]")
        );
      });
    },
    [id, value],
  );
  // The page's own record's address, so saving the page's last view isn't taken for it.
  const saving = page.waitForResponse(
    (response) =>
      response.request().method() !== "GET" &&
      /^\/api\/(people|features)\/[^/]+$/u.test(
        new URL(response.url()).pathname,
      ),
  );
  await page.keyboard.press("Enter");
  const [time, saved] = await Promise.all([timeTaken(page), saving]);
  const record = new URL(saved.url()).pathname.split("/").at(-1);
  const undone = await page.evaluate(
    async (path) => (await fetch(path, { method: "DELETE" })).ok,
    draftOf(record),
  );
  if (!undone) throw new Error(`Couldn't take back the draft of ${record}`);
  return time;
}

// Times typing # and a letter in a message until the list of records to link shows, then clears
// the message, so nothing is posted.
async function timeRecordList(page) {
  await page.getByRole("button", { name: "Open Discussion" }).click();
  await page.getByRole("button", { name: "Add message" }).click();
  await page.getByRole("textbox", { name: "Message" }).click();
  const time = await timeUntil(
    page,
    "[role=listbox][aria-label='Records']",
    () => page.keyboard.type("#a"),
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.getByRole("button", { name: "Close Discussion" }).click();
  return time;
}

async function timePage(page, timed) {
  await page.goto(timed.path, { waitUntil: "networkidle" });
  const times = { [firstPaint]: await timeTaken(page) };

  const row = page.locator("main [role=grid] tbody tr").nth(rowIndex);
  await row.hover();
  const menu = row.getByRole("button", { name: /^Actions for / }).first();
  times["opening a row's ⋯"] = await timeUntil(
    page,
    "[role=menu] [role=menuitem]",
    () => menu.click(),
  );
  // The menu takes Escape only once it has focus.
  await page.waitForFunction(() =>
    document.querySelector("[role=menu]")?.contains(document.activeElement),
  );
  await page.keyboard.press("Escape");
  await page.locator("[role=menu]").waitFor({ state: "detached" });

  await row.hover();
  const details = row.getByRole("button", { name: /^Show details of / });
  times["opening details"] = await timeUntil(
    page,
    "[aria-label='Close details']",
    () => details.first().click(),
  );
  if (timed.discussed) {
    Object.assign(
      times,
      await timePanel(page, "its discussion", "Close Discussion", () =>
        page.getByRole("button", { name: "Open Discussion" }).click(),
      ),
    );
    times["typing # and a letter"] = await timeRecordList(page);
  }
  await page.getByRole("button", { name: "Close details" }).click();
  if (timed.noted)
    Object.assign(
      times,
      await timePanel(page, "a note", "Close note", () =>
        row.locator("[role=gridcell][id$='-note']").click(),
      ),
    );

  if (timed.edited !== undefined)
    times["editing a cell"] = await timeEdit(page, row, timed);
  // A page left open would still be working while the other copy is timed.
  await page.goto("about:blank");
  return times;
}

async function open(browser, baseURL, passwordFile) {
  const context = await browser.newContext({
    baseURL,
    ignoreHTTPSErrors: true,
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 1000 },
  });
  const password = readFileSync(passwordFile, "utf8").trim();
  await signIn(context.request, baseURL, account, password);
  await context.addInitScript(installTimer);
  return context.newPage();
}

// The copies take turns strictly, since one timed twice in a row is quicker the second time.
async function timeBoth(copies, timedPages) {
  const taken = [];
  for (const timed of timedPages) {
    // The first round fills the browser's caches, so it isn't counted.
    for (let round = 0; round <= rounds; round++) {
      for (const copy of copies) {
        const times = await timePage(copy.page, timed);
        if (round === 0) continue;
        for (const [action, time] of Object.entries(times))
          taken.push({
            name: `${timed.name}: ${action}`,
            side: copy.side,
            time,
          });
      }
    }
  }
  return [...new Set(taken.map(({ name }) => name))].map((name) => {
    const timesOf = (side) =>
      taken
        .filter((each) => each.name === name && each.side === side)
        .map(({ time }) => time);
    return {
      name,
      budget: name.endsWith(firstPaint) ? budgets.paint : budgets.action,
      base: timesOf("base"),
      head: timesOf("head"),
    };
  });
}

const [baseUrl, basePassword, headUrl, headPassword] = process.argv.slice(2);
if (headPassword === undefined) {
  console.error(
    "error: Usage: speed.mjs <base URL> <its password file> <change's URL> <its password file>",
  );
  process.exit(2);
}

// GitHub's runners have Chrome, so nothing is downloaded there.
const browser = await chromium.launch(
  process.env.CI ? { channel: "chrome" } : {},
);
try {
  const copies = [
    { side: "base", page: await open(browser, baseUrl, basePassword) },
    { side: "head", page: await open(browser, headUrl, headPassword) },
  ];
  const first = await timeBoth(copies, pages);
  const doubtful = pages.filter(({ name }) =>
    failures(judgeTwice(first)).some((action) =>
      action.name.startsWith(`${name}:`),
    ),
  );
  const verdicts = judgeTwice(first, await timeBoth(copies, doubtful));
  const table = report(verdicts);
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
  if (failures(verdicts).length > 0) process.exitCode = 1;
} finally {
  await browser.close();
}
