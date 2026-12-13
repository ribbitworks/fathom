---
title: "Manual Test: Exports"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**"]
dependencies: ["docs/standards/testing.md", "docs/design/visual-design.md"]
last_updated: "2026-12-13"
---

# Manual Test: Exports

## Scope

Verifies what only a person can judge of exporting a table: the Export menu, the question asked before exporting Personal data, Drafts' What changes and Reason counted as every class the role sees, how a saved file reads when opened in a spreadsheet, and what the page says of rows a role can't see.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, and a spreadsheet application, such as Excel, Numbers or LibreOffice Calc, to open the files saved.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Director:** `engineering.director@fathom.test`, who sees Personal and Confidential data
- **Administrator:** `fathom.administrator@fathom.test`, shown in Fathom as "Fathom Administrator", who sees the access history
- **Product Manager:** `product.manager@fathom.test`
- **Team Member:** `team.member@fathom.test`, who doesn't see Personal data, so misses people who haven't started yet
- **Engineering Manager:** `engineering.manager@fathom.test`, who sees Capacity

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Export button:** the button showing an arrow pointing down onto a line, at the right of the page's heading, before the page's main button, such as **New person**. Pointing at it shows **Export**.
- **Save dialog:** the browser's own dialog asking where to save a file. Chrome and Edge always open it for an export; Safari and Firefox open it only when their settings ask before each download, and otherwise save to the Downloads folder. Safari may first ask "Do you want to allow downloads on "localhost"?"; select **Allow**.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

Run EXP-01 in Chrome or Edge, and EXP-02 in Safari or Firefox where one is at hand.

### EXP-01: Exporting Personal and Confidential Data Asks First and Is Recorded

**Account:** Engineering Director, `engineering.director@fathom.test`; the first test case. Step `D942` signs in as another account.

**Preconditions:** Signed in with this account, in Chrome or Edge. **People** page open from the left-hand menu.

- [ ] `80D3` Select the Export button.
  - **Expected:** A menu opens listing **CSV file** and **TSV file**.
  - **Notes:**

- [ ] `BA09` Choose **CSV file**.
  - **Expected:**
    - A dialog titled "Export Confidential and Personal data?" opens.
    - It reads "This file holds Confidential data (Hiring plan, Compensation band, Performance rating) and Personal data (", the columns holding Personal data, including **Start** and **End**, then ")."
    - **Confidential** is in red and **Personal** in orange, both in semibold, and the column names are in semibold.
    - It offers **Cancel** and **Export**.
  - **Notes:**

- [ ] `C4A6` Press Esc.
  - **Expected:** The dialog closes, and no Save dialog opens.
  - **Notes:**

- [ ] `3D75` Choose **CSV file** from the Export button's menu.
  - **Expected:** The same dialog opens.
  - **Notes:**

- [ ] `F3D0` Select **Export**.
  - **Expected:** The Save dialog opens, with the name `fathom_people_engineering-director_drafts-and-live_` and today's date, such as `fathom_people_engineering-director_drafts-and-live_2027-03-31.csv`.
  - **Notes:**

- [ ] `65AA` Select **Save** in the Save dialog.
  - **Expected:** The export dialog closes, and the file is saved where chosen.
  - **Notes:**

- [ ] `24E9` Open the file in the spreadsheet application.
  - **Expected:**
    - The first row holds the column headings: **As on**, **Draft**, **Change**, then the People table's columns, in the order it shows them.
    - **As on** holds today's date on every row, such as "2027-03-31".
    - '西尾 亮', who has a draft, is on two rows: the first with "Yes" in **Draft** and "Changed" in **Change**, the second with **Draft** and **Change** empty.
    - A person without a draft is on one row, with **Draft** and **Change** empty.
    - Names in other scripts, such as '西尾 亮', read as they do in Fathom.
    - Start and End dates read as digits, such as "2027-03-31", or as the spreadsheet shows dates.
    - Each Onboarding note is in one cell, its lines kept.
  - **Notes:**

- [ ] `D942` Sign out, and sign in as the Administrator, `fathom.administrator@fathom.test`.
  - **Expected:** Fathom opens for the Administrator.
  - **Notes:**

- [ ] `55F5` Select the **Access history** page in the left-hand menu.
  - **Expected:**
    - The newest entry starts "Fathom Administrator (`fathom.administrator@fathom.test`) signed in".
    - The entry under it starts "Engineering Director (`engineering.director@fathom.test`) exported: People", then names the Confidential and Personal data exported.
  - **Notes:**

### EXP-02: Exporting General Data Saves at Once

**Account:** Product Manager, `product.manager@fathom.test`, changed from EXP-01.

**Preconditions:** Signed in with this account, in Safari or Firefox where one is at hand, otherwise in the browser EXP-01 used. **Features** page open from the left-hand menu.

- [ ] `C2BF` Choose **TSV file** from the Export button's menu.
  - **Expected:**
    - No question from Fathom opens.
    - The browser saves a file named `fathom_features_product-manager_drafts-and-live_` and today's date, such as `fathom_features_product-manager_drafts-and-live_2027-03-31.tsv`, or first opens the Save dialog with that name.
  - **Notes:**

- [ ] `73A6` Open the file in the spreadsheet application.
  - **Expected:**
    - Each column is in a column of its own, headed as on the Features table, after **Draft** and **Change**, with **Effort** followed by its unit, such as **Effort (h)**.
    - Effort cells hold numbers alone, without a unit.
    - Cells naming several customers or projects list them separated by `;`.
    - **Notes** cells hold the notes' words without formatting.
  - **Notes:**

### EXP-03: Live Only Says What Waits

**Account:** Product Manager, `product.manager@fathom.test`, the same as EXP-02.

**Preconditions:** In the browser EXP-02 used, **Features** page open from the left-hand menu.

- [ ] `84E6` Choose **Live only** in the Draft menu.
  - **Expected:** The table shows no draft rows.
  - **Notes:**

- [ ] `626C` Choose **CSV file** from the Export button's menu.
  - **Expected:** The browser saves a file named `fathom_features_product-manager_` and today's date, without `drafts`, or first opens the Save dialog with that name.
  - **Notes:**

- [ ] `6DE4` Open the file in the spreadsheet application.
  - **Expected:**
    - **Draft** is empty on every row.
    - A feature with a green dot on the table has words in **Change**, such as "A change is waiting for approval."
  - **Notes:**

### EXP-04: Hidden Rows Are Said

**Account:** Team Member, `team.member@fathom.test`, changed from EXP-03. Step `4429` signs in as another account.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, with no search or filter.

- [ ] `14B0` Point at the brackets in the count after the bar's buttons.
  - **Expected:**
    - The count reads like "134 people (5 hidden) and 11 planned hires on", then today's date.
    - A tip reads like "5 rows are hidden.", with the number in the brackets.
  - **Notes:**

- [ ] `AD31` Select **Metrics**.
  - **Expected:** The panel ends with a grey line, such as "5 hidden rows aren't counted.", with the number in the brackets.
  - **Notes:**

- [ ] `70D5` Select the **Position** header, then **Filter…**.
  - **Expected:** The filter opens, listing the positions.
  - **Notes:**

- [ ] `98B7` Tick **SDET**.
  - **Expected:** The count reads like "3 of 145 (5 hidden)": the rows shown, of the people and planned hires step `14B0` counts, then the same brackets.
  - **Notes:**

- [ ] `3F9F` Select **Clear all**.
  - **Expected:** The count reads as at step `14B0`, with the same brackets, and no new rows show.
  - **Notes:**

- [ ] `3597` Select the Export button.
  - **Expected:** The menu lists **CSV file** and **TSV file**, then, under a line, a grey line such as "5 hidden rows aren't exported.", with the number in the brackets.
  - **Notes:**

- [ ] `4429` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`, then open the **People** page from the left-hand menu.
  - **Expected:**
    - The count has no brackets.
    - The Export button's menu lists only **CSV file** and **TSV file**.
  - **Notes:**

### EXP-05: Capacity's Grids Have a Column per Month

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from EXP-04.

**Preconditions:** Signed in with this account, in the browser EXP-01 used. **Capacity** open from the left-hand menu, with the **Allocations** tab chosen, nothing chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `37EA` Choose **CSV file** from the Export button's menu, select **Export** in Fathom's question, then open the file in the spreadsheet application.
  - **Expected:**
    - The file is named `fathom_allocations-by-month_engineering-manager_drafts-and-live_` and today's date.
    - After **Draft**, **Change** and **Person**, a column per month of the grid, headed such as **Mar 2027**.
    - A month's cell names each allocation with its share, such as `Offline Sync 100%`, several separated by `;`.
    - A month before someone starts or after they leave starts with `Not employed`.
  - **Notes:**

- [ ] `2A10` Select the **Feature teams** tab, choose **CSV file** from the Export button's menu, select **Export** in Fathom's question, then open the file in the spreadsheet application.
  - **Expected:**
    - The file is named `fathom_feature-teams-by-month_engineering-manager_drafts-and-live_` and today's date.
    - A month's cell names the person's feature teams, several separated by `;`.
  - **Notes:**

### EXP-06: Drafts' What Changes and Reason Count as Every Class Seen

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from EXP-05.

**Preconditions:** Signed in with this account, in the browser EXP-01 used. **Drafts** page open from the left-hand menu, then **All drafts** selected beside the page's title, with every column shown.

- [ ] `9593` Choose **CSV file** from the Export button's menu.
  - **Expected:**
    - A dialog titled "Export Confidential and Personal data?" opens.
    - It reads "This file holds Confidential data (What changes, Reason) and Personal data (What changes, Reason)."
    - **Confidential** is in red and **Personal** in orange, both in semibold, and the column names are in semibold.
  - **Notes:**

- [ ] `17D3` Select **Export**.
  - **Expected:** The Save dialog opens, with the name `fathom_drafts_engineering-director_` and today's date.
  - **Notes:**

- [ ] `3882` Select **Save** in the Save dialog.
  - **Expected:** The export dialog closes, and the file is saved where chosen.
  - **Notes:**

- [ ] `4F08` Open the file in the spreadsheet application.
  - **Expected:**
    - The first row reads **Record**, **Change**, **State**, **What changes**, **Type**, **Area**, **Made by**, **Drafted**, **Reason**.
    - Each **What changes** cell holds all of its draft's words, in one cell.
  - **Notes:**
