---
title: "Manual Test: Link Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-13"
---

# Manual Test: Link Columns

## Scope

Verifies what only a person can judge of Record columns:

- Choosing a person from the keyboard in a cell on People.
- Following a linked name from a record's details to that record's details on the same page.
- Following a linked customer from Activities to its tab on Projects.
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

- **Mentor cell:** a cell in the **Mentor** column, which RECORD-01 adds at the right end of the People table; scroll right to reach it.
- **For project cell:** a cell in the **For project** column, which RECORD-07 adds at the right end of the Features table; scroll right to reach it.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### RECORD-01: A Person Is Linked From the Keyboard

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `193E` Select **New column**, type `Mentor` in **Name**, choose **Record** in **Type**, then select **Add column**.
  - **Expected:** A **Mentor** column is at the right end of the table.
  - **Notes:**
- [ ] `7229` Search for `Samuel Richter`.
  - **Expected:** The table shows only the row of 'Samuel Richter'.
  - **Notes:**
- [ ] `F66B` Select the row's Mentor cell, and press Enter.
  - **Expected:** A box opens in the cell, with a list under it.
  - **Notes:**
- [ ] `8D50` Type `Lorenza`.
  - **Expected:** The list offers 'Lorenza Thiel'.
  - **Notes:**
- [ ] `CDE9` Press Enter.
  - **Expected:** The cell reads "Lorenza Thiel", with a hollow violet dot before it.
  - **Notes:**

### RECORD-02: A Linked Name Opens the Person

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as RECORD-01.

**Preconditions:** As RECORD-01, with 'Samuel Richter' linked.

- [ ] `197D` Open 'Samuel Richter''s details from the row's details button.
  - **Expected:** Under **Columns**, **Mentor** reads "Lorenza Thiel", as a link.
  - **Notes:**
- [ ] `1330` Select **Lorenza Thiel** there.
  - **Expected:** The details panel shows 'Lorenza Thiel''s details.
  - **Notes:**

### RECORD-03: A Feature Is Linked, and Its Name Opens It

Covered by [RECORD-02](#record-02-a-linked-name-opens-the-person), and proved by automated tests in `apps/web/e2e/link-columns.test.ts`.

### RECORD-04: An Activity's Linked Feature Opens on Features

Covered by [RECORD-06](#record-06-an-activitys-linked-customer-opens-on-projects), and proved by automated tests in `apps/web/src/people-linked-records.test.tsx` and `apps/web/src/record-links.test.ts`.

### RECORD-05: A Person's Linked Feature Opens on Features

Proved by automated tests in `apps/web/src/people-linked-records.test.tsx`, `apps/web/src/projects-page-column-dialog.test.tsx` and `apps/web/e2e/link-columns.test.ts`; following a link to another page is covered by [RECORD-06](#record-06-an-activitys-linked-customer-opens-on-projects).

### RECORD-06: An Activity's Linked Customer Opens on Projects

**Account:** Product Manager, `product.manager@fathom.test`, changed from RECORD-02.

**Preconditions:** Signed in with this account. **Activities** page open from the left-hand menu, after Search for `Data migration`.

- [ ] `A91C` Open 'Data migration''s details from the row's details button.
  - **Expected:** Under **For customer**, "Bluefin Harbour Authority" shows as a link.
  - **Notes:**
- [ ] `C3F0` Select **Bluefin Harbour Authority** there.
  - **Expected:**
    - The **Projects** page opens, highlighted in the left-hand menu, on its **Customers** tab.
    - The details panel shows 'Bluefin Harbour Authority''s details.
  - **Notes:**

### RECORD-07: A Feature's Linked Project Shows Its Project ID

**Account:** Product Manager, `product.manager@fathom.test`, the same as RECORD-06.

**Preconditions:** Signed in with this account. **Features** page open from the left-hand menu.

- [ ] `3A47` Select **New column**, type `For project` in **Name**, choose **Record** in **Type**, choose **Projects** in **Table**, then select **Add column**.
  - **Expected:** A **For project** column is at the right end of the table.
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
