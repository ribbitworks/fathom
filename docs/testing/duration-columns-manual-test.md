---
title: "Manual Test: Duration Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-14"
---

# Manual Test: Duration Columns

## Scope

Verifies what only a person can judge of Duration columns on the People table: how the column dialog offers a unit, how lengths read in cells, and how Show in changes them.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the column menu. This test adds:

- **Notice cell:** a cell in the **Notice** column, which DUR-01 adds at the right end of the People table; scroll right to reach it.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### DUR-01: The Dialog Offers a Duration Column with Its Unit

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `C3EF` Select **New column**, type `Notice` in **Name**, choose **Duration** in **Type**, then open **Unit**, under **Type**.
  - **Expected:** **Unit** offers **Calendar days**, **Working days**, **Weeks** and **Months**, in that order, with **Weeks** chosen.
  - **Notes:**

- [ ] `FB88` Choose **Weeks** in the open list, then select **Add column**.
  - **Expected:** A **Notice** column is at the right end of the table, each of its cells empty.
  - **Notes:**

### DUR-02: Lengths Read Well in Cells

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DUR-01.

**Preconditions:** As DUR-01, with the **Notice** column added.

- [ ] `E20E` In the first row's Notice cell, type `3 months` and press Enter.
  - **Expected:**
    - The cell reads "3 mo".
    - It has a hollow violet dot before it.
    - A light green Live row is under the row.
  - **Notes:**

- [ ] `7B7E` In the Notice cell of the second person's row, the row under the first row's Live row, type `10` and press Enter.
  - **Expected:** The cell reads "10 wk".
  - **Notes:**

- [ ] `BF20` In the Notice cell of the third person's row, under the second person's Live row, type `-5 wd` and press Enter.
  - **Expected:** The cell reads "−5 wd", with a minus sign as long as the digits are wide.
  - **Notes:**

### DUR-03: Show In Changes the Lengths' Unit

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DUR-02.

**Preconditions:** As DUR-02, with the three lengths typed.

- [ ] `15F1` Select the **Notice** header.
  - **Expected:**
    - Under **Show in**, **As typed** is ticked, then **Calendar days (d)**, **Working days (wd)**, **Weeks (wk)** and **Months (mo)**.
    - **Decimal places** follows.
  - **Notes:**

- [ ] `7A39` Choose **Weeks (wk)**.
  - **Expected:** The first three people's Notice cells, in the rows above their Live rows, read "13 wk", "10 wk" and "−1 wk".
  - **Notes:**

**Afterwards:** Run Reset the Database.
