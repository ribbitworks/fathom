---
title: "Manual Test: Effort Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-02"
---

# Manual Test: Effort Columns

## Scope

Verifies what only a person can judge of Effort columns on the People table: how the column dialog offers the type, how amounts of work read in cells, their tips and a person's details, how a refusal looks, and how Show in and Metrics show the amounts in another unit.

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

### EFF-01: The Dialog Offers an Effort Column

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `4C7A` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**

- [ ] `B19E` Open **Type**.
  - **Expected:** **Effort** is listed after **Duration** and before **Checkbox**.
  - **Notes:**

- [ ] `E02D` Choose **Effort**.
  - **Expected:**
    - No **Unit** field shows under **Type**.
    - **Class** and **Required** are shown.
  - **Notes:**

- [ ] `7F31` Type `Handover` in **Name**, and select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Handover** column is at the right end of the table.
    - Its cells are empty.
  - **Notes:**

### EFF-02: Amounts Read Well in Cells and Details

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as EFF-01.

**Preconditions:** As EFF-01, with the **Handover** column added.

- [ ] `2D96` In the first row's Handover cell, type `20` and press Enter.
  - **Expected:**
    - The cell reads "20 h".
    - It has a hollow yellow dot before it.
  - **Notes:**

- [ ] `91C4` In the second row's Handover cell, type `-4` and press Enter.
  - **Expected:**
    - The cell stays open, holding `-4`.
    - It is outlined in red.
    - "Use 0 or more for Handover" shows in red under the row, in its first cell.
  - **Notes:**

- [ ] `C8E5` Press Esc.
  - **Expected:** The cell is empty again.
  - **Notes:**

- [ ] `5A0B` Point at the first row's Handover cell.
  - **Expected:** A tip reads "20 hours".
  - **Notes:**

- [ ] `0F6E` Point at the first row, and select the details button at the right of its **Name** cell.
  - **Expected:**
    - The person's details open beside the table.
    - Under **Columns**, **Handover** reads "20 hours", with a hollow yellow dot before it.
  - **Notes:**

### EFF-03: Show In and Metrics

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as EFF-02.

**Preconditions:** As EFF-02, with the person's details closed.

- [ ] `A6D2` Select the **Handover** header.
  - **Expected:**
    - The menu offers **Lowest first** and **Highest first**.
    - Under **Show in**, **Hours** is ticked, then **Person-days (8 hours)**, **Person-weeks (8h / PD, 5 days / PW)**, **Person-months (8h / PD, 20 days / PM)** and **Person-quarters (8h / PD, 60 days / PQ)**.
    - **Decimal places** follows, with **2** ticked.
  - **Notes:**

- [ ] `3E58` Choose **Person-days (8 hours)**.
  - **Expected:** The first row's Handover cell reads "2.5 PD".
  - **Notes:**

- [ ] `D47B` In the second row's Handover cell, type `2` and press Enter.
  - **Expected:** The cell reads "2 PD".
  - **Notes:**

- [ ] `1C9A` Point at the second row's Handover cell.
  - **Expected:** A tip reads "16 hours".
  - **Notes:**

- [ ] `7D24` Select the details button at the right of the first row's **Name** cell.
  - **Expected:** Under **Columns**, **Handover** reads "2.5 person-days (20 hours)".
  - **Notes:**

- [ ] `B5E3` Select the pencil beside **Handover**.
  - **Expected:**
    - A box holds `2.5`.
    - Beside it, a menu of units reads **person-days**.
  - **Notes:**

- [ ] `F86A` Press Esc.
  - **Expected:** **Handover** reads "2.5 person-days (20 hours)" again.
  - **Notes:**

- [ ] `9C41` Select the **×** at the top right of the details.
  - **Expected:** The details close, and the first row's Handover cell still reads "2.5 PD".
  - **Notes:**

- [ ] `2E97` Select **Metrics**.
  - **Expected:** The **Metrics** panel opens beside the table.
  - **Notes:**

- [ ] `69F0` Choose **Position** under **Break down by**.
  - **Expected:** The **Metrics** panel shows a row for each position, then **All**.
  - **Notes:**

- [ ] `E3B1` Open **Measure**.
  - **Expected:**
    - **Nothing** is first.
    - **Handover (PD)** is offered.
  - **Notes:**

- [ ] `8B2C` Choose **Handover (PD)**.
  - **Expected:**
    - The panel's table gains **Handover (PD)**, **Average** and **None** columns.
    - In the **All** row, **Handover (PD)** reads "4.5".
  - **Notes:**

**Afterwards:** Run Reset the Database.
