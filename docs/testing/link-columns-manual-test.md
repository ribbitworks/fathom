---
title: "Manual Test: Link Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-11-28"
---

# Manual Test: Link Columns

## Scope

Verifies what only a person can judge of Link to another table columns:

- Choosing a record from the keyboard in a cell, on People and on Features.
- Following a linked name from a record's details to that record's details.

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

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### LINK-01: A Person Is Linked From the Keyboard

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `B6FF` Select **New column**, type `Mentor` in **Name**, choose **Link to another table** in **Type**.
  - **Expected:**
    - **Table** shows under the class choices, reading **People**.
    - **Several records** and **Required** follow, both unticked.
  - **Notes:**
- [ ] `193E` Select **Add column**.
  - **Expected:** The dialog closes, and a **Mentor** column is at the right end of the table, with a hollow yellow dot before its name.
  - **Notes:**
- [ ] `F66B` Type `Samuel Richter` in **Search people**, then select the row's Mentor cell, press Enter, and type `Lorenza`.
  - **Expected:** A list opens under the cell, offering 'Lorenza Thiel'.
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

- [ ] `B706` Select **New column**, type `Depends on` in **Name**, choose **Link to another table** in **Type**, then select **Add column**.
  - **Expected:** The dialog closes, and a **Depends on** column is at the right end of the table.
  - **Notes:**
- [ ] `4BBA` Select 'Offline Sync''s Depends on cell, press Enter, type `Barcode`, and press Enter.
  - **Expected:** The cell names 'Barcode Scanning', with its feature ID before its name.
  - **Notes:**
- [ ] `108D` Open 'Offline Sync''s details, and select the 'Barcode Scanning' link under **Depends on**.
  - **Expected:** The details panel shows 'Barcode Scanning''s details.
  - **Notes:**
