---
title: "Manual Test: Managers and Teams on People"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**", "packages/fixtures/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/people.md"]
last_updated: "2026-12-19"
---

# Manual Test: Managers and Teams on People

## Scope

Verifies the People table's **Has reports**, **Reports to**, **Reporting since** and **Reporting team** columns, and a manager's **Team name** in their details:

- Who can be picked as a manager, and how each is described in the picker.
- Checking and clearing **Has reports** as drafts, and the rule that refuses clearing it.
- Team names and their colours, and a drafted team name marked on its members' rows.
- The red **Left** box on a manager who has left.
- How the rows read grouped by manager.
- The warning on a manager's **End** while people still report to them after it.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Engineering Director:** `engineering.director@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data), [Submit](manual-test-basics.md#submit) and [Discard the Private Changes](manual-test-basics.md#discard-the-private-changes).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Private button and searching for a person. This test adds:

- **Manager picker:** the list of people that opens when Enter is pressed in a **Reports to** cell.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### MGR-01: Has Reports Shows Who Is Marked as a Manager

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `C677` Read the column headers from left to right.
  - **Expected:**
    - **Has reports** comes straight after **Position**.
    - After **End**, in order: **Next change**, **Reports to**, **Reporting since**, **Reporting team** and **Feature teams**.
    - The added columns, starting with **Site**, come after **Feature teams**.
  - **Notes:**

- [ ] `693C` Search for `Max Munk`.
  - **Expected:** The **Has reports** cell shows a checked box.
  - **Notes:**

- [ ] `273C` Select the name of 'Max Munk'.
  - **Expected:**
    - The details panel is headed 'Max Munk'.
    - In the **Reporting** section, **Team name** reads 'Mobile team', after a small orange square.
  - **Notes:**

- [ ] `8AC6` Close the details with the **×** at their top right.
  - **Expected:** The details close.
  - **Notes:**

### MGR-02: The Manager Picker Offers Only People Marked as Managers and Still Employed

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as MGR-01.

**Preconditions:** As MGR-01.

- [ ] `B750` Search for `Samuel Richter`.
  - **Expected:** The 'Samuel Richter' row is shown.
  - **Notes:**

- [ ] `1B52` Select the row's **Reports to** cell and press Enter.
  - **Expected:**
    - The Manager picker opens.
    - 'Atmananda Ganaka' is chosen.
  - **Notes:**

- [ ] `D766` Type `Max`.
  - **Expected:**
    - 'Max Munk' is offered.
    - Under 'Max Munk', in smaller, dimmed text: "Engineering Manager, reports to Mateo Quintero Reynoso".
  - **Notes:**

- [ ] `69C3` Clear the text typed, and type `Lilian`.
  - **Expected:** 'Lilian Lang' is not offered.
  - **Notes:**

- [ ] `FC50` Press Esc.
  - **Expected:**
    - The picker closes.
    - The row's **Reports to** cell still reads 'Atmananda Ganaka'.
  - **Notes:**

### MGR-03: One Click Ticks Has Reports as a Draft

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as MGR-02.

**Preconditions:** As MGR-01.

- [ ] `E308` Search for `Lilian Lang`.
  - **Expected:** The 'Lilian Lang' row is shown.
  - **Notes:**

- [ ] `9A02` Click once in the row's **Has reports** cell.
  - **Expected:**
    - The box is checked.
    - A hollow violet dot is before it.
  - **Notes:**

- [ ] `8A51` Run Submit.
  - **Expected:**
    - A notification starts "Submitted" and the number of changes.
    - The Private button is gone, or counts only the account's rejected drafts.
  - **Notes:**

### MGR-04: An Approved Check Makes Someone a Manager Who Can Be Picked

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from MGR-03. Step `9D0D` signs in as another account.

**Preconditions:** MGR-03 done. Signed in with this account. **Drafts** page open from the left-hand menu, with **To decide** chosen beside the page's title.

- [ ] `DFCC` Type `Lilian Lang` in the search box.
  - **Expected:** One row is shown:
    - **Record** reads 'Lilian Lang'.
    - **Change** reads "Changed".
    - **What changes** reads "Has reports from No to Yes".
    - **Made by** reads "Engineering Operations Manager as Workforce Administrator".
  - **Notes:**

- [ ] `C48D` Tick that row's tick box.
  - **Expected:**
    - The row's tick box is ticked.
    - At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `EA2A` Select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:**
    - A dialog headed "Approve 1 draft?" opens.
    - It has an **Approve** button.
  - **Notes:**

- [ ] `C4DA` In the dialog, select **Approve**.
  - **Expected:**
    - The dialog closes.
    - A notification says "Approved 1 draft."
  - **Notes:**

- [ ] `9D0D` Sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Operations Manager".
  - **Notes:**

- [ ] `4F3C` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `CCA6` Search for `Samuel Richter`.
  - **Expected:** The 'Samuel Richter' row is shown.
  - **Notes:**

- [ ] `B7D4` Select the row's **Reports to** cell and press Enter.
  - **Expected:** The Manager picker opens.
  - **Notes:**

- [ ] `B754` Type `Lilian`.
  - **Expected:** 'Lilian Lang' is offered.
  - **Notes:**

- [ ] `EE56` Press Esc.
  - **Expected:**
    - The picker closes.
    - The row's **Reports to** cell still reads 'Atmananda Ganaka'.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### MGR-05: Has Reports Cannot Be Cleared While People Report to Someone

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account MGR-04 ended with.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `588F` Search for `Max Munk`.
  - **Expected:**
    - The 'Max Munk' row is shown.
    - Its **Has reports** box is checked.
  - **Notes:**

- [ ] `61BE` Click once in the row's **Has reports** cell.
  - **Expected:**
    - A notification says "Reassign direct reports first."
    - The box stays checked.
    - The row has no dot.
  - **Notes:**

### MGR-06: Changing a Manager Moves the Person to Their New Manager's Team

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as MGR-05.

**Preconditions:** As MGR-05.

- [ ] `2CB4` Search for `Samuel Richter`.
  - **Expected:**
    - The **Reports to** cell reads 'Atmananda Ganaka'.
    - The **Reporting team** cell reads 'Payments team'.
  - **Notes:**

- [ ] `7A36` Select the row's **Reports to** cell and press Enter.
  - **Expected:** The Manager picker opens.
  - **Notes:**

- [ ] `E6C7` Type `Max`, and choose 'Max Munk'.
  - **Expected:**
    - The **Reports to** cell reads 'Max Munk'.
    - A hollow violet dot is before 'Max Munk'.
    - The **Reporting team** cell reads 'Mobile team'.
    - The **Reporting since** cell holds today's date.
  - **Notes:**

- [ ] `15AF` Select the **⋯** button at the end of the row, then **Discard private change**.
  - **Expected:**
    - The **Reports to** cell reads 'Atmananda Ganaka' again.
    - The **Reporting team** cell reads 'Payments team'.
  - **Notes:**

### MGR-07: A Team Name Is Edited in Its Manager's Details

Covered by [DETAILS-08](person-details-manual-test.md#details-08-changing-a-persons-details-beside-people) `BC50` and `73E5`.

### MGR-08: A Manager Who Has Left Is Marked

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as MGR-06.

**Preconditions:** As MGR-05.

- [ ] `DED2` Search for `西尾 亮`.
  - **Expected:** In the row of '西尾 亮', the **Reports to** cell reads 'Viktoria Holmberg', followed by a red **Left** box.
  - **Notes:**

### MGR-09: People Are Filtered and Sorted by Has Reports

Proved by automated tests in `apps/web/src/table-rows.test.ts` and `apps/web/src/people-grid-managers.test.tsx`.

### MGR-10: A Feature Lead Sees Managers and Teams but Cannot Change Them

Proved by automated tests in `apps/web/src/people-grid-managers.test.tsx` and `apps/server/src/changes.test.ts`.

### MGR-11: People Are Grouped by Manager

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as MGR-08.

**Preconditions:** **People** page open from the left-hand menu, with the search box cleared and no grouping: the **Group by** button names none.

- [ ] `6B5A` Select **Group by**, then **Reports to**.
  - **Expected:**
    - The button reads **Group by: Reports to**.
    - Each heading names a manager, followed by a comma and their team's name where the team has one, such as **Max Munk, Mobile team**.
    - A manager whose team has no name is named alone.
    - Each heading has how many people it holds.
    - The headings run in order of the managers' names.
    - The last heading is **No manager**.
  - **Notes:**

- [ ] `D80E` Type `E10055` in the search box above the table.
  - **Expected:**
    - One heading shows, naming the manager the 'Max Munk' row's **Reports to** cell names.
    - The 'Max Munk' row is under it.
  - **Notes:**

- [ ] `E9C9` Clear the search box.
  - **Expected:** Every person shows again, under their manager's heading.
  - **Notes:**

- [ ] `D69D` Select **Group by: Reports to**, then **None** under **Group by**.
  - **Expected:** The headings are gone, and the rows show as one list.
  - **Notes:**

### MGR-12: A Manager's End Date Warns While People Still Report to Them

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as MGR-11.

**Preconditions:** **People** page open from the left-hand menu, with the search box cleared and no grouping.

- [ ] `3FEF` Select **Views**, then **Show departed**.
  - **Expected:** The item is ticked, and the menu stays open.
  - **Notes:**

- [ ] `E7DF` Press Esc.
  - **Expected:** The rows of people who have left join the table, each with **Left** in its **State** cell.
  - **Notes:**

- [ ] `4434` Type `E10001` in the search box above the table.
  - **Expected:**
    - One row shows, 'Viktoria Holmberg'.
    - Its **End** cell holds the date 29 days before the day Restore the Seed Data last ran, followed by a red box reading "3 reports".
  - **Notes:**

**Afterwards:** Clear the search box, then select **Views**, then **Clear view**.

### MGR-13: A Drafted Team Name Is Marked on Its Members' Rows

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as MGR-12.

**Preconditions:** **People** page open from the left-hand menu, with the search box cleared and no grouping.

- [ ] `1AB1` Search for `Atmananda Ganaka`.
  - **Expected:** One row shows, 'Atmananda Ganaka'.
  - **Notes:**

- [ ] `9630` Select 'Atmananda Ganaka'.
  - **Expected:** The details of 'Atmananda Ganaka' open beside the table.
  - **Notes:**

- [ ] `31D2` Select 'Payments team' beside **Team name**, in the **Reporting** section.
  - **Expected:** A box to type in opens in place of 'Payments team'.
  - **Notes:**

- [ ] `F858` Replace 'Payments team' with `Harbour payments`, and press Enter.
  - **Expected:**
    - **Team name** reads `Harbour payments`.
    - A hollow violet dot is before it.
    - Under it, a green dot, then 'Payments team' in grey.
  - **Notes:**

- [ ] `AFB0` Search for `Samuel Richter`.
  - **Expected:**
    - One row shows, 'Samuel Richter'.
    - Its **Reporting team** cell reads 'Harbour payments', after a hollow violet dot.
  - **Notes:**

- [ ] `02C0` Point at the hollow violet dot in the **Reporting team** cell.
  - **Expected:** A tip reads "Draft: changed from “Payments team”, private, by Engineering Operations Manager".
  - **Notes:**

**Afterwards:** Run [Discard the Private Changes](manual-test-basics.md#discard-the-private-changes), then clear the search box.
