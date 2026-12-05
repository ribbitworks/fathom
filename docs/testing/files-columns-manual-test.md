---
title: "Manual Test: Files Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "apps/server/src/routes/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-05"
---

# Manual Test: Files Columns

## Scope

Verifies what only a person can judge of Files columns on the People table: the browser's file chooser, how files read in a person's details and cell, and a downloaded file opening in its own app.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with two files on the computer running the browser:

- **A PDF:** any PDF under 10 MB holding nothing real, named `site-survey.pdf`.
- **An image:** any PNG under 10 MB holding nothing real, named `crane.png`.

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

- [ ] `26F9` In the Papers row, select `site-survey.pdf`.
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
