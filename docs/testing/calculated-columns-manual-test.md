---
title: "Manual Test: Calculated Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-14"
---

# Manual Test: Calculated Columns

## Scope

Verifies what only a person can judge of calculated columns:

- On the People table: how the column dialog groups a Calculated date's Start, how a pair that could never change is refused, and how worked-out days and lengths read in cells.
- On Proposals: how a Calculated team size and end date read, with their tips.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Product Manager:** `product.manager@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the column menu. This test adds:

- **Award, After, Kick-off and Award to delivery cells:** cells in the columns of those names, which CALC-01 adds at the right end of the People table; scroll right to reach them.
- **Team needed and Finish cells:** cells in the seeded columns of those names, at the right end of the Proposals table, as [Development Setup](../design/development-setup.md) lists; scroll right to reach them.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### CALC-01: The Dialog Offers Start, Add and End

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu. Two columns added through **New column**: a **Date** column named `Award` and a **Duration** column named `After`, keeping its unit, **Weeks**.

- [ ] `631B` Select **New column**, type `Kick-off` in **Name**, choose **Calculated date** in **Type**, then open **Start**.
  - **Expected:**
    - **Start** and **End** come first under a **Date columns** heading, then **Award**.
    - **A fixed date** follows, then **Today**, last.
    - **Required** isn't shown.
  - **Notes:**

- [ ] `5D02` Choose **A fixed date**, type `20270531` in **Start date**, then choose **A fixed duration** in **Add**, type `10` in **Duration** and choose **Working days** beside it.
  - **Expected:** **Duration** reads `10`, with **Working days** beside it.
  - **Notes:**

- [ ] `D3FE` Select **Add column**.
  - **Expected:**
    - The dialog stays open.
    - "Start or Add needs to be a column." shows in red at the dialog's foot, above its buttons.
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

- [ ] `5CFC` In the first row, type `20990112` in the Award cell and `1 wk` in the After cell, pressing Enter after each.
  - **Expected:**
    - The Kick-off cell reads "Jan 18, 2099".
    - It has a hollow violet dot before it.
  - **Notes:**

- [ ] `CCAB` In the second person's row, the row under the first row's Live row, type `-2 wk` in the After cell and press Enter.
  - **Expected:**
    - The Kick-off cell reads "Award − 2 wk", in grey italics, after a hollow violet dot.
    - At the column's starting width it is cut short, such as "Award − 2 ...".
  - **Notes:**

- [ ] `5D8E` Drag the right edge of the **Kick-off** header to widen the column.
  - **Expected:** The cell reads "Award − 2 wk" whole.
  - **Notes:**

- [ ] `BCC1` Look at the first row's Award to delivery cell.
  - **Expected:** "Today is before Award" reads in red.
  - **Notes:**

- [ ] `4961` Select the **Award to delivery** header.
  - **Expected:**
    - Under **Show in**, **Calendar days (d)** is ticked, then **Working days (wd)**, **Weeks (wk)** and **Months (mo)**.
    - **As typed** isn't offered.
  - **Notes:**

**Afterwards:** Run Reset the Database.

### CALC-03: A Team Size and an End Date Read Well

**Account:** Product Manager, `product.manager@fathom.test`, changed from CALC-02.

**Preconditions:** Signed in with this account, after Reset the Database at the end of CALC-02.

- [ ] `A811` Open **Projects** from the left-hand menu, select the **Proposals** tab, and scroll right to the end of the table.
  - **Expected:**
    - The last columns are **Kick-off**, **Delivery**, **Team size**, **Team needed** and **Finish**, in that order.
    - In the 'Cabin Wi-Fi Refresh' row, the Team needed cell reads a number with one decimal place, and the Finish cell is empty.
    - In the 'Harbour Cranes Upgrade' row, the Finish cell reads a date, and the Team needed cell is empty.
  - **Notes:**

- [ ] `0432` Point at the 'Cabin Wi-Fi Refresh' row's Team needed cell.
  - **Expected:**
    - A tip reads the row's Kick-off and Delivery dates joined by " to ", then ": ", a whole number, then " working days at 6.4 h a working day each", such as "Apr 30 to Oct 27, 2027: 128 working days at 6.4 h a working day each".
    - Nothing follows it.
  - **Notes:**

- [ ] `E022` Point at the 'Harbour Cranes Upgrade' row's Finish cell.
  - **Expected:** A tip reads the row's Kick-off date, then " + Effort ÷ (2 × 6.4 h a working day)", such as "Mar 11, 2027 + Effort ÷ (2 × 6.4 h a working day)".
  - **Notes:**

- [ ] `A24A` In the 'Harbour Cranes Upgrade' row, clear the Team size cell, type `4` and press Enter.
  - **Expected:**
    - The Finish cell reads an earlier date than before.
    - It has a hollow violet dot before it.
  - **Notes:**

**Afterwards:** Run Reset the Database.

### CALC-04: The Dialog Offers a Team's Inputs

Proved by automated tests in `apps/web/src/team-fields.test.tsx` and `apps/web/e2e/calculated-team-size.test.ts`.

### CALC-05: A Team Size From a Feature's Cycles

Proved by automated tests in `apps/web/src/team-fields.test.tsx`, `apps/web/e2e/calculated-team-size.test.ts` and `apps/server/src/calculated-team-size-columns.test.ts`.

### CALC-06: Only Roles That See the Planning Settings See a Team

Proved by automated tests in `apps/web/src/team-fields.test.tsx` and `apps/web/src/added-columns.test.ts`.

### CALC-07: A Team Size From an Activity's Start

Proved by automated tests in `apps/web/src/team-fields.test.tsx` and `apps/server/src/calculated-team-size-columns.test.ts`.
