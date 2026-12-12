---
title: "Manual Test: Lookup Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-12"
---

# Manual Test: Lookup Columns

## Scope

Verifies what only a person can judge of Lookup columns, which show a column of the records a Record column links to:

- Adding a Lookup on Activities, and how its cells read.
- How a changed link marks the Lookups that follow it, in the table and in the details.
- How a draft of a linked record marks a Lookup showing the value it changes.
- What **Live only** shows of them.
- Adding a Lookup on a private page.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Product Manager:** `product.manager@fathom.test`
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks, and Draft row and Live row. This test adds:

- **For customer cell:** a cell in the **For customer** column of the Activities table, after **Staffed**; scroll right to reach it.
- **Customer description cell:** a cell in the **Customer description** column of the Activities table, after **For customer**.
- **Customer name cell:** a cell in the **Customer name** column, which LOOK-01 adds at the right end of the Activities table.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### LOOK-01: A Lookup Is Added on Activities

**Account:** Product Manager, `product.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **Activities** page open from the left-hand menu, with **Drafts & Live** chosen in the Draft menu.

- [ ] `142D` Type `Data migration` in **Search activities**.
  - **Expected:**
    - The table shows only the row of 'Data migration'.
    - Its For customer cell reads "Bluefin Harbour Authority".
    - Its Customer description cell reads "Port operator running two container terminals and a ferry quay.", cut short where the column is too narrow.
  - **Notes:**
- [ ] `C1C5` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**
- [ ] `F8E3` Type `Customer name` in **Name**.
  - **Expected:** **Name** reads "Customer name".
  - **Notes:**
- [ ] `EFBD` Open the **Type** list.
  - **Expected:** **Lookup** is the last choice.
  - **Notes:**
- [ ] `E002` Choose **Lookup**.
  - **Expected:**
    - **Record column** follows **Type**, reading **For customer**.
    - **Shows** follows it, reading **Name**.
  - **Notes:**
- [ ] `B1DD` Open the **Shows** list.
  - **Expected:** It offers, in order:
    - **Name**
    - **Description**
    - **Notes**
    - **Projects**
    - **Proposals**
    - **Features**
  - **Notes:**
- [ ] `3396` Choose **Name**.
  - **Expected:** **Shows** reads **Name**.
  - **Notes:**
- [ ] `8CA4` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Customer name** column is at the right end of the table, with a hollow violet dot before its name.
    - 'Data migration''s Customer name cell reads "Bluefin Harbour Authority".
  - **Notes:**
- [ ] `71CA` Select 'Data migration''s Customer name cell, and type `x`.
  - **Expected:** No box opens, and the cell still reads "Bluefin Harbour Authority".
  - **Notes:**

### LOOK-02: A Changed Link Marks the Lookups That Follow It

**Account:** Product Manager, `product.manager@fathom.test`, the same as LOOK-01.

**Preconditions:** As LOOK-01 ends, with only 'Data migration' shown.

- [ ] `B9C4` Choose 'Cedar Valley Clinics' in 'Data migration''s For customer cell.
  - **Expected:**
    - The Draft row reads, each after a hollow violet dot and in semibold:
      - For customer: "Cedar Valley Clinics"
      - Customer description: "Group of six rural clinics sharing one booking system.", cut short where the column is too narrow
      - Customer name: "Cedar Valley Clinics"
    - The Live row under it reads, each after a green dot:
      - For customer: "Bluefin Harbour Authority"
      - Customer description: "Port operator running two container terminals and a ferry quay.", cut short where the column is too narrow
    - The Live row's Customer name cell shows a green dot alone.
  - **Notes:**
- [ ] `3A97` Point at the hollow violet dot in the Draft row's Customer name cell.
  - **Expected:** A tip reads "Draft: filled in, private, by Product Manager".
  - **Notes:**
- [ ] `7411` Open 'Data migration''s details from the Draft row's details button.
  - **Expected:** Under **Columns**, in order:
    - **For customer** reads "Cedar Valley Clinics" after a hollow violet dot, with "Bluefin Harbour Authority" under it after a green dot.
    - **Customer description** reads "Group of six rural clinics sharing one booking system." after a hollow violet dot, with "Port operator running two container terminals and a ferry quay." under it after a green dot.
    - **Customer name** reads "Cedar Valley Clinics" after a hollow violet dot, with a green dot alone under it.
    - Only **For customer** has a pencil.
  - **Notes:**

### LOOK-03: Live Only Shows the Live Customer

**Account:** Product Manager, `product.manager@fathom.test`, the same as LOOK-02.

**Preconditions:** As LOOK-02 ends.

- [ ] `AEF4` Choose **Live only** in the Draft menu.
  - **Expected:**
    - One 'Data migration' row, with no tint.
    - Its For customer cell reads "Bluefin Harbour Authority", after a green dot.
    - Its Customer description cell reads "Port operator running two container terminals and a ferry quay.", after a green dot, cut short where the column is too narrow.
    - No **Customer name** column.
  - **Notes:**
- [ ] `4B1C` Choose **Drafts & Live** in the Draft menu.
  - **Expected:** The Draft row and Live row of 'Data migration' show again, as LOOK-02 `B9C4` describes.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### LOOK-04: A Lookup Is Added on a Private Page

**Account:** Feature Lead, `feature.lead@fathom.test`, changed from LOOK-03.

**Preconditions:** Signed in with this account. Any page open.

- [ ] `F2D8` Under **Mine**, select **New page**.
  - **Expected:** A dialog titled **New page** opens, with focus in **Name**.
  - **Notes:**
- [ ] `05DB` Type `Lookups` and press Enter.
  - **Expected:** A table with the headings **Name** and **Type**, its first row reading `Name` and **Text**.
  - **Notes:**
- [ ] `289E` Select **Add page**.
  - **Expected:** The dialog closes, and the **Lookups** page shows a table with the column **Name** and an empty row.
  - **Notes:**
- [ ] `02A7` Select **New column**, at the right of the page's heading.
  - **Expected:** A dialog titled **New column** opens, with focus in **Name**.
  - **Notes:**
- [ ] `55DD` Type `Feature`.
  - **Expected:** The **Name** box reads `Feature`.
  - **Notes:**
- [ ] `1799` Open the **Type** list.
  - **Expected:** **Lookup** is not offered.
  - **Notes:**
- [ ] `7CBF` Choose **Record**.
  - **Expected:** **Table** shows under **Type**.
  - **Notes:**
- [ ] `9A13` Choose **Features** in **Table**.
  - **Expected:** **Table** reads **Features**.
  - **Notes:**
- [ ] `FE8A` Select **Add column**.
  - **Expected:** The dialog closes, and **Feature** is the last column of the table.
  - **Notes:**
- [ ] `C47E` Select the empty row's **Name** cell, type `Follow up offline`, and press Enter.
  - **Expected:** A row reads 'Follow up offline'.
  - **Notes:**
- [ ] `2F62` Choose 'Offline Forms' in the row's **Feature** cell.
  - **Expected:** The cell reads "Offline Forms", with no dot.
  - **Notes:**
- [ ] `0728` Select **New column**.
  - **Expected:** A dialog titled **New column** opens, with focus in **Name**.
  - **Notes:**
- [ ] `6E3B` Type `Feature cycle`.
  - **Expected:** The **Name** box reads `Feature cycle`.
  - **Notes:**
- [ ] `D0C9` Choose **Lookup** in **Type**.
  - **Expected:**
    - **Record column** reads **Feature**.
    - **Shows** reads **Name**.
  - **Notes:**
- [ ] `C27E` Open the **Shows** list.
  - **Expected:** It offers, in order:
    - **Name**
    - **Status**
    - **Description**
    - **Notes**
    - **Customers**
    - **Projects**
    - **Proposals**
    - **Priority**
    - **Needed by**
    - **Effort**
    - **Size**
    - **Risk**
    - **Target cycle**
    - **Feature team**
    - **Kind**
  - **Notes:**
- [ ] `D27A` Choose **Target cycle**.
  - **Expected:** **Shows** reads **Target cycle**.
  - **Notes:**
- [ ] `A5E1` Select **Add column**.
  - **Expected:**
    - The dialog closes, and **Feature cycle** is the last column of the table, with no dot.
    - 'Follow up offline''s **Feature cycle** cell reads "Field Apps: FA27.1".
  - **Notes:**
- [ ] `1BD2` Reload the page.
  - **Expected:** 'Follow up offline''s **Feature** cell reads "Offline Forms", and its **Feature cycle** cell "Field Apps: FA27.1".
  - **Notes:**

### LOOK-05: A Linked Customer's Draft Marks the Lookup

**Account:** Product Manager, `product.manager@fathom.test`, changed from LOOK-04.

**Preconditions:** Run Restore the Seed Data. Signed in with this account, with **Drafts & Live** chosen in the Draft menu.

- [ ] `1373` Open **Projects** from the left-hand menu, select the **Customers** tab, and change the **Description** of 'Marlow City Transit' to `Regional bus operator with displays at every stop.`
  - **Expected:** The Description reads "Regional bus operator with displays at every stop.", after a hollow violet dot.
  - **Notes:**
- [ ] `2A9F` Open **Activities** from the left-hand menu, and find 'Warranty support''s Customer description cell.
  - **Expected:**
    - It reads "Regional bus operator with displays at every stop.", after a hollow violet dot and in semibold, cut short where the column is too narrow.
    - 'Warranty support''s row has no tint and no Live row.
    - Pointing at the hollow violet dot shows a tip that reads "Draft: changed from “City bus and tram operator with displays at every stop.”, private, by Product Manager", cut short where it is long.
  - **Notes:**
- [ ] `4504` Choose **Live only** in the Draft menu.
  - **Expected:** 'Warranty support''s Customer description cell reads "City bus and tram operator with displays at every stop.", with no mark.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.
