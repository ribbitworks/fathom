---
title: "Manual Test: Link Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-08"
---

# Manual Test: Link Columns

## Scope

Verifies what only a person can judge of Record columns:

- Choosing a record from the keyboard in a cell, on People and on Features.
- Following a linked name from a record's details to that record's details, on its own page.
- Choosing the table a column on People links to, and following a linked feature from People to Features.
- Following a linked customer from Activities to Projects.
- Linking a feature to a project, shown with its Project ID, and following it to its details.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Product Manager:** `product.manager@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Mentor cell:** a cell in the **Mentor** column, which LINK-01 adds at the right end of the People table; scroll right to reach it.
- **Depends on cell:** a cell in the **Depends on** column, which LINK-03 adds at the right end of the Features table; scroll right to reach it.
- **For feature cell:** a cell in the **For feature** column, which LINK-04 adds at the right end of the Activities table; scroll right to reach it.
- **Main feature cell:** a cell in the **Main feature** column, which LINK-05 adds at the right end of the People table; scroll right to reach it.
- **For customer cell:** a cell in the **For customer** column of the Activities table, after **Staffed**; scroll right to reach it.
- **For project cell:** a cell in the **For project** column, which LINK-07 adds at the right end of the Features table; scroll right to reach it.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### LINK-01: A Person Is Linked From the Keyboard

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `B6FF` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**
- [ ] `CBAE` Type `Mentor` in **Name**.
  - **Expected:** **Name** reads "Mentor".
  - **Notes:**
- [ ] `877C` Choose **Record** in **Type**.
  - **Expected:**
    - **Table** follows **Type**, reading **People**.
    - **Several records** follows it, unticked.
    - The class choices follow, then **Required**, unticked.
  - **Notes:**
- [ ] `193E` Select **Add column**.
  - **Expected:** The dialog closes, and a **Mentor** column is at the right end of the table, with a hollow yellow dot before its name.
  - **Notes:**
- [ ] `7229` Type `Samuel Richter` in **Search people**.
  - **Expected:** The table shows only the row of 'Samuel Richter'.
  - **Notes:**
- [ ] `F66B` Select the row's Mentor cell, and press Enter.
  - **Expected:** A box opens in the cell, with a list under it.
  - **Notes:**
- [ ] `8D50` Type `Lorenza`.
  - **Expected:** The list offers 'Lorenza Thiel'.
  - **Notes:**
- [ ] `CDE9` Press Enter.
  - **Expected:** The cell reads "Lorenza Thiel", with a hollow yellow dot before it.
  - **Notes:**

### LINK-02: A Linked Name Opens the Person

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as LINK-01.

**Preconditions:** As LINK-01, with 'Samuel Richter' linked.

- [ ] `197D` Open 'Samuel Richter''s details from the row's details button.
  - **Expected:** Under **Columns**, **Mentor** reads "Lorenza Thiel", as a link.
  - **Notes:**
- [ ] `1330` Select **Lorenza Thiel** there.
  - **Expected:** The details panel shows 'Lorenza Thiel''s details.
  - **Notes:**

### LINK-03: A Feature Is Linked, and Its Name Opens It

**Account:** Product Manager, `product.manager@fathom.test`, changed from LINK-02.

**Preconditions:** Signed in with this account. **Features** page open from the left-hand menu.

- [ ] `2A5A` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**
- [ ] `6127` Type `Depends on` in **Name**.
  - **Expected:** **Name** reads "Depends on".
  - **Notes:**
- [ ] `FFC9` Choose **Record** in **Type**.
  - **Expected:** **Table** follows **Type**, reading **Features**.
  - **Notes:**
- [ ] `7673` Select **Add column**.
  - **Expected:** The dialog closes, and a **Depends on** column is at the right end of the table.
  - **Notes:**
- [ ] `4BBA` Choose 'Barcode Scanning' in 'Offline Sync''s Depends on cell.
  - **Expected:** The cell reads "Barcode Scanning".
  - **Notes:**
- [ ] `FF2A` Open 'Offline Sync''s details from the row's details button.
  - **Expected:** Under **Depends on**, "Barcode Scanning" shows as a link.
  - **Notes:**
- [ ] `108D` Select **Barcode Scanning** there.
  - **Expected:** The details panel shows 'Barcode Scanning''s details.
  - **Notes:**

### LINK-04: An Activity's Linked Feature Opens on Features

**Account:** Product Manager, `product.manager@fathom.test`, the same as LINK-03.

**Preconditions:** Signed in with this account. **Activities** page open from the left-hand menu.

- [ ] `4BD4` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**
- [ ] `AF13` Type `For feature` in **Name**.
  - **Expected:** **Name** reads "For feature".
  - **Notes:**
- [ ] `5474` Choose **Record** in **Type**.
  - **Expected:** **Table** follows **Type**, reading **Features**.
  - **Notes:**
- [ ] `60D1` Select **Add column**.
  - **Expected:** The dialog closes, and a **For feature** column is at the right end of the table.
  - **Notes:**
- [ ] `8BD4` Choose 'Barcode Scanning' in 'Operator training''s For feature cell.
  - **Expected:** The cell reads "Barcode Scanning".
  - **Notes:**
- [ ] `ED03` Open 'Operator training''s details from the row's details button.
  - **Expected:** Under **For feature**, "Barcode Scanning" shows as a link.
  - **Notes:**
- [ ] `0092` Select **Barcode Scanning** there.
  - **Expected:**
    - The **Features** page opens, highlighted in the left-hand menu.
    - The details panel shows 'Barcode Scanning''s details.
  - **Notes:**

### LINK-05: A Person's Linked Feature Opens on Features

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from LINK-04.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `3D7A` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**
- [ ] `5F92` Type `Main feature` in **Name**.
  - **Expected:** **Name** reads "Main feature".
  - **Notes:**
- [ ] `B3C8` Choose **Record** in **Type**.
  - **Expected:** **Table** follows **Type**, reading **People**.
  - **Notes:**
- [ ] `9E41` Open the **Table** list.
  - **Expected:** It offers, in order:
    - **People**
    - **Features**
    - **Projects**
    - **Proposals**
    - **Customers**
    - **Milestones**
    - **Activities**
    - **Releases**
    - **Schedules**
    - **Feature teams**
    - **Planned hires**
  - **Notes:**
- [ ] `C05B` Choose **Features**.
  - **Expected:** **Table** reads **Features**.
  - **Notes:**
- [ ] `D16A` Select **Add column**.
  - **Expected:** The dialog closes, and a **Main feature** column is at the right end of the table, with a hollow yellow dot before its name.
  - **Notes:**
- [ ] `52F8` Type `Samuel Richter` in **Search people**.
  - **Expected:** The table shows only the row of 'Samuel Richter'.
  - **Notes:**
- [ ] `A7D3` Choose 'Barcode Scanning' in the row's Main feature cell.
  - **Expected:** The cell reads "Barcode Scanning", with a hollow yellow dot before it.
  - **Notes:**
- [ ] `6B1E` Open 'Samuel Richter''s details from the row's details button.
  - **Expected:** Under **Columns**, **Main feature** reads "Barcode Scanning", as a link.
  - **Notes:**
- [ ] `E84C` Select **Barcode Scanning** there.
  - **Expected:**
    - The **Features** page opens, highlighted in the left-hand menu.
    - The details panel shows 'Barcode Scanning''s details.
  - **Notes:**

### LINK-06: An Activity's Linked Customer Opens on Projects

**Account:** Product Manager, `product.manager@fathom.test`, changed from LINK-05.

**Preconditions:** Signed in with this account. **Activities** page open from the left-hand menu.

- [ ] `4E2B` Read 'Data migration''s For customer cell.
  - **Expected:** The cell reads "Bluefin Harbour Authority".
  - **Notes:**
- [ ] `A91C` Open 'Data migration''s details from the row's details button.
  - **Expected:** Under **For customer**, "Bluefin Harbour Authority" shows as a link.
  - **Notes:**
- [ ] `C3F0` Select **Bluefin Harbour Authority** there.
  - **Expected:**
    - The **Projects** page opens, highlighted in the left-hand menu, on its **Customers** tab.
    - The details panel shows 'Bluefin Harbour Authority''s details.
  - **Notes:**

### LINK-07: A Feature's Linked Project Shows Its Project ID

**Account:** Product Manager, `product.manager@fathom.test`, the same as LINK-06.

**Preconditions:** Signed in with this account. **Features** page open from the left-hand menu.

- [ ] `7B5D` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**
- [ ] `E2A8` Type `For project` in **Name**.
  - **Expected:** **Name** reads "For project".
  - **Notes:**
- [ ] `1F63` Choose **Record** in **Type**.
  - **Expected:** **Table** follows **Type**, reading **Features**.
  - **Notes:**
- [ ] `95CE` Choose **Projects** in **Table**.
  - **Expected:** **Table** reads **Projects**.
  - **Notes:**
- [ ] `3A47` Select **Add column**.
  - **Expected:** The dialog closes, and a **For project** column is at the right end of the table.
  - **Notes:**
- [ ] `D8E1` Choose 'Crane Control' in 'Offline Sync''s For project cell.
  - **Expected:** The cell reads "P-2001 Crane Control".
  - **Notes:**
- [ ] `0C9F` Open 'Offline Sync''s details from the row's details button.
  - **Expected:** Under **For project**, a link reads "P-2001 Crane Control", with "P-2001" dimmed.
  - **Notes:**
- [ ] `B64A` Select **Crane Control** there.
  - **Expected:** The details panel beside the Features table shows 'Crane Control''s details.
  - **Notes:**
