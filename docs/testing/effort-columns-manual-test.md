---
title: "Manual Test: Effort Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-14"
---

# Manual Test: Effort Columns

## Scope

Verifies what only a person can judge of Effort columns on the People table: how amounts of work read in cells, their tips and a person's details, in hours and in another unit chosen in Show in, and how Metrics adds them up.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the column menu. This test adds:

- **Handover cell:** a cell in the **Handover** column, which EFF-01 adds at the right end of the People table; scroll right to reach it.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### EFF-01: An Effort Column Is Added

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `7F31` Select **New column**, type `Handover` in **Name**, choose **Effort** in **Type**, then select **Add column**.
  - **Expected:** A **Handover** column is at the right end of the table, each of its cells empty.
  - **Notes:**

### EFF-02: Amounts Read Well in Hours

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as EFF-01.

**Preconditions:** As EFF-01, with the **Handover** column added.

- [ ] `2D96` In the first row's Handover cell, type `20` and press Enter.
  - **Expected:**
    - The cell reads "20 h".
    - It has a hollow violet dot before it.
    - A light green Live row is under the row.
  - **Notes:**

- [ ] `5A0B` Point at the first row's Handover cell.
  - **Expected:** A tip reads "20 hours".
  - **Notes:**

### EFF-03: Amounts Read Well in Person-Days, and in Metrics

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as EFF-02.

**Preconditions:** As EFF-02.

- [ ] `3E58` Select the **Handover** header, then **Person-days (8 hours)** under **Show in**.
  - **Expected:** The first row's Handover cell reads "2.5 PD".
  - **Notes:**

- [ ] `D47B` In the Handover cell of the second person's row, the row under the first row's Live row, type `2` and press Enter.
  - **Expected:** The cell reads "2 PD".
  - **Notes:**

- [ ] `1C9A` Point at the second person's Handover cell.
  - **Expected:** A tip reads "16 hours".
  - **Notes:**

- [ ] `7D24` Select the details button at the right of the first row's **Name** cell.
  - **Expected:**
    - The person's details open beside the table.
    - Under **Columns**, **Handover** reads "2.5 person-days (20 hours)", with a hollow violet dot before it.
  - **Notes:**

- [ ] `B5E3` Select the pencil beside **Handover**.
  - **Expected:**
    - A box holds `2.5`.
    - Beside it, a menu of units reads **Person-days**.
  - **Notes:**

- [ ] `F86A` Press Esc.
  - **Expected:** **Handover** reads "2.5 person-days (20 hours)" again.
  - **Notes:**

- [ ] `9C41` Select the **×** at the top right of the details.
  - **Expected:**
    - The details close.
    - The first row's Handover cell still reads "2.5 PD".
  - **Notes:**

- [ ] `0BC3` Select **Metrics** above the table.
  - **Expected:** The **Metrics** panel opens beside the table.
  - **Notes:**

- [ ] `69F0` Choose **Position** in **Break down by**.
  - **Expected:** The **Metrics** panel shows a row for each position, then **All**.
  - **Notes:**

- [ ] `8B2C` Choose **Handover (PD)** in **Measure**.
  - **Expected:**
    - The panel's table gains **Handover (PD)**, **Average** and **None** columns, after **Share**.
    - In the **All** row, **Handover (PD)** reads "4.5".
  - **Notes:**

**Afterwards:** Run Reset the Database.
