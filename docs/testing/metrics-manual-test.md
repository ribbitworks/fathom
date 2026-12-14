---
title: "Manual Test: Metrics, Frozen Columns, and Column Widths on the People Table"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/views.ts", "packages/shared/src/views.ts"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-14"
---

# Manual Test: Metrics, Frozen Columns, and Column Widths on the People Table

## Scope

Verifies how the People table's Metrics panel looks and reads: breaking people down by one column or two, live figures beside drafts, resizing the panel, and the panel on a narrow screen. Also verifies that frozen columns stay in view while the table scrolls sideways, and that columns are made wider and narrower by dragging.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with:

- A browser window that can be made narrower than 768 pixels.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data), and two of its own.

### Show Live Only

1. Select the **Draft** button above the table, next to the search box.
2. Select **Live only**.
3. Press Esc to close the menu.

### Show Departed

The figures this test expects count people who have left too.

1. Select **Views** above the table.
2. If **Show departed** has no tick, select it; otherwise press Esc.

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the Draft menu and the column menu. This test adds:

- **Metrics panel:** the panel titled **Metrics** that opens on the right of the People table.
- **Count line:** the line under the panel's title saying how many people and planned hires it counts, such as "150 people and 10 planned hires".
- **Panel edge:** the strip between the table and the Metrics panel. A blue line shows on it when the pointer is over it.
- **Column edge:** the right edge of a column's name in the People table's header. A short blue line shows on it when the pointer is over it.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data, then sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### METRICS-01: The Panel Opens and Closes

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** **People** page open from the left-hand menu.

- [ ] `F1CC` Select **Metrics** above the table.
  - **Expected:**
    - The Metrics panel opens on the right.
    - The table narrows beside it.
    - **Break down by** reads "Choose a column".
  - **Notes:**

- [ ] `FAFE` Press Esc.
  - **Expected:**
    - The panel closes.
    - The **Metrics** button has the keyboard focus.
  - **Notes:**

- [ ] `4AD4` Open the **Position** column menu, and select **Metrics**.
  - **Expected:**
    - The panel opens.
    - **Break down by** is set to **Position**.
    - It shows a row for each position.
  - **Notes:**

**Afterwards:** Open the **Views** menu above the table and select **Clear view**.

### METRICS-02: One Column Is Counted With Shares

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account METRICS-01 ended with.

**Preconditions:** **People** page open. Live only shown: run Show Live Only. Departed shown: run Show Departed.

- [ ] `E924` Select **Metrics**.
  - **Expected:** The Metrics panel opens.
  - **Notes:**

- [ ] `014F` Set **Break down by** to **Position**.
  - **Expected:**
    - The count line says how many people and planned hires it counts, such as "150 people and 10 planned hires".
    - A table's columns are headed **Position**, **Count** and **Share**.
    - Its rows name, from top to bottom, 'Employee', 'Manager', 'Software Engineer', 'Test Engineer', 'SDET', 'Engineering Manager' and 'Architect', each with its count and its share, such as "46.9%".
    - 'Architect' reads "0" and "0%".
    - Set apart under the rest, the **All** row's count is the count line's people and planned hires added together, and its share "100%".
    - A green dot is before some figures; none has a second figure under it.
  - **Notes:**

- [ ] `A63D` Point at a green dot before a figure.
  - **Expected:** A tip reads "Live. A change is waiting for approval."
  - **Notes:**

### METRICS-03: Two Columns Are Crossed

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account METRICS-02 ended with.

**Preconditions:** As METRICS-02, with the panel open.

- [ ] `9EC3` Set **and by** to **Site**.
  - **Expected:**
    - A table headed **Position by Site** shows.
    - It has a column for each site and an **All** column.
    - It has a row for each position and an **All** row.
    - The columns are headed, in order, **Kestrel Bay**, **Northmere**, **Ashgrove**, **Corran Quay**, **Empty**, for the planned hires with no site, and **All**.
    - In the **All** row, the **All** column reads the same count as the **All** row did in METRICS-02 `014F`.
    - **Count** is selected above the table.
  - **Notes:**

### METRICS-04: Metrics Follow the Filters

Proved by automated tests in `apps/web/src/metrics-panel.test.tsx`.

### METRICS-05: Metrics Show Live Figures Beside Drafts

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account METRICS-03 ended with.

**Preconditions:** **People** page open, with **Drafts & Live** chosen in the Draft menu. Departed shown: run Show Departed. Metrics panel open.

- [ ] `C7A8` Set **Break down by** to **Grade**.
  - **Expected:** **Break down by** reads **Grade**.
  - **Notes:**

- [ ] `04C1` Set **and by** to **Nothing more**.
  - **Expected:**
    - The table's columns are headed **Grade**, **Count** and **Share**, with a row for each grade.
    - Where a draft changes a row's count, the count is semibold, after a yellow dot, with a dimmed figure under it, after a green dot.
    - The figures of rows no draft changes are in regular weight, with no dot.
  - **Notes:**

- [ ] `1CE8` Point at a yellow dot before a count.
  - **Expected:** A tip reads "A change is waiting for approval."
  - **Notes:**

### METRICS-06: The Panel Is Resized

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account METRICS-05 ended with.

**Preconditions:** **People** page open, with the Metrics panel open.

- [ ] `E9A6` Drag the panel edge to the left.
  - **Expected:**
    - The panel widens with the pointer.
    - The table narrows with the pointer.
  - **Notes:**

- [ ] `2F43` Select the **Metrics** title at the top of the panel.
  - **Expected:**
    - The panel stays open.
    - Its width does not change.
  - **Notes:**

- [ ] `B603` Press Shift+Tab once.
  - **Expected:** A blue line shows on the panel edge.
  - **Notes:**

- [ ] `AFF6` Press the Right arrow key three times.
  - **Expected:** The panel narrows a little with each press.
  - **Notes:**

- [ ] `835B` Reload the page.
  - **Expected:** The panel opens again at the width it was left.
  - **Notes:**

- [ ] `7E4D` Set **Break down by** to the column whose name is longest in its list.
  - **Expected:**
    - **Break down by** shows as much of the column's name as fits.
    - The panel's width does not change.
  - **Notes:**

- [ ] `E05B` Point at the first row of the table, and select its details button.
  - **Expected:**
    - The person's details open at the top of the panel.
    - The Metrics panel is under them.
  - **Notes:**

- [ ] `6A1F` Select the Metrics panel's close button, an **×** at its top right.
  - **Expected:**
    - The Metrics panel closes.
    - The person's details stay open.
    - The panel's width does not change, while the Metrics panel closes or after.
  - **Notes:**

### METRICS-07: Metrics Are Kept in Saved Views

Proved by automated tests in `apps/web/src/table-view.test.ts`, `apps/web/src/views-menu.test.ts` and `apps/web/e2e/metrics.test.ts`.

### METRICS-08: The Panel Covers a Narrow Screen

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account METRICS-06 ended with.

**Preconditions:** **People** page open, with the Metrics panel open.

- [ ] `73AB` Make the browser window narrower than 768 pixels.
  - **Expected:**
    - The panel covers the page below the top bar.
    - The panel edge is gone.
  - **Notes:**

- [ ] `4BC4` Press Tab repeatedly.
  - **Expected:** The focus moves only among the panel's controls, never to the table behind it.
  - **Notes:**

### METRICS-09: Frozen Columns Stay in View While the Table Scrolls Sideways

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account METRICS-08 ended with.

**Preconditions:** Browser window at least 1,440 pixels wide. **People** page open from the left-hand menu, with the Metrics panel closed.

- [ ] `62ED` Look at the right edge of the **Name** column.
  - **Expected:** A thin grey line runs down the right edge of **Name**, header included.
  - **Notes:**

- [ ] `F636` Scroll the table sideways to the right.
  - **Expected:**
    - As the table scrolls, the other columns pass under **Name**, which stays in place.
    - A soft shadow shows to the right of the line.
  - **Notes:**

- [ ] `D811` Open the **ID** column menu, and select **Freeze up to this column**.
  - **Expected:** The line moves to the right edge of **ID**.
  - **Notes:**

- [ ] `524B` Scroll the table sideways to the right.
  - **Expected:**
    - **Name** and **ID** stay in place.
    - The shadow is beside them.
  - **Notes:**

- [ ] `AF04` Scroll the table down.
  - **Expected:**
    - **Name** and **ID** stay in place.
    - The shadow is beside them.
    - The header row stays at the top.
    - Rows tinted faint yellow or faint red for a draft keep their tint in the frozen columns.
    - Each line between rows is one thin line running straight across the frozen columns into the others.
    - The dashed line between a draft row and its light green Live row is dashed all the way across.
  - **Notes:**

- [ ] `F86C` Scroll the table sideways back to the left.
  - **Expected:**
    - Nothing from the columns underneath shows through.
    - The line and shadow are visible while the table scrolls.
  - **Notes:**

- [ ] `A6FF` Open the **ID** column menu, and select **Unfreeze columns**.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `BC87` Scroll the table sideways to the right.
  - **Expected:**
    - **Name** and **ID** scroll away with the other columns.
    - No line or shadow is beside any column.
  - **Notes:**

- [ ] `D2D1` Open **Views**.
  - **Expected:**
    - The menu shows **Unfrozen**.
    - **Unfrozen** has an **×**.
    - **Unfrozen** is set apart from the items around it.
  - **Notes:**

**Afterwards:** In the open **Views** menu, select **Clear view**.

### METRICS-10: Columns Are Made Wider and Narrower

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account METRICS-09 ended with.

**Preconditions:** Browser window at least 1,440 pixels wide. **People** page open, with the Metrics panel closed.

- [ ] `8D72` Drag the column edge of **Name** to the left as far as it goes.
  - **Expected:**
    - **Name** narrows smoothly with the pointer.
    - **Name** stops at about five characters wide.
    - Names that no longer fit end in "…".
    - Every row stays one line tall.
  - **Notes:**

- [ ] `4DF2` Point at a person's row.
  - **Expected:**
    - The details button and a **⋯** show at the right end of their **Name** cell.
    - The name stops short of them.
    - The name ends in "…".
    - The row stays one line tall.
  - **Notes:**

- [ ] `70BC` Drag the column edge of **Name** to the right as far as it goes.
  - **Expected:**
    - **Name** widens with the pointer.
    - **Name** stops when it takes about half the table's width.
  - **Notes:**

- [ ] `5AE1` Look at the **Onboarding** column.
  - **Expected:**
    - **Onboarding** is about 15 characters wide.
    - Each note is cut short with "…".
  - **Notes:**

- [ ] `9F15` Drag the column edge of **Onboarding** to the right by about the width of the column.
  - **Expected:** More of each note shows.
  - **Notes:**

- [ ] `AA26` Select the **ID** column's name.
  - **Expected:** The **ID** column menu opens.
  - **Notes:**

- [ ] `01F6` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `F2D3` Press Shift+Alt+Right arrow three times (Shift+Option+Right arrow on a Mac).
  - **Expected:**
    - **ID** widens a little with each press.
    - **ID** stays where it is.
  - **Notes:**

- [ ] `D326` Open the **Site** column menu.
  - **Expected:** Lines split the menu into groups, from top to bottom:
    - **Site**
    - **Copy link**
    - The two sorts
    - **Filter…** and **Metrics**
    - **Freeze up to this column**, **Unfreeze columns**, **Wider**, **Narrower**, **Move left**, **Move right** and **Hide column**
    - **Edit column…** and **Remove column**
    - **Change class…**, greyed out, with "This column takes its list's class" under it
  - **Notes:**

- [ ] `CEDF` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `20C4` Open the Views menu.
  - **Expected:**
    - The menu shows **Widths: Name, ID, Onboarding**.
    - **Widths: Name, ID, Onboarding** has an **×**.
    - **Widths: Name, ID, Onboarding** is set apart from the items around it.
  - **Notes:**

**Afterwards:** In the open **Views** menu, select **Clear view**.
