---
title: "Manual Test: Duration Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-01"
---

# Manual Test: Duration Columns

## Scope

Verifies what only a person can judge of Duration columns on the People table: how the column dialog offers the type and its unit, how lengths read in cells and when refused, how Show in changes them, and how sorting and filtering by length look.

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

- [ ] `8E99` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**

- [ ] `5AD5` Open **Type**.
  - **Expected:** **Duration** is listed after **Date**.
  - **Notes:**

- [ ] `AE8A` Choose **Duration**.
  - **Expected:**
    - A **Unit** field shows under **Type**, reading **Weeks**.
    - **Class** and **Required** are shown.
  - **Notes:**

- [ ] `C3EF` Open **Unit**.
  - **Expected:** It offers **Calendar days**, **Working days**, **Weeks** and **Months**, in that order.
  - **Notes:**

- [ ] `1D50` Close the list, and type `Notice` in **Name**.
  - **Expected:** **Name** holds `Notice`, and **Unit** still reads **Weeks**.
  - **Notes:**

- [ ] `FB88` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Notice** column is at the right end of the table.
    - Its cells are empty.
  - **Notes:**

### DUR-02: Lengths Read Well in Cells

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DUR-01.

**Preconditions:** As DUR-01, with the **Notice** column added.

- [ ] `E20E` In the first row's Notice cell, type `3 months` and press Enter.
  - **Expected:**
    - The cell reads "3 mo".
    - It has a hollow yellow dot before it.
  - **Notes:**

- [ ] `7B7E` In the second row's Notice cell, type `10` and press Enter.
  - **Expected:** The cell reads "10 wk".
  - **Notes:**

- [ ] `BF20` In the third row's Notice cell, type `-5 wd` and press Enter.
  - **Expected:** The cell reads "−5 wd", with a minus sign as long as the digits are wide.
  - **Notes:**

- [ ] `00E9` In the fourth row's Notice cell, type `1.5 mo` and press Enter.
  - **Expected:**
    - The cell stays open.
    - It is outlined in red.
    - "Type a whole number for Notice, such as 2 wk" shows in red under the row, in its first cell.
  - **Notes:**

- [ ] `B24A` Press Esc.
  - **Expected:** The cell is empty again.
  - **Notes:**

### DUR-03: Show In, Sorting and Filtering by Length

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DUR-02.

**Preconditions:** As DUR-02, with the three lengths typed.

- [ ] `15F1` Select the **Notice** header.
  - **Expected:**
    - The menu offers **Lowest first** and **Highest first**.
    - Under **Show in**, **As typed** is ticked, then **Calendar days (d)**, **Working days (wd)**, **Weeks (wk)** and **Months (mo)**.
    - **Decimal places** follows, with **1** ticked.
  - **Notes:**

- [ ] `7A39` Choose **Weeks (wk)**.
  - **Expected:** The three cells read "13 wk", "10 wk" and "−1 wk".
  - **Notes:**

- [ ] `6F0F` Select the **Notice** header, then **Highest first**.
  - **Expected:**
    - Among the rows marked as drafts, **Notice** reads "13 wk", then "10 wk", then "−1 wk" from the top.
    - Rows with no length come after them.
  - **Notes:**

- [ ] `3DDF` Select the **Notice** header, then **Filter…**, and type `3 mo` in **At least in weeks**.
  - **Expected:**
    - Only the row reading "13 wk" is shown.
    - The filter's pill reads "Notice: at least 3 mo".
  - **Notes:**

- [ ] `463F` Type `2 wk` in **At most in weeks**.
  - **Expected:**
    - "Type 3 mo or more" shows in red under **At most in weeks**.
    - No filter pill is shown, and every row is shown again.
  - **Notes:**

**Afterwards:** Run Reset the Database.
