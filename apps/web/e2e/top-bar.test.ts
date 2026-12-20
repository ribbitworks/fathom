// SPDX-License-Identifier: Apache-2.0

// UI tests of the top bar in a narrow window: each part stays on one line, the development label is
// cut short before the account's name, and a part cut short shows its whole text in a tip.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const accountName = "Engineering Operations Manager";
// The development label names the branch 'pnpm dev' started on, so the tests give it words of a known
// length: whole at 1000 pixels, cut short at 760.
const labelWords = "Clone 1 · fix/a-branch-name-of-known-length";
// The label's element in the top bar, found in a script run in the page.
const labelInPage = `[...document.querySelectorAll("header *")].find(
  (element) => element.childElementCount === 0 && element.textContent.startsWith("Clone "),
)`;
// The account's avatar in the top bar, which is never cut.
const avatarSize = 30;

interface BarParts {
  fits: boolean;
  lines: number[];
  nameCut: boolean;
  labelCut: boolean;
  labelAtLeast: boolean;
  placeCut: boolean;
}

// How the bar's parts are drawn: whether its content fits inside it, how many lines the name, the
// place and the label each take, whether the name and the label are cut short, by their words'
// width against their box's, whether the label is down to the least room it keeps, and whether
// any of the place's parts is cut short.
const barParts = (page: Page) =>
  page.evaluate<BarParts>(`(() => {
    const bar = document.querySelector("header");
    const content = bar.firstElementChild;
    const leaf = (wanted) =>
      [...bar.querySelectorAll("*")].find(
        (element) => element.childElementCount === 0 && wanted(element.textContent),
      );
    const linesOf = (element) =>
      Math.round(
        element.getBoundingClientRect().height /
          parseFloat(getComputedStyle(element).lineHeight),
      );
    const cut = (element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().width > element.getBoundingClientRect().width + 0.01;
    };
    const name = leaf((words) => words === ${JSON.stringify(accountName)});
    const place = leaf((words) => words === "People").parentElement;
    const label = ${labelInPage};
    let labelBox = label;
    while (["auto", "0px"].includes(getComputedStyle(labelBox).minWidth))
      labelBox = labelBox.parentElement;
    return {
      fits: content.scrollHeight <= content.clientHeight,
      lines: [name, place, label].map(linesOf),
      nameCut: cut(name),
      labelCut: cut(label),
      labelAtLeast:
        Math.abs(
          labelBox.getBoundingClientRect().width -
            parseFloat(getComputedStyle(labelBox).minWidth),
        ) < 1,
      placeCut: [...place.children].some(cut),
    };
  })()`);

async function openPeopleAt(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/people");
  // The seeded private changes add Private to the bar.
  await expect(
    page.getByRole("banner").getByRole("link", { name: /^Private/ }),
  ).toBeVisible();
  await page.evaluate("document.fonts.ready");
  // The text node itself is changed, so the page's own copy of it stays in place. Its own words, which
  // its tip shows, are given back.
  return page.evaluate<string>(`(() => {
    const words = ${labelInPage}.firstChild;
    const own = words.data;
    words.data = ${JSON.stringify(labelWords)};
    return own;
  })()`);
}

test("keeps the top bar to one line, cutting the development label short before the account's name", async ({
  page,
}) => {
  // Given People, as the account with the longest name, in a window wide enough for every part
  await openPeopleAt(page, 1000);
  expect(await barParts(page)).toMatchObject({
    fits: true,
    lines: [1, 1, 1],
    nameCut: false,
    labelCut: false,
    placeCut: false,
  });

  // When the window narrows to 760 pixels
  await page.setViewportSize({ width: 760, height: 800 });

  // Then only the label is cut short, with room still to give
  await expect
    .poll(() => barParts(page))
    .toMatchObject({
      fits: true,
      lines: [1, 1, 1],
      nameCut: false,
      labelCut: true,
      labelAtLeast: false,
      placeCut: false,
    });

  // And when it narrows until the name no longer fits, the label has given up all it can first
  await page.setViewportSize({ width: 620, height: 800 });
  await expect
    .poll(() => barParts(page))
    .toMatchObject({
      fits: true,
      lines: [1, 1, 1],
      nameCut: true,
      labelCut: true,
      labelAtLeast: true,
      placeCut: false,
    });
});

test("shows a part's whole text in a tip only while it is cut short", async ({
  page,
}) => {
  // Given People at 760 pixels, where the label is cut short and the name is whole
  const ownWords = await openPeopleAt(page, 760);
  const bar = page.getByRole("banner");
  const label = bar.getByText(labelWords);

  // When the label is pointed at, its whole text shows in a tip
  await label.hover();
  await expect(
    page.getByRole("tooltip").filter({ hasText: ownWords }),
  ).toBeVisible();

  // And when the whole name is pointed at, no tip shows, since the bar names it in full
  await bar.getByText(accountName).hover();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
});

test("shows the account's whole name, cut short, in a tip on keyboard focus but not after a click", async ({
  page,
}) => {
  // Given People at 620 pixels, where the account's name is cut short
  await openPeopleAt(page, 620);
  const account = page.getByRole("button", { name: `Account, ${accountName}` });

  // When the account's menu is opened by a click and closed by another, handing focus back, and the
  // pointer moves away
  await account.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await account.click();
  await expect(page.getByRole("menu")).toBeHidden();
  await page.mouse.move(0, 400);

  // Then no tip shows
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  // But when the button is reached from the keyboard, its whole name shows in a tip
  await page.getByRole("link", { name: /^Private/ }).focus();
  await page.keyboard.press("Tab");
  await expect(account).toBeFocused();
  await expect(
    page.getByRole("tooltip").filter({ hasText: accountName }),
  ).toBeVisible();
});

test("keeps the account's menu whole on a phone, cutting the place short beside Private", async ({
  page,
}) => {
  // Given People on a phone, where the account's name and the label are hidden
  const phoneWidth = 350;
  await openPeopleAt(page, phoneWidth);

  // When the account's button is measured
  const account = page.getByRole("button", { name: /^Account, / });
  const box = await account.boundingBox();
  expect(box).not.toBeNull();

  // Then the place is cut short, and the account's button is its avatar's width, in the window
  expect(await barParts(page)).toMatchObject({ fits: true, placeCut: true });
  expect(box?.width).toBeGreaterThanOrEqual(avatarSize);
  expect((box?.x ?? phoneWidth) + (box?.width ?? 0)).toBeLessThanOrEqual(
    phoneWidth,
  );

  // And its menu opens
  await account.click();
  await expect(page.getByRole("menu")).toBeVisible();
});

test("draws the whole of the page's name on a phone, the tails of its letters included", async ({
  page,
}) => {
  // Given People on a phone, where the place's parts may be cut short
  await openPeopleAt(page, 390);

  // When the page's name, the last of the place's parts, and its text are measured
  const heights = await page.evaluate<{ drawn: number; text: number }>(`(() => {
    const name = [...document.querySelectorAll("header *")].filter(
      (element) => element.childElementCount === 0 && element.textContent === "People",
    ).at(-1);
    const text = document.createRange();
    text.selectNodeContents(name);
    return {
      drawn: name.getBoundingClientRect().height,
      text: text.getBoundingClientRect().height,
    };
  })()`);

  // Then the name, which clips what it holds, is as tall as its text
  expect(heights.drawn).toBeGreaterThanOrEqual(heights.text);
});

test("shows a notification under the top bar, clear of its controls", async ({
  page,
}) => {
  // Given People, with a row's link copied, which shows a notification
  await page.goto("/people");
  await page
    .getByRole("grid", { name: "People" })
    .getByRole("button", { name: /^Actions for / })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  const notice = page.getByText(
    /^(Link copied\.|The link couldn't be copied\.)$/u,
  );
  await expect(notice).toBeVisible();

  // Then the notification starts under the bar
  const bar = await page.getByRole("banner").boundingBox();
  const shown = await notice.boundingBox();
  expect(shown?.y ?? 0).toBeGreaterThanOrEqual(
    (bar?.y ?? 0) + (bar?.height ?? 0),
  );
});
