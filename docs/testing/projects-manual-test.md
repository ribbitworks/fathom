---
title: "Manual Test: Projects, Proposals, Customers and Milestones"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/projects.md"]
last_updated: "2026-12-13"
---

# Manual Test: Projects, Proposals, Customers and Milestones

## Scope

Verifies the Projects page:

- Its Projects and Proposals tables as a Team Member sees them.
- Moving across a new milestone row by keyboard.
- Changing a proposal in its side panel.
- A customer's description, notes and commitments, and the features its row opens.
- A project's activities in its details.
- Adding a customer from a proposal's Customers, and a feature from a proposal's Features.
- A column added to Proposals, filled in, and approved with the proposal.
- A project's added column in its details.
- A milestone's details, changed there, and the links between it and its project.
- A proposal's Effort, typed in place of its features' total.

[Drafts of Projects, Proposals, Customers and Milestones](project-drafts-manual-test.md) verifies adding a project and a milestone, and approving, changing and removing them.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Team Member:** `team.member@fathom.test`
- **Product Manager:** `product.manager@fathom.test`
- **Project Manager:** `project.manager@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data), [Discard the Private Changes](manual-test-basics.md#discard-the-private-changes) and [Submit](manual-test-basics.md#submit).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Draft menu, the ⋯ menu, the side panel and dates. This test adds:

- **Tabs:** **Projects**, **Proposals**, **Customers** and **Milestones**, just after the page's heading, on the same line. The tab chosen is underlined.

## Test Cases

Run the test cases in order, starting with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

To run the test again, run Restore the Seed Data first.

### PROJ-01: A Team Member Sees the Projects Read Only

**Account:** Team Member, `team.member@fathom.test`; the first test case.

**Preconditions:** Restore the Seed Data run, then signed in with this account.

- [ ] `D63F` Select the **Projects** page in the left-hand menu.
  - **Expected:**
    - The **Projects** page opens.
    - The **Projects** tab is chosen.
    - The table's columns, from left to right, are **Name**, **Project ID**, **Owner**, **Customers**, **Proposals**, **Features**, **Activities**, **First milestone**, **Last milestone**, **Next delivery** and **Papers**.
    - There is a row for each of the five projects.
    - There is no **New project** button and no **New column** button.
  - **Notes:**

- [ ] `8FE4` Select the **Proposals** tab.
  - **Expected:**
    - The table's columns, from left to right, are **Name**, **Proposal ID**, **Link**, **Owner**, **Customers**, **Status**, **Features**, **Effort**, **Kick-off**, **Delivery** and **Team size**.
    - 'Cabin Wi-Fi Refresh''s **Effort** reads "2,400 h", in plain text.
    - 'Ore Sorting Study''s **Effort** reads "2,000 h", in grey italics.
    - There is no **New proposal** button.
  - **Notes:**

### PROJ-02: The Product Manager Adds a Customer

Moved to [Drafts of Projects, Proposals, Customers and Milestones](project-drafts-manual-test.md#proj-02-the-product-manager-adds-a-customer).

### PROJ-03: The Product Manager Adds a Proposal and Changes Its Status

Moved to [Drafts of Projects, Proposals, Customers and Milestones](project-drafts-manual-test.md#proj-03-the-product-manager-adds-a-proposal-and-changes-its-status).

### PROJ-04: The Product Manager Adds a Project With Milestones

Moved to [Drafts of Projects, Proposals, Customers and Milestones](project-drafts-manual-test.md#proj-04-the-product-manager-adds-a-project-with-milestones).

### PROJ-05: The Milestones Tab and a Project's Milestones

Moved to [Drafts of Projects, Proposals, Customers and Milestones](project-drafts-manual-test.md#proj-05-the-milestones-tab-and-a-projects-milestones).

### PROJ-06: The Project Manager Approves the Drafts

Moved to [Drafts of Projects, Proposals, Customers and Milestones](project-drafts-manual-test.md#proj-06-the-project-manager-approves-the-drafts).

### PROJ-07: The Product Manager Changes a Milestone, Then Removes the Project

Moved to [Drafts of Projects, Proposals, Customers and Milestones](project-drafts-manual-test.md#proj-07-the-product-manager-changes-a-milestone-then-removes-the-project).

### PROJ-08: The Project Manager Approves the Removal

Moved to [Drafts of Projects, Proposals, Customers and Milestones](project-drafts-manual-test.md#proj-08-the-project-manager-approves-the-removal).

### PROJ-09: Moving Across a New Milestone Row by Keyboard

**Account:** Product Manager, `product.manager@fathom.test`, changed from PROJ-01.

**Preconditions:** Signed in with this account. **Projects** page open, **Milestones** tab chosen.

- [ ] `98CE` In the empty row at the end of the table, type `Keyboard` in **Name**, then press Tab.
  - **Expected:** The **Project** cell opens for typing.
  - **Notes:**

- [ ] `0BF7` Press Tab.
  - **Expected:** The **Due** cell opens for typing.
  - **Notes:**

- [ ] `FB99` Press Tab.
  - **Expected:**
    - Focus moves to **Customer delivery**.
    - Its box stays unticked.
  - **Notes:**

- [ ] `7CAB` Press Shift+F10.
  - **Expected:** The row's menu opens, offering **Clear row**.
  - **Notes:**

- [ ] `6B3F` Select **Clear row**.
  - **Expected:** The row is empty again.
  - **Notes:**

### PROJ-10: The Product Manager Changes a Proposal in Its Side Panel

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-09 ended with.

**Preconditions:** Signed in with this account. **Projects** page open, **Proposals** tab chosen.

- [ ] `77F4` In the row 'Harbour Cranes Upgrade', open the row's ⋯ menu and select **Show details**.
  - **Expected:**
    - The side panel opens, headed 'Harbour Cranes Upgrade'.
    - Its first row is **Name**.
    - Pointing at each row shows a change button at its right.
  - **Notes:**

- [ ] `CC32` Select the change button beside **Proposal ID**.
  - **Expected:** A box opens for **Proposal ID**.
  - **Notes:**

- [ ] `C8EB` Clear the box, type `PRO-9000` and press Enter.
  - **Expected:**
    - **Proposal ID** shows `PRO-9000`.
    - A hollow violet dot is before `PRO-9000`.
    - Under it is 'PR-101'.
    - A green dot is before 'PR-101'.
    - The proposal's row in the table shows `PRO-9000` too.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

### PROJ-11: A Project's and a Proposal's Features

Proved by automated tests in `apps/web/src/projects-page-features.test.tsx` and `apps/web/src/projects-page-feature-namers.test.tsx`; the link from a project's details to a feature is covered by [LINK-02](feature-links-manual-test.md#link-02-a-projects-details-open-on-features) in Feature Links.

### PROJ-12: The Product Manager Adds a Feature a Project Needs

Proved by automated tests in `apps/web/src/projects-page-record-lists.test.tsx`, with a project drafted from a feature's side covered by [LINK-03](feature-links-manual-test.md#link-03-changing-a-features-projects-drafts-the-project) in Feature Links.

### PROJ-13: A Customer's Description and Notes

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-12 ended with.

**Preconditions:** Signed in with this account. **Projects** page open, **Customers** tab chosen.

- [ ] `8158` Select the ⋯ at the end of the row of 'Bluefin Harbour Authority', then **Show details**.
  - **Expected:**
    - Under **Details**: **Name**, **Description**, **Notes** and **Discussion**, in that order.
    - **Description** reads "Port operator running two container terminals and a ferry quay."
    - **Notes** shows the note folded, fading out, with **Show more** under it.
  - **Notes:**

- [ ] `DF74` Select **Show more**.
  - **Expected:** The whole note opens in a panel of its own under the details, with "Quarterly review" in bold and a bulleted list.
  - **Notes:**

### PROJ-16: The Product Manager Adds a Customer From a Proposal's Customers

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-13 ended with.

**Preconditions:** Signed in with this account. **Projects** page open, **Proposals** tab chosen, with the side panel of 'Fleet Tracking Bid' open from the details button at the right of its **Name** cell.

- [ ] `B3E1` Select the change button in the **Customers** row.
  - **Expected:**
    - A list of customers opens, with a search box.
    - The last item, under a line, reads "New customer", in blue.
  - **Notes:**

- [ ] `4D97` Type `Testing Ferries`.
  - **Expected:** The list holds only "New customer “Testing Ferries”", with no line above it.
  - **Notes:**

- [ ] `E05A` Press Enter.
  - **Expected:**
    - A second panel, headed **New customer**, opens under the details of 'Fleet Tracking Bid'.
    - Its **Name** shows `Testing Ferries`.
    - Before its **×** is a **Maximize** button, drawn as four corners pointing out.
    - **Cancel** and **Add** are at its foot.
  - **Notes:**

- [ ] `91CF` Select **Maximize** on the **New customer** panel.
  - **Expected:**
    - The **New customer** panel takes the side panel's whole height.
    - The details of 'Fleet Tracking Bid' are folded away.
    - The button is now **Restore**, drawn as four corners pointing in.
  - **Notes:**

- [ ] `743A` Press Enter, with **Restore** still focused.
  - **Expected:**
    - Both panels show again, one above the other.
    - The button is **Maximize** again and still has focus.
  - **Notes:**

- [ ] `C8D4` Select **Add**.
  - **Expected:**
    - The **New customer** panel is gone.
    - The **Customers** row names `Testing Ferries`, with a hollow violet dot before it.
    - The change button in the **Customers** row has focus.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

### PROJ-14: What a Customer Gets and Asks For

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-16 ended with.

**Preconditions:** Signed in with this account. **Projects** page open, **Customers** tab chosen.

- [ ] `7587` Look at the row of 'Kestrel Mining Cooperative'.
  - **Expected:**
    - **Projects** reads 'P-2017 Depot Operations', with 'P-2017' dimmed.
    - **Proposals** reads 'Ore Sorting Study'.
    - **Features** starts 'Barcode Scanning, Partner Portal', cut short where the column is too narrow for the rest.
  - **Notes:**

- [ ] `B074` Select the ⋯ at the end of the row of 'Kestrel Mining Cooperative'.
  - **Expected:**
    - The menu offers **Show all features**.
    - **Remove customer** is greyed out.
    - Under it, a line reads "P-2017 Depot Operations and 2 others name this customer."
  - **Notes:**

- [ ] `22DB` Select **Show all features**.
  - **Expected:**
    - The **Features** page opens.
    - Above the table, after **Views**, a pill reads "For Kestrel Mining Cooperative", with an × at its end.
    - The table shows only 'Barcode Scanning', 'Partner Portal', 'Parts Lookup' and 'Work Order Sync'.
  - **Notes:**

### PROJ-15: A Customer's Details

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-14 ended with.

**Preconditions:** Signed in with this account. **Projects** page open, **Customers** tab chosen.

- [ ] `4B55` Select the ⋯ at the end of the row of 'Kestrel Mining Cooperative', then **Show details**.
  - **Expected:**
    - The side panel's headings are **Details**, then **Commitments**.
    - Under **Details**, **Description** and **Notes** each read "None", dimmed.
    - Under **Commitments**, one to a line:
      - **Projects**: 'P-2017 Depot Operations', a link, with 'P-2017' dimmed.
      - **Proposals**: 'Ore Sorting Study', a link.
      - **Features**: 'Barcode Scanning', 'Partner Portal', 'Parts Lookup' and 'Work Order Sync', each a link on a line of its own.
  - **Notes:**

### PROJ-18: A Project's Activities

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-15 ended with.

**Preconditions:** **Projects** page open, **Projects** tab chosen.

- [ ] `9737` Open the ⋯ menu of 'Crane Control' and select **Show details**.
  - **Expected:**
    - Under **Activities**, the side panel lists 'Data migration', 'General' and 'Operator training', each a link on a line of its own.
    - **Activities**, the row's name, is a link, and **Add activity** is under the list.
  - **Notes:**

### PROJ-19: A Team Member Sees a Project's Activities

Covered by [PROJ-01](#proj-01-a-team-member-sees-the-projects-read-only), whose table shows **Activities**, with the details proved by automated tests in `apps/web/src/projects-page-project-activities.test.tsx`.

### PROJ-17: The Product Manager Adds a Project From a New Milestone's Row

Proved by automated tests in `apps/web/src/add-from-panel.test.tsx`; adding a record from a picker is covered by [PROJ-16](#proj-16-the-product-manager-adds-a-customer-from-a-proposals-customers).

### PROJ-20: The Product Manager Adds a New Feature to a Proposal

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-18 ended with.

**Preconditions:** **Projects** page open, **Proposals** tab chosen.

- [ ] `6C1E` Point at 'Harbour Cranes Upgrade' and select the details button at the right of its **Name** cell.
  - **Expected:**
    - The side panel opens, headed 'Harbour Cranes Upgrade'.
    - Under the features listed in its **Features** row are two outlined buttons, **Choose features** then **New feature**, at the left.
    - The **Features** row has no change button.
  - **Notes:**

- [ ] `A47D` Select **New feature**.
  - **Expected:**
    - A second panel, headed **New feature**, opens under the details of 'Harbour Cranes Upgrade'.
    - The cursor is in its **Name**.
    - Its **Status** reads 'Possible'.
  - **Notes:**

- [ ] `9C4E` Type `Fictional Quay Lights` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `0E93` Select **Add** at the foot of the **New feature** panel.
  - **Expected:**
    - The **New feature** panel closes.
    - **Features** names 'Fictional Quay Lights' last, with a hollow violet dot before it.
    - The header's 'Harbour Cranes Upgrade' has a hollow violet dot before it.
    - Focus is on **New feature**.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

### PROJ-21: The Product Manager Adds a Column to Proposals and Fills It

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-20 ended with.

**Preconditions:** **Projects** page open, **Proposals** tab chosen.

- [ ] `56C6` Select **New column**, at the right of the page's heading.
  - **Expected:**
    - The **New column** dialog opens.
    - **Type** reads **Text**.
  - **Notes:**

- [ ] `7D90` Type `Fictional Region` in **Name**.
  - **Expected:** **Name** holds `Fictional Region`.
  - **Notes:**

- [ ] `B079` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A `Fictional Region` column is added at the right end of the table, after **Finish**.
    - A hollow violet dot is before `Fictional Region` in its header.
  - **Notes:**

- [ ] `A039` Select the `Fictional Region` cell of 'Harbour Cranes Upgrade', type `North Sea` and press Enter.
  - **Expected:** The cell reads `North Sea`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `D2F3` Run Submit.
  - **Expected:**
    - The dot before `Fictional Region` in its header is filled yellow.
    - The dot before `North Sea` is filled yellow.
  - **Notes:**

### PROJ-22: The Project Manager Approves a Proposal With Its New Column

**Account:** Project Manager, `project.manager@fathom.test`, changed from PROJ-21.

**Preconditions:** Signed in with this account. **Projects** page open, **Proposals** tab chosen.

- [ ] `2A3D` In the ⋯ menu of 'Harbour Cranes Upgrade', select **Approve draft…**.
  - **Expected:**
    - A dialog asks "Approve 2 drafts?"
    - Under "Also approves the drafts these depend on:", it lists "the column Fictional Region".
  - **Notes:**

- [ ] `CAA0` Select **Approve** in the dialog.
  - **Expected:**
    - The `Fictional Region` header has no dot.
    - The `Fictional Region` cell of 'Harbour Cranes Upgrade' reads `North Sea`, with no dot.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### PROJ-23: Metrics Count Dates by Month

Proved by automated tests in `apps/web/src/projects-metrics.test.tsx` and `apps/web/src/metrics.test.ts`.

### PROJ-24: A Project's Details Show Its Sections and Added Column

**Account:** Product Manager, `product.manager@fathom.test`, changed from PROJ-22.

**Preconditions:** Restore the Seed Data run, then signed in with this account. **Projects** page open, **Projects** tab chosen.

- [ ] `B8D1` Point at 'Crane Control' and select the details button at the right of its **Name** cell.
  - **Expected:**
    - The side panel opens, headed 'Crane Control'.
    - Its sections are headed **Details**, **Columns**, **Milestones** and **Scope history**, in that order.
    - **Details** runs from **Name** to **Next delivery**, then **Discussion**.
    - Under **Columns**, **Papers** names four files: 'crane-inspection.pdf', 'berth-plan.png', 'quay-layout.png' and 'crane-site-notes.txt', in that order.
  - **Notes:**

### PROJ-25: A Milestone's Details

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-24 ended with.

**Preconditions:** Signed in with this account. **Projects** page open, **Milestones** tab chosen.

- [ ] `CEF7` Point at 'Factory test' and select the details button at the right of its **Name** cell.
  - **Expected:**
    - The side panel opens, headed 'Factory test', with its key under the name.
    - Under **Details** are **Name**, **Project**, **Due**, **Customer delivery** and **Discussion**.
    - **Project** reads 'P-2001 Crane Control', its name a link, with no change button beside it.
  - **Notes:**

- [ ] `139F` Select the change button beside **Name**, type a space and `passed` at the end, and press Enter.
  - **Expected:**
    - **Name** shows 'Factory test passed', with a hollow violet dot before it.
    - Under it is 'Factory test'.
    - The milestone's row in the table shows the new name too.
  - **Notes:**

- [ ] `744A` Select **Crane Control** beside **Project**.
  - **Expected:** The **Projects** tab opens, with Crane Control's details beside the table.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

### PROJ-26: The Product Manager Types and Clears a Proposal's Effort

**Account:** Product Manager, `product.manager@fathom.test`, the account PROJ-25 ended with.

**Preconditions:** Signed in with this account. **Projects** page open, **Proposals** tab chosen.

- [ ] `484C` Point at 'Ore Sorting Study' and select the details button at the right of its **Name** cell.
  - **Expected:**
    - The side panel opens, headed 'Ore Sorting Study'.
    - **Effort** follows **Features** under **Details**.
    - **Effort** reads "Features: 2,000 hours", in grey italics.
  - **Notes:**

- [ ] `EBF9` Select **Effort**, type `2500` and press Enter.
  - **Expected:**
    - **Effort** reads "2,500 hours", in plain text, with a hollow violet dot before it.
    - Under it, after a green dot, is "Features: 2,000 hours", in grey italics.
    - The row's **Effort** cell reads "2,500 h", in plain text.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.
