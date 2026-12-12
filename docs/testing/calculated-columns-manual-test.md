---
title: "Manual Test: Calculated Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-12"
---

# Manual Test: Calculated Columns

## Scope

Verifies what only a person can judge of calculated columns: on the People table, how the column dialog offers a Calculated date's and duration's Start, Add and End, how a pair that could never change is refused, and how worked-out days and lengths read in cells; on Proposals, Features and Activities, how a Calculated team size and end date read, with their tips, how the dialog offers their inputs, and who sees them.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Product Manager:** `product.manager@fathom.test`, shown in Fathom as "Product Manager"
- **Feature Lead:** `feature.lead@fathom.test`, shown in Fathom as "Feature Lead"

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

- [ ] `F0E5` Select **New column**, type `Kick-off` in **Name**, and open **Type**.
  - **Expected:** **Calculated date** and **Calculated duration** are last in the list.
  - **Notes:**

- [ ] `631B` Choose **Calculated date**, then open **Start**.
  - **Expected:**
    - **Start** and **End** come first under a **Date columns** heading, then **Award**.
    - **A fixed date** follows, then **Today**, last.
    - **Required** isn't shown.
  - **Notes:**

- [ ] `5D02` Choose **A fixed date**, type `20270531` in **Start date**, then choose **A fixed duration** in **Add**, type `10` in **Duration** and choose **Working days** beside it.
  - **Expected:** **Start date** reads "2027-05-31", and **Duration** reads "10", with **Working days** beside it.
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

- [ ] `5CFC` In the first row, type `20990112` in the Award cell and `1 wk` in the After cell, pressing Enter after each.
  - **Expected:**
    - The Kick-off cell reads "Jan 18, 2099".
    - It has a hollow violet dot before it.
  - **Notes:**

- [ ] `CCAB` In the second row, type `-2 wk` in the After cell and press Enter.
  - **Expected:** The Kick-off cell reads "Award − 2 wk", in grey italics.
  - **Notes:**

- [ ] `BCC1` Look at the first row's Award to delivery cell.
  - **Expected:** "Today is before Award" reads in red, since the award is after today.
  - **Notes:**

- [ ] `25D7` In the second row, type `20260901` in the Award cell and press Enter.
  - **Expected:** The second row's Award to delivery cell reads the days from Sep 1, 2026 to today, both counted, followed by "d".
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
    - A tip reads the row's Kick-off and Delivery dates joined by " to ".
    - The year shows once when both dates share it.
    - After the dates, the tip reads ": ", a whole number, then " working days at 6.4 h a working day each", such as "Apr 30 to Oct 27, 2027: 128 working days at 6.4 h a working day each".
    - No sentence naming a buffer follows.
  - **Notes:**

- [ ] `E022` Point at the 'Harbour Cranes Upgrade' row's Finish cell.
  - **Expected:** A tip reads the row's Kick-off date, then " + Effort ÷ (2 × 6.4 h a working day)", such as "Mar 11, 2027 + Effort ÷ (2 × 6.4 h a working day)".
  - **Notes:**

- [ ] `A24A` In the 'Harbour Cranes Upgrade' row, clear the Team size cell, type `4` and press Enter.
  - **Expected:**
    - The Finish cell reads an earlier date than before.
    - It has a hollow violet dot before it.
  - **Notes:**

### CALC-04: The Dialog Offers a Team's Inputs

**Account:** Product Manager, `product.manager@fathom.test`, the same as CALC-03.

**Preconditions:** As CALC-03, on the **Proposals** tab.

- [ ] `E10C` Select **New column**.
  - **Expected:** A **New column** dialog opens.
  - **Notes:**

- [ ] `3FF5` Type `Wrap-up` in **Name**.
  - **Expected:** **Name** reads "Wrap-up".
  - **Notes:**

- [ ] `0837` Open **Type**.
  - **Expected:** **Calculated team size** and **Calculated end date** are last in the list.
  - **Notes:**

- [ ] `8121` Choose **Calculated end date**.
  - **Expected:** **Start**, **Effort** and **Team size** fields follow **Type**, each empty.
  - **Notes:**

- [ ] `2896` Open **Start**.
  - **Expected:**
    - **Kick-off**, **Delivery** and **Finish** come first, under a **Date columns** heading.
    - **A fixed date** follows, then **Today**, last.
  - **Notes:**

- [ ] `FBD9` Choose **Kick-off**.
  - **Expected:** **Start** reads "Kick-off".
  - **Notes:**

- [ ] `DB3A` Open **Effort**.
  - **Expected:** **Effort** is the only choice, under an **Effort columns** heading.
  - **Notes:**

- [ ] `D869` Choose **Effort** in the list.
  - **Expected:** The **Effort** field reads "Effort".
  - **Notes:**

- [ ] `03A0` Open **Team size**.
  - **Expected:**
    - **Team size** comes first, under a **Number columns** heading.
    - **Team needed** follows, under a **Calculated team size** heading.
    - **A fixed number** is last.
  - **Notes:**

- [ ] `1639` Choose **A fixed number**.
  - **Expected:** An empty **People** field shows under **Team size**.
  - **Notes:**

- [ ] `24E1` Select **Add column**.
  - **Expected:**
    - The dialog stays open.
    - "People needed" shows in red under **People**.
  - **Notes:**

- [ ] `F7E7` Type `2.5` in **People**.
  - **Expected:** "People needed" is no longer shown.
  - **Notes:**

- [ ] `9CF7` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Wrap-up** column is at the right end of the table.
    - The 'Cabin Wi-Fi Refresh' and 'Harbour Cranes Upgrade' rows' Wrap-up cells each read a date.
  - **Notes:**

### CALC-05: A Team Size From a Feature's Cycles

**Account:** Product Manager, `product.manager@fathom.test`, the same as CALC-04.

**Preconditions:** Signed in with this account, the **Features** page open from the left-hand menu.

- [ ] `6DCB` Select **New column**.
  - **Expected:** A **New column** dialog opens.
  - **Notes:**

- [ ] `8C6B` Type `Team check` in **Name**.
  - **Expected:** **Name** reads "Team check".
  - **Notes:**

- [ ] `C63F` Choose **Calculated team size** in **Type**.
  - **Expected:** **Start**, **End** and **Effort** fields follow **Type**, each empty.
  - **Notes:**

- [ ] `5D0B` Open **Start**.
  - **Expected:**
    - **Start cycle** and **Target cycle** come first, under a **Cycle columns** heading.
    - **Needed by** follows, under a **Month columns** heading.
    - **A fixed date** follows, then **Today**, last.
  - **Notes:**

- [ ] `CADE` Choose **Start cycle**.
  - **Expected:** **Start** reads "Start cycle".
  - **Notes:**

- [ ] `E34E` Open **End**.
  - **Expected:**
    - **Target cycle**, **A fixed date** and **Today** are among the choices.
    - **Start cycle** isn't offered.
  - **Notes:**

- [ ] `B17F` Choose **Target cycle** in **End**.
  - **Expected:** **End** reads "Target cycle".
  - **Notes:**

- [ ] `000A` Choose **Effort** in **Effort**.
  - **Expected:** **Effort** reads "Effort".
  - **Notes:**

- [ ] `4EFC` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Team check** column is at the right end of the table.
    - In the 'Barcode Scanning' row, its cell reads the same number as the **Team size** cell.
  - **Notes:**

### CALC-06: Only Roles That See the Planning Settings See a Team

**Account:** Feature Lead, `feature.lead@fathom.test`, changed from CALC-05.

**Preconditions:** Signed in with this account.

- [ ] `3CD0` Open **Projects** from the left-hand menu, select the **Proposals** tab, and scroll right to the end of the table.
  - **Expected:**
    - The last columns are **Kick-off**, **Delivery** and **Team size**, in that order.
    - No **Team needed** or **Finish** column is shown.
  - **Notes:**

- [ ] `8419` Open **Features** from the left-hand menu, select **New column**, then open **Type**.
  - **Expected:** **Calculated duration** is last in the list, with no **Calculated team size** or **Calculated end date**.
  - **Notes:**

**Afterwards:** Run Reset the Database.

### CALC-07: A Team Size From an Activity's Start

**Account:** Product Manager, `product.manager@fathom.test`, changed from CALC-06.

**Preconditions:** Signed in with this account, the **Activities** page open from the left-hand menu.

- [ ] `E15B` Select **New column**.
  - **Expected:** A **New column** dialog opens.
  - **Notes:**

- [ ] `2E9F` Type `Crew check` in **Name**.
  - **Expected:** **Name** reads "Crew check".
  - **Notes:**

- [ ] `D84A` Choose **Calculated team size** in **Type**.
  - **Expected:** **Start**, **End** and **Effort** fields follow **Type**, each empty.
  - **Notes:**

- [ ] `92C4` Open **Start**.
  - **Expected:**
    - **Start** and **Needed by** come first, under a **Month columns** heading.
    - **A fixed date** follows, then **Today**, last.
  - **Notes:**

- [ ] `3F8E` Choose **Start**.
  - **Expected:** **Start** reads "Start".
  - **Notes:**

- [ ] `6B3C` Choose **Needed by** in **End**.
  - **Expected:** **End** reads "Needed by".
  - **Notes:**

- [ ] `A52E` Choose **Effort** in **Effort**.
  - **Expected:** **Effort** reads "Effort".
  - **Notes:**

- [ ] `B6D1` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Crew check** column is at the right end of the table.
    - In the 'Data migration' row, its cell reads the same number as the **Team size** cell.
  - **Notes:**

**Afterwards:** Run Reset the Database.
