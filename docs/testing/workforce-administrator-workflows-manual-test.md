---
title: "Manual Test: Workforce Administrator Workflows"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/help/working-as-a-workforce-administrator.md", "docs/product/roles.md"]
last_updated: "2026-12-14"
---

# Manual Test: Workforce Administrator Workflows

## Scope

Verifies the jobs of [Working as a Workforce Administrator](../help/working-as-a-workforce-administrator.md) on the seed data, with a feature team's rename approved by the Engineering Director:

- The role the **Overview** says the account is acting as, and its link to People.
- Keeping people current: a new manager.
- Planning the hiring: requesting a hire.
- Keeping the feature teams current: renaming a team.
- Setting up the choices people pick from: adding, renaming and retiring a choice, and making a list.
- Setting the working time: the hours a day.

[Engineering Director](engineering-director-workflows-manual-test.md) verifies marking a hire approved, filling it, recording someone leaving and choosing classes. With this account, [Person Details](person-details-manual-test.md#details-11-a-person-is-added-from-new) DETAILS-11 verifies adding a new starter, and [Release Schedules](release-schedules-manual-test.md#rel-02-the-engineering-operations-manager-drafts-a-new-schedule) REL-02 and REL-03, on an empty database, a new schedule's cycles.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with a browser window at least 1,440 pixels wide.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Engineering Director:** `engineering.director@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Reset the Database](manual-test-basics.md#reset-the-database) and [Submit](manual-test-basics.md#submit).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses.

## Test Cases

Run the test cases in order, in about 30 minutes. Start with Start Fathom, then Reset the Database. Record each step's result as [Recording Results](manual-test-basics.md#recording-results) sets out.

### WORKFORCE-01: A Planned Hire Is Requested

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Reset the Database run. Signed in with this account, with the **Overview** page open.

- [ ] `C6DD` Look at the **Overview** page.
  - **Expected:** It reads "Acting as Workforce Administrator".
  - **Notes:**

- [ ] `A92A` Select the **People** link beside **Plan the Hiring**, under **People**.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `72EE` Select **New person** at the top right of the page.
  - **Expected:** The details panel opens, headed **New person**.
  - **Notes:**

- [ ] `F311` Select the change button beside **State**, and choose **Request to hire**.
  - **Expected:** The details panel is headed **New planned hire**.
  - **Notes:**

- [ ] `56DD` Type `Fictional mobile tester` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `4E64` Type `REQ-5001` in **ID**.
  - **Expected:** **ID** shows what was typed.
  - **Notes:**

- [ ] `02F0` Choose 'SDET' in **Position** from its change button.
  - **Expected:** **Position** reads 'SDET'.
  - **Notes:**

- [ ] `3FC5` Select **Add**.
  - **Expected:**
    - The panel shows `Fictional mobile tester`.
    - Its row in the table has a hollow violet dot in its slot.
    - The row reads "Request to hire" in **State**.
  - **Notes:**

- [ ] `A6B1` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### WORKFORCE-02: A Hire's State and a Leaving Date Are Drafted

Covered by [DIRECTOR-06](engineering-director-workflows-manual-test.md#director-06-a-planned-hire-is-marked-approved-to-hire) and [DIRECTOR-07](engineering-director-workflows-manual-test.md#director-07-someone-leaving-is-recorded) in Engineering Director Workflows.

### WORKFORCE-03: A New Manager Moves Someone to Their Team

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as WORKFORCE-01.

**Preconditions:** **People** page open, with no filters.

- [ ] `8E15` Search for `Samuel Richter`.
  - **Expected:** His **Reports to** cell reads 'Atmananda Ganaka'.
  - **Notes:**

- [ ] `8DC0` Select the row's **Reports to** cell, press Enter, type `Max`, and choose 'Max Munk'.
  - **Expected:**
    - The **Reports to** cell reads 'Max Munk', with a hollow violet dot before it.
    - The **Reporting team** cell reads 'Mobile team'.
  - **Notes:**

- [ ] `3D5D` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### WORKFORCE-04: A Feature Status Is Added to Its List

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as WORKFORCE-03.

**Preconditions:** None beyond WORKFORCE-03.

- [ ] `9C47` Select the **Lists** page in the left-hand menu.
  - **Expected:** The page is headed **Lists**.
  - **Notes:**

- [ ] `04AC` Select the details button of **Statuses**.
  - **Expected:** The panel opens with **Statuses** at the top.
  - **Notes:**

- [ ] `F7D1` Type `Long shot` in the empty row's **Name** box, and press Enter.
  - **Expected:**
    - A row `Long shot` appears above the empty row, with a hollow violet dot in its slot.
    - "Possible" is at the end of the row.
  - **Notes:**

### WORKFORCE-05: A Status Is Retired

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as WORKFORCE-04.

**Preconditions:** None beyond WORKFORCE-04.

- [ ] `A06F` Select the **⋯** button at the end of the **Possible** row, then **Retire**.
  - **Expected:**
    - **Possible** stays where it is, with a hollow violet dot in its slot.
    - A yellow **Retired** box is after its name.
  - **Notes:**

- [ ] `5B2E` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### WORKFORCE-06: A Feature Team Is Renamed

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as WORKFORCE-05.

**Preconditions:** None beyond WORKFORCE-05.

- [ ] `2CF3` Select the **Org chart** page in the left-hand menu, and choose **Feature teams** in the teams switch.
  - **Expected:** The chart shows the feature teams side by side.
  - **Notes:**

- [ ] `EE64` Select the Feature teams button, then 'Identity'.
  - **Expected:**
    - The team panel opens, titled 'Identity'.
    - **Name** has a change button.
    - **Members** has no change button.
  - **Notes:**

- [ ] `0E1C` Select the change button in the **Name** row, replace the name with `Identity and access`, and press Enter.
  - **Expected:**
    - **Name** reads `Identity and access`, after a hollow violet dot.
    - Under it, a green dot is before 'Identity'.
  - **Notes:**

- [ ] `5094` Run Submit.
  - **Expected:** The **Private** button is gone.
  - **Notes:**

### WORKFORCE-07: The Rename Is Approved and Shows on Capacity

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as WORKFORCE-06. Step `C60D` signs in as another account.

**Preconditions:** WORKFORCE-06 done.

- [ ] `C60D` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `73C7` Select the **Drafts** page in the left-hand menu.
  - **Expected:** The **Drafts** page opens, with **To decide** chosen beside the page's title.
  - **Notes:**

- [ ] `E188` Clear the search box, and type `Identity`.
  - **Expected:**
    - One row is listed, with **Type** "Feature team" and a tick box.
    - Its **What changes** sets **Name** to "Identity and access".
  - **Notes:**

- [ ] `DA49` Tick that row's tick box, then select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 1 draft?" opens.
  - **Notes:**

- [ ] `E251` Select **Approve** in the dialog.
  - **Expected:**
    - The dialog closes.
    - A notification says "Approved 1 draft."
  - **Notes:**

- [ ] `CD0C` Select the **Capacity** page in the left-hand menu, then the **Features** tab.
  - **Expected:** The page is headed **Capacity**, with **Features** chosen in its tabs.
  - **Notes:**

- [ ] `DA87` Select **Feature team** in the Group by menu.
  - **Expected:**
    - A group heading reads 'Identity and access', with no dot.
    - No group heading reads 'Identity' alone.
  - **Notes:**

**Afterwards:** Select **Clear grouping** in the Group by menu.

### WORKFORCE-08: A Planning Setting Is Changed

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from WORKFORCE-07 by step `5D3A`.

**Preconditions:** Signed in as the Engineering Director, as WORKFORCE-07 leaves it.

- [ ] `5D3A` Sign out, and sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Operations Manager".
  - **Notes:**

- [ ] `D402` Select the **Planning settings** page in the left-hand menu.
  - **Expected:** Under **Working time**, **Hours a day** reads "8".
  - **Notes:**

- [ ] `71EA` Select "8" beside **Hours a day**, replace it with `4`, and press Enter.
  - **Expected:**
    - **Hours a day** reads "4" after a hollow violet dot.
    - Under it, "8" follows a green dot.
  - **Notes:**

- [ ] `F41C` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### WORKFORCE-09: A Hiring State Is Renamed

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as WORKFORCE-08.

**Preconditions:** None beyond WORKFORCE-08.

- [ ] `B2E8` Select the **Lists** page in the left-hand menu.
  - **Expected:** The page is headed **Lists**.
  - **Notes:**

- [ ] `B47F` Select the details button of **Hiring states**.
  - **Expected:** The panel opens with **Hiring states** at the top.
  - **Notes:**

- [ ] `61D3` Select the name **Request to hire** in the panel.
  - **Expected:** The name is in a box, with the cursor in it.
  - **Notes:**

- [ ] `E9A0` Clear the box, type `Requested`, and press Enter.
  - **Expected:**
    - The row reads `Requested`, with a hollow violet dot before it.
    - "Proposed" is still at the end of the row.
  - **Notes:**

- [ ] `3C5B` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### WORKFORCE-10: A New List Is Made

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as WORKFORCE-09.

**Preconditions:** **Lists** page open, as WORKFORCE-09 leaves it.

- [ ] `8A1F` Select **New list** at the top right of the page.
  - **Expected:**
    - A dialog titled "New list" opens.
    - It has **Name**, **Description** and **Class**, with **General** chosen.
  - **Notes:**

- [ ] `F06C` Type `Fictional office floors` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `4D7B` Select **Create list**.
  - **Expected:**
    - The dialog closes.
    - The list's panel opens with `Fictional office floors` at the top, and the cursor in its empty row's **Name** box.
  - **Notes:**

- [ ] `A5E2` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

**Afterwards:** Run Reset the Database.
