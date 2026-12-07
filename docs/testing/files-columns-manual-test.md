---
title: "Manual Test: Files Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "apps/server/src/routes/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-06"
---

# Manual Test: Files Columns

## Scope

Verifies what only a person can judge of Files columns on the People table: the browser's file chooser, how files read in a person's details and cell, a downloaded file opening in its own app, a screenshot pasted from the computer's clipboard, and an image's and a PDF's previews beside the details.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with two files on the computer running the browser:

- **A PDF:** any PDF of two or more pages, under 10 MB, holding nothing real, named `site-survey.pdf`.
- **An image:** any PNG under 10 MB holding nothing real, named `crane.png`.
- **A screenshot:** copied to the clipboard just before FIL-05, of a part of the screen holding nothing real, such as the browser's empty new tab page: on a Mac, press Shift+Ctrl+Cmd+4 and drag across it; on Windows, press Windows+Shift+S and drag across it.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the column menu. This test adds:

- **Papers row:** the **Papers** row under **Columns** in Samuel Richter's details, which FIL-01 adds.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### FIL-01: A Files Column Is Added

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `ABF1` Select **New column**, type `Papers` in **Name**, choose **Files** in **Type**, then select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Papers** column is at the right end of the table, with a hollow yellow dot before its name.
  - **Notes:**

### FIL-02: Files Are Added in a Person's Details

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FIL-01.

**Preconditions:** As FIL-01, with the **Papers** column added. Samuel Richter's details open.

- [ ] `C361` Look at the Papers row.
  - **Expected:**
    - It reads **None**, dimmed.
    - An **Add files** button is under it.
  - **Notes:**

- [ ] `CB87` Select **Add files**.
  - **Expected:**
    - The browser's file chooser opens.
    - It offers only the types a Files column takes.
  - **Notes:**

- [ ] `514E` Choose `site-survey.pdf` and `crane.png` together.
  - **Expected:**
    - The Papers row lists `crane.png`.
    - Under it, the row lists `site-survey.pdf`.
    - Each name is on a line of its own.
    - A **⋯** button is beside each name.
    - The row is marked as a draft.
  - **Notes:**

- [ ] `4594` Point at Samuel Richter's Papers cell in the table.
  - **Expected:**
    - The cell reads `crane.png, site-survey.pdf`.
    - Its tip lists `crane.png`.
    - Under it, the tip lists `site-survey.pdf`.
  - **Notes:**

### FIL-03: A File Downloads Whole

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FIL-01.

**Preconditions:** As FIL-02, with both files added.

- [ ] `26F9` Open `site-survey.pdf`'s **⋯**, then select **Download**.
  - **Expected:**
    - The browser downloads `site-survey.pdf`.
    - It opens in the computer's PDF viewer.
    - It is the same as the file chosen.
  - **Notes:**

- [ ] `3319` Open `crane.png`'s **⋯**, then select **Download**.
  - **Expected:**
    - The browser downloads `crane.png`.
    - It opens as the same picture as the file chosen.
  - **Notes:**

### FIL-04: Removing a File Asks First

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FIL-01.

**Preconditions:** As FIL-03.

- [ ] `3D90` Open `crane.png`'s **⋯**, then select **Remove file…**.
  - **Expected:**
    - A question opens, titled **Remove crane.png?**.
    - It reads **It can't be brought back once approved.**
    - **Remove** is red.
  - **Notes:**

- [ ] `A29E` Select **Remove**.
  - **Expected:**
    - The question closes.
    - The Papers row lists only `site-survey.pdf`.
  - **Notes:**

### FIL-05: A Pasted Screenshot Is Added

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FIL-01.

**Preconditions:** As FIL-04, with Samuel Richter's details closed, and the screenshot copied to the clipboard, as [Test Environment](#test-environment) sets out.

- [ ] `93C9` Select Samuel Richter's Papers cell in the table.
  - **Expected:**
    - The cell is selected.
    - A pencil shows at the cell's right.
  - **Notes:**

- [ ] `22B9` Press Cmd+V on a Mac, or Ctrl+V on Windows.
  - **Expected:** The cell reads `Screenshot`, today's date as year, month and day, `at`, and the time of the paste as hours, minutes and seconds, such as `Screenshot 2026-12-03 at 14.05.32.png`, then `, site-survey.pdf`.
  - **Notes:**

- [ ] `E078` Press Enter.
  - **Expected:**
    - Samuel Richter's details open.
    - Focus is on **Add files**, in the Papers row.
    - The Papers row lists the screenshot's name first.
    - Under it, the row lists `site-survey.pdf`.
  - **Notes:**

- [ ] `6E4B` Open the screenshot's **⋯**, then select **Download**.
  - **Expected:**
    - The browser downloads the screenshot.
    - It opens as the same picture as the one copied.
  - **Notes:**

### FIL-06: An Image Opens in a Preview

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FIL-01.

**Preconditions:** As FIL-05, with Samuel Richter's details open and the screenshot in the Papers row.

- [ ] `5C1A` In the Papers row, select the screenshot's name.
  - **Expected:**
    - A panel opens under Samuel Richter's details, titled with the screenshot's name.
    - It shows the screenshot, as wide as the panel.
    - A **Download** button is at its foot.
    - A button with four corners pointing out, and a **×**, are at its top right.
  - **Notes:**

- [ ] `D7E2` Select the button with four corners at the screenshot's panel's top right.
  - **Expected:**
    - The screenshot's panel takes the whole height beside the table.
    - Samuel Richter's details are hidden.
    - The button shows four corners pointing in.
  - **Notes:**

- [ ] `2A96` Select **Download** at the foot of the screenshot's panel.
  - **Expected:**
    - The browser downloads the screenshot.
    - It opens as the same picture as the one copied.
  - **Notes:**

- [ ] `F03C` Press Esc.
  - **Expected:**
    - The screenshot's panel closes.
    - Samuel Richter's details stay open.
  - **Notes:**

- [ ] `7A3D` Narrow the browser window to about 700 pixels wide.
  - **Expected:** Samuel Richter's details cover the screen.
  - **Notes:**

- [ ] `9E10` In the Papers row, select the screenshot's name.
  - **Expected:**
    - The screenshot's panel covers the screen.
    - It has a **×** at its top right, and no button with four corners.
  - **Notes:**

### FIL-07: A PDF Opens in a Preview

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FIL-01.

**Preconditions:** As FIL-06, with the browser window back to its full width, the screenshot's panel closed, and Samuel Richter's details open.

- [ ] `37DA` In the Papers row, select `site-survey.pdf`.
  - **Expected:**
    - A panel opens under Samuel Richter's details, titled `site-survey.pdf`.
    - It shows the PDF's first page, as wide as the panel.
    - The page reads as it does in the computer's PDF viewer.
    - A **Download** button is at its foot.
  - **Notes:**

- [ ] `0CC3` Scroll down in the `site-survey.pdf` panel to its end.
  - **Expected:**
    - Each page of the PDF shows, one under another, in order.
    - Each is as wide as the panel.
    - Samuel Richter's details stay where they were.
  - **Notes:**

- [ ] `DC4C` Select the PDF's last page, then press the Up arrow until the panel stops scrolling.
  - **Expected:** The panel scrolls back up to the top of the first page.
  - **Notes:**

- [ ] `5281` Select **Download** at the foot of the `site-survey.pdf` panel.
  - **Expected:**
    - The browser downloads `site-survey.pdf`.
    - It opens in the computer's PDF viewer.
  - **Notes:**

- [ ] `9139` Press Esc.
  - **Expected:**
    - The `site-survey.pdf` panel closes.
    - Samuel Richter's details stay open.
  - **Notes:**
