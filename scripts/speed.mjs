// SPDX-License-Identifier: Apache-2.0

// Times a few main actions on a base's and a change's builds, for the Speed workflow alone, since it
// edits records. Usage: node scripts/speed.mjs <base URL> <its password file> <change's URL> <its
// password file>

/* global document, window, MutationObserver */

import { appendFileSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { signIn } from "../apps/web/e2e/sign-in.ts";
import {
  budgets,
  failures,
  judgeTwice,
  report,
  runnerSpeed,
} from "./speed-results.mjs";

const { chromium } = createRequire(
  new URL("../apps/web/package.json", import.meta.url),
)("@playwright/test");

const rounds = 10;
const account = "superuser@fathom.test";
const rowIndex = 3;
const firstPaint = "first paint";
// How long a click on a name waits for a second one, in milliseconds, as grid-clicks.ts sets it.
const nameWait = 250;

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
  // A release is changed in a dialog from its details, whose save answers with its whole schedule.
  // Its live and draft lines share a release's row, so the row is found by its release.
  { name: "Releases", path: "/releases", row: "Harbor 3", renamed: true },
  // Waits on several of the slowest reads at once, and its rows are other pages' records.
  { name: "Drafts", path: "/drafts", firstPaintOnly: true },
  // A page of entries, with no rows to open or edit.
  {
    name: "Change history",
    path: "/changes",
    shows: "main li > time",
    firstPaintOnly: true,
  },
];

const gridShows = "main [role=grid] tbody [role=gridcell]";

// What each page shows first, by its path, for the timer each page starts with.
const shownByPath = Object.fromEntries(
  pages.map(({ path, shows = gridShows }) => [
    new URL(path, "https://fathom.test").pathname,
    shows,
  ]),
);

// Times from the press or key that starts an action until what it shows is in the page and laid out,
// all in the page, so the time taken to drive it isn't counted. It doesn't wait for a frame, which
// would round every time to 16 ms.
function installTimer({ shownAt, nameWait }) {
  let startedAt;
  // A name's wait is meant, so what its click opens is timed from the wait's end.
  const { setTimeout } = window;
  window.setTimeout = (act, after, ...given) =>
    setTimeout(
      after === nameWait && typeof act === "function"
        ? () => {
            if (startedAt !== undefined) startedAt = performance.now();
            act(...given);
          }
        : act,
      after,
      ...given,
    );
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
  const shows = shownAt[window.location.pathname];
  if (shows !== undefined)
    window.startTimer(() => document.querySelector(shows), 0);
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

// Types a new value into a row's cell, giving the cell's identifier and the value.
async function typeInto(page, row, edited) {
  const cell = row.locator(`[role=gridcell][id$='-${edited}']`);
  const id = await cell.getAttribute("id");
  const value = `S${Date.now().toString(36)}`;
  await cell.click();
  await page.keyboard.type(value);
  return { id, value };
}

// The record a save answered for, from its address: the page's own record's, so saving the page's
// last view isn't taken for it.
function savingRecord(page) {
  return page
    .waitForResponse(
      (response) =>
        response.request().method() !== "GET" &&
        /^\/api\/(people|features)\/[^/]+$/u.test(
          new URL(response.url()).pathname,
        ),
    )
    .then((saved) => new URL(saved.url()).pathname.split("/").at(-1));
}

// Main and a branch are timed alike, whichever name the mark has.
const privateMark = "[class*=unpublishedMark], [class*=privateMark]";

// Fetches in the page, as its account, failing when refused.
async function send(page, method, path) {
  const sent = await page.evaluate(
    async ([method, path]) =>
      (
        await fetch(path, {
          method,
          ...(method === "POST"
            ? { headers: { "content-type": "application/json" }, body: "{}" }
            : {}),
        })
      ).ok,
    [method, path],
  );
  if (!sent) throw new Error(`Couldn't ${method} ${path}`);
}

// Takes the edit's draft back afterwards, so each round edits a record with no draft.
async function timeEdit(page, row, { edited, draftOf }) {
  const { id, value } = await typeInto(page, row, edited);
  await page.evaluate(
    ([id, value, privateMark]) => {
      window.startTimer(() => {
        const cell = document.getElementById(id);
        return (
          cell?.textContent.includes(value) &&
          !cell.querySelector("input, textarea") &&
          cell.querySelector(privateMark)
        );
      });
    },
    [id, value, privateMark],
  );
  const saving = savingRecord(page);
  await page.keyboard.press("Enter");
  const [time, record] = await Promise.all([timeTaken(page), saving]);
  await send(page, "DELETE", draftOf(record));
  return time;
}

// Makes a private change to a row's cell, giving the cell's identifier and its record's.
async function changePrivately(page, row, edited) {
  const { id } = await typeInto(page, row, edited);
  const saving = savingRecord(page);
  await page.keyboard.press("Enter");
  const record = await saving;
  await page.locator(`[id='${id}']`).locator(privateMark).waitFor();
  return { id, record };
}

// Chooses an item of a row's ⋯ menu.
async function chooseInRow(page, row, item) {
  await row.hover();
  await row
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  return page.getByRole("menuitem", { name: item });
}

// Times discarding a private change from its row's menu until its cell's mark is gone.
async function timeDiscard(page, row, { edited }) {
  const { id } = await changePrivately(page, row, edited);
  const discard = await chooseInRow(page, row, "Discard private change");
  return timeUntil(
    page,
    `[id='${id}'] :is(${privateMark})`,
    () => discard.click(),
    {
      gone: true,
    },
  );
}

// Times submitting a private change from its row's menu until its cell shows it waiting, then
// takes the draft back, submitting the discard too for a base that still keeps it private.
async function timeSubmit(page, row, { edited, draftOf }) {
  const { id, record } = await changePrivately(page, row, edited);
  const submit = await chooseInRow(page, row, "Submit for approval…");
  const time = await timeUntil(page, `[id='${id}'] [class*=draftMark]`, () =>
    submit.click(),
  );
  await send(page, "DELETE", draftOf(record));
  await send(page, "POST", "/api/unpublished/publish");
  return time;
}

// Times renaming a row's release from its open details until its row shows the new name, then
// takes the draft back.
async function timeRename(page, row) {
  const cell = row.locator("[role=gridcell][id$='-name']");
  const id = await cell.getAttribute("id");
  const value = `S${Date.now().toString(36)}`;
  await page.getByRole("button", { name: "Change Release" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill(value);
  await page.evaluate(
    ([id, value]) => {
      window.startTimer(() =>
        document.getElementById(id)?.textContent.includes(value),
      );
    },
    [id, value],
  );
  await dialog.getByRole("button", { name: "Save" }).click();
  const time = await timeTaken(page);
  const record = id.replace(/^cell-/u, "").replace(/-name$/u, "");
  await send(page, "DELETE", `/api/records/release/${record}/draft`);
  return time;
}

// Clears the message after, so nothing is posted. The letter waits for the records # reads, as a
// person's next keystroke finds them in, so the read racing a keystroke isn't timed.
async function timeRecordList(page) {
  await page.getByRole("button", { name: "Open Discussion" }).click();
  await page.getByRole("button", { name: "Add message" }).click();
  await page.getByRole("textbox", { name: "Message" }).click();
  await page.keyboard.type("#");
  await page.waitForFunction(() =>
    performance
      .getEntriesByType("resource")
      .some(({ name }) => name.includes("/api/records/to-link")),
  );
  const time = await timeUntil(
    page,
    "[role=listbox][aria-label='Records']",
    () => page.keyboard.type("a"),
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
  if (timed.firstPaintOnly) {
    await page.goto("about:blank");
    return times;
  }

  const rows = page.locator("main [role=grid] tbody tr");
  const row =
    timed.row === undefined
      ? rows.nth(rowIndex)
      : rows.filter({
          has: page.getByRole("button", {
            name: `Show details of ${timed.row}`,
            exact: true,
          }),
        });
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
  // A base from before a name opened its details has a button for it, as a month's features are.
  const name = row.locator("[data-names-details]");
  const details =
    (await name.count()) > 0
      ? name
      : row.getByRole("button", { name: /^Show details of / });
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
  if (timed.renamed) times["renaming a release"] = await timeRename(page, row);
  await page.getByRole("button", { name: "Close details" }).click();
  if (timed.noted)
    Object.assign(
      times,
      await timePanel(page, "a note", "Close note", () =>
        row.locator("[role=gridcell][id$='-note']").press("Enter"),
      ),
    );

  if (timed.edited !== undefined) {
    times["editing a cell"] = await timeEdit(page, row, timed);
    times["discarding a change"] = await timeDiscard(page, row, timed);
    times["submitting a change"] = await timeSubmit(page, row, timed);
  }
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
  await context.addInitScript(installTimer, {
    shownAt: shownByPath,
    nameWait,
  });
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
  const reference = JSON.parse(
    readFileSync(new URL("speed-reference.json", import.meta.url), "utf8"),
  );
  const judging = { reference, speeds: runnerSpeed(first, reference) };
  const doubtful = pages.filter(({ name }) =>
    failures(judgeTwice(first, [], judging)).some((action) =>
      action.name.startsWith(`${name}:`),
    ),
  );
  const verdicts = judgeTwice(first, await timeBoth(copies, doubtful), judging);
  const table = report(verdicts, judging.speeds);
  console.log(table);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
  if (failures(verdicts).length > 0) process.exitCode = 1;
} finally {
  await browser.close();
}
