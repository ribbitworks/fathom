---
title: "Manual Test: Calculated Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-01"
---

# Manual Test: Calculated Columns

## Scope

Verifies what only a person can judge of Calculated date and Calculated duration columns on the People table: how the column dialog offers their Start, Add and End, how a pair that could never change is refused, and how worked-out days and lengths read in cells.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the column menu. This test adds:

- **Award, After, Kick-off and Award to delivery cells:** cells in the columns of those names, which CALC-01 adds at the right end of the People table; scroll right to reach them.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### CALC-01: The Dialog Offers Start, Add and End

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu. Two columns added through **New column**: a **Date** column named `Award` and a **Duration** column named `After`, keeping its unit, **Weeks**.

- [ ] `F0E5` Select **New column**, type `Kick-off` in **Name**, and open **Type**.
  - **Expected:** **Calculated date** and **Calculated duration** are last in the list.
  - **Notes:**

- [ ] `631B` Choose **Calculated date**, then open **Start**.
  - **Expected:**
    - **Award** is listed under a **Date columns** heading.
    - **A fixed date** follows, then **Today**, last.
    - **Required** isn't shown.
  - **Notes:**

- [ ] `5D02` Choose **A fixed date**, type `20270531` in **Start date**, then choose **A fixed duration** in **Add** and type `10 wd` in **Duration**.
  - **Expected:** **Start date** reads "2027-05-31", and **Duration** reads "10 wd".
  - **Notes:**

- [ ] `D3FE` Select **Add column**.
  - **Expected:**
    - The dialog stays open.
    - "Start or Add needs to be a column" shows in red at the dialog's foot, above its buttons.
  - **Notes:**

- [ ] `4365` Choose **Award** in **Start** and **After** in **Add**, then select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Kick-off** column is at the right end of the table.
  - **Notes:**

- [ ] `627B` Select **New column**, type `Award to delivery` in **Name**, choose **Calculated duration** in **Type**, **Award** in **Start** and **Today** in **End**, then select **Add column**.
  - **Expected:** An **Award to delivery** column is at the right end of the table.
  - **Notes:**

### CALC-02: Worked-Out Days and Lengths Read Well

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as CALC-01.

**Preconditions:** As CALC-01, with the four columns added.

- [ ] `5CFC` In the first row, type `20270111` in the Award cell and `1 wk` in the After cell, pressing Enter after each.
  - **Expected:**
    - The Kick-off cell reads "Jan 17, 2027".
    - It has a hollow yellow dot before it.
  - **Notes:**

- [ ] `CCAB` In the second row, type `-2 wk` in the After cell and press Enter.
  - **Expected:** The Kick-off cell reads "Award − 2 wk", in grey italics.
  - **Notes:**

- [ ] `6C55` Select the first row's Kick-off cell and type `2027`.
  - **Expected:** Nothing is typed, and no editor opens.
  - **Notes:**

- [ ] `BCC1` Look at the first row's Award to delivery cell.
  - **Expected:** "Today is before Award" reads in red, since the award is after today.
  - **Notes:**

- [ ] `25D7` In the first row, type `20260901` in the Award cell and press Enter.
  - **Expected:** The Award to delivery cell reads the days from Sep 1, 2026 to today, both counted, followed by "d".
  - **Notes:**

- [ ] `4961` Select the **Award to delivery** header.
  - **Expected:**
    - Under **Show in**, **Calendar days (d)** is ticked, then **Working days (wd)**, **Weeks (wk)** and **Months (mo)**.
    - **As typed** isn't offered.
  - **Notes:**

**Afterwards:** Run Reset the Database.
