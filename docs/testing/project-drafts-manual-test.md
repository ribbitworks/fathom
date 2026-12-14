---
title: "Manual Test: Drafts of Projects, Proposals, Customers and Milestones"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/projects.md"]
last_updated: "2026-12-13"
---

# Manual Test: Drafts of Projects, Proposals, Customers and Milestones

## Scope

Verifies adding a project and a milestone on the Projects page, the dates the milestone gives the project, and approving those drafts, then changing the milestone, removing the project and approving the removal.

[Projects, Proposals, Customers and Milestones](projects-manual-test.md) verifies the tabs as a Team Member sees them, editing in a table and a side panel, customers' details, and added columns.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Product Manager:** `product.manager@fathom.test`
- **Project Manager:** `project.manager@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data) and [Submit](manual-test-basics.md#submit).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Draft menu, the ⋯ menu, the side panel and dates. This test adds:

- **Tabs:** **Projects**, **Proposals**, **Customers** and **Milestones**, just after the page's heading, on the same line. The tab chosen is underlined.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Recording Results](manual-test-basics.md#recording-results) sets out.

### PROJ-02: The Product Manager Adds a Customer

Covered by [PRODUCT-01](product-manager-workflows-manual-test.md#product-01-customers-a-proposal-and-a-project-with-milestones-are-added) in Product Manager Workflows.

### PROJ-03: The Product Manager Adds a Proposal and Changes Its Status

Covered by [PRODUCT-01](product-manager-workflows-manual-test.md#product-01-customers-a-proposal-and-a-project-with-milestones-are-added) in Product Manager Workflows.

### PROJ-04: The Product Manager Adds a Project With Milestones

**Account:** Product Manager, `product.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **Projects** page open from the left-hand menu, **Projects** tab chosen.

- [ ] `7B51` Select **New project**.
  - **Expected:**
    - The side panel opens, headed **New project**.
    - It has **Name**, **Project ID**, **Owner**, **Customers**, **Proposals** and **Features**.
    - **Cancel** and **Add** are at its foot.
  - **Notes:**

- [ ] `CFC3` Type `Testing Project` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `FA46` Type `TP-1` in **Project ID**.
  - **Expected:** **Project ID** shows what was typed.
  - **Notes:**

- [ ] `82C4` Select **Add**.
  - **Expected:**
    - The side panel is headed `Testing Project`, with a hollow violet dot before it.
    - **First milestone**, **Last milestone** and **Next delivery** read "None".
    - Under **Milestones** are "None", then the **Add milestone** and **Show milestones** buttons.
    - The table has a row for `Testing Project`, with a hollow violet dot in its slot.
  - **Notes:**

### PROJ-05: The Milestones Tab and a Project's Milestones

**Account:** Product Manager, `product.manager@fathom.test`, the same as PROJ-04.

**Preconditions:** Run after PROJ-04. **Projects** tab open.

- [ ] `47EF` In the ⋯ menu of `Testing Project`'s row, select **Show on Milestones**.
  - **Expected:**
    - The **Milestones** tab opens.
    - A pill above the table reads "Project: TP-1 Testing Project".
    - The table reads "No matching milestones".
  - **Notes:**

- [ ] `10CE` Select **New milestone**.
  - **Expected:**
    - The side panel opens, headed **New milestone**.
    - **Project** already reads "TP-1 Testing Project".
    - **Customer delivery** is unticked.
  - **Notes:**

- [ ] `03D0` Type `Sign-off` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `101B` Type `20300901` in **Due**.
  - **Expected:** **Due** reads "2030-09-01" as it is typed.
  - **Notes:**

- [ ] `37E1` Select **Add**.
  - **Expected:**
    - The form closes, and the side panel shows `Sign-off`'s details.
    - The table lists `Sign-off`, with a hollow violet dot in its slot.
  - **Notes:**

- [ ] `2DD8` In the ⋯ menu of `Sign-off`'s row, select **Show project**.
  - **Expected:**
    - The **Projects** tab opens, with `Testing Project`'s side panel.
    - **First milestone** and **Last milestone** show the date for `2030-09-01`.
    - **Next delivery** reads "None".
    - Under **Milestones**, `Sign-off` has a hollow violet dot before it.
  - **Notes:**

- [ ] `BA19` Run Submit.
  - **Expected:** The dots before `Testing Project` and `Sign-off` are now filled yellow.
  - **Notes:**

### PROJ-06: The Project Manager Approves the Drafts

**Account:** Project Manager, `project.manager@fathom.test`, changed from PROJ-05.

**Preconditions:** Signed in with this account. Run after PROJ-05. **Drafts** page open from the left-hand menu, **To decide** chosen beside the page's title.

- [ ] `36AF` Search for `Testing`.
  - **Expected:**
    - There is a row whose **Record** reads each of these, in any order:
      - `TP-1 Testing Project`, with **Type** "Project"
      - `Sign-off of TP-1 Testing Project`, with **Type** "Milestone"
    - Each row's **Made by** reads "Product Manager".
    - Each row has a tick box.
  - **Notes:**

- [ ] `318B` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The **Projects** tab shows.
  - **Notes:**

- [ ] `5A7C` Search for `Testing`.
  - **Expected:** Only `Testing Project` is listed.
  - **Notes:**

- [ ] `FB16` Open the Draft menu.
  - **Expected:**
    - Under a line, it reads "1 of", the number of waiting drafts, and "waiting drafts shown".
    - It offers **Approve 1 draft…** and **Reject 1 draft…**.
  - **Notes:**

- [ ] `C7D2` Select **Approve 1 draft…**.
  - **Expected:** A dialog asks "Approve 1 draft?"
  - **Notes:**

- [ ] `C59C` Select **Approve** in the dialog.
  - **Expected:** `Testing Project` has no dot.
  - **Notes:**

- [ ] `E300` Select **Show details** in the ⋯ menu of `Testing Project`.
  - **Expected:** Under **Milestones**, `Sign-off` still has a yellow dot before it.
  - **Notes:**

- [ ] `E1D4` In the side panel, select **Approve draft…** in the ⋯ menu of `Sign-off`.
  - **Expected:** A dialog asks "Approve 1 draft?"
  - **Notes:**

- [ ] `B62F` Select **Approve** in the dialog.
  - **Expected:** `Sign-off` has no dot.
  - **Notes:**

### PROJ-07: The Product Manager Changes a Milestone, Then Removes the Project

**Account:** Product Manager, `product.manager@fathom.test`, changed from PROJ-06.

**Preconditions:** Signed in with this account. Run after PROJ-06. **Projects** page open, **Projects** tab chosen.

- [ ] `6DF6` Select **Show details** in the ⋯ menu of `Testing Project`.
  - **Expected:**
    - The side panel shows `Testing Project`.
    - `Sign-off` is under **Milestones**.
  - **Notes:**

- [ ] `A100` In the ⋯ menu of `Sign-off`, select **Edit…**.
  - **Expected:** The **Edit milestone** dialog opens, with **Name**, **Due** and **Customer delivery**.
  - **Notes:**

- [ ] `324D` Change **Due** to `20301015`.
  - **Expected:** **Due** reads "2030-10-15".
  - **Notes:**

- [ ] `9BE4` Select **Save**.
  - **Expected:**
    - A hollow violet dot is before `Sign-off`.
    - **First milestone** and **Last milestone** each show the date for `2030-10-15`, with a hollow violet dot before it.
    - Under each is the date for `2030-09-01`, with a green dot before it.
  - **Notes:**

- [ ] `D29C` Select the **×** at the top right of the side panel.
  - **Expected:** Focus returns to `Testing Project`'s **Name** cell.
  - **Notes:**

- [ ] `D9DC` In the ⋯ menu of `Testing Project`, select **Remove project**.
  - **Expected:**
    - A hollow violet dot is in `Testing Project`'s slot.
    - The row is struck through.
    - Its cells no longer open for editing.
  - **Notes:**

- [ ] `2F36` Run Submit.
  - **Expected:** The hollow violet dots are now filled yellow.
  - **Notes:**

### PROJ-08: The Project Manager Approves the Removal

**Account:** Project Manager, `project.manager@fathom.test`, changed from PROJ-07.

**Preconditions:** Signed in with this account. Run after PROJ-07. **Projects** page open, **Projects** tab chosen.

- [ ] `3D0B` Open the ⋯ menu of `Testing Project` and select **Approve draft…**.
  - **Expected:**
    - The dialog names "the project Testing Project".
    - Under "Also approves the drafts these depend on:", it names "the milestone Sign-off of Testing Project".
  - **Notes:**

- [ ] `240C` Select **Approve** in the dialog.
  - **Expected:**
    - The dialog closes.
    - `Testing Project` is no longer listed.
  - **Notes:**

- [ ] `966F` Select the **Milestones** tab.
  - **Expected:** The table of milestones shows.
  - **Notes:**

- [ ] `3E9A` Search for `Sign-off`.
  - **Expected:** No milestone is listed.
  - **Notes:**
