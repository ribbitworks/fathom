---
title: "Manual Test: Number Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-14"
---

# Manual Test: Number Columns

## Scope

Verifies what only a person can judge of Number columns on the People table: how numbers read in cells, how a refused value looks in a cell, and how the filter by number looks.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the column menu. This test adds:

- **Score cell:** a cell in the **Score** column, which NUM-01 adds at the right end of the People table; scroll right to reach it.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### NUM-01: A Number Column Is Added

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `0FBA` Select **New column**, type `Score` in **Name**, choose **Number** in **Type**, then select **Add column**.
  - **Expected:** A **Score** column is at the right end of the table, each of its cells empty.
  - **Notes:**

### NUM-02: Numbers Read Well in Cells

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as NUM-01.

**Preconditions:** As NUM-01, with the **Score** column added.

- [ ] `6A37` In the first row's Score cell, type `1234.5` and press Enter.
  - **Expected:**
    - The cell reads "1,234.5", or as the browser's language writes it.
    - It has a hollow violet dot before it.
    - A light green Live row is under the row.
  - **Notes:**

- [ ] `1E4A` In the Score cell of the second person's row, the row under the first row's Live row, type `-7` and press Enter.
  - **Expected:** The cell reads "-7", or as the browser's language writes it.
  - **Notes:**

- [ ] `B00C` In the Score cell of the third person's row, under the second person's Live row, type `0` and press Enter.
  - **Expected:** The cell reads "0".
  - **Notes:**

- [ ] `F1A2` In the Score cell of the fourth person's row, under the third person's Live row, type `abc` and press Enter.
  - **Expected:**
    - The cell stays open.
    - It is outlined in red.
    - "Type a number for Score, such as 1234.5." shows in red under the row, in its first cell.
  - **Notes:**

- [ ] `4BE1` Press Esc.
  - **Expected:** The cell is empty again.
  - **Notes:**

### NUM-03: Filtering by Number

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as NUM-02.

**Preconditions:** As NUM-02, with the three numbers typed.

- [ ] `9A02` Select the **Score** header, then **Filter…**.
  - **Expected:**
    - The filter shows **At least** and **At most** fields.
    - **At least** is ready to type in.
    - A **No number** checkbox is under them, then an **Any number** checkbox.
  - **Notes:**

- [ ] `20EF` Type `0` in **At least**.
  - **Expected:**
    - **At least** shows an **×** at its right end.
    - Rows reading "1,234.5" and "0" are shown.
    - No row reading "-7" is shown.
  - **Notes:**

**Afterwards:** Run Reset the Database.
