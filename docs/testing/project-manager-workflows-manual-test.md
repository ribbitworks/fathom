---
title: "Manual Test: Project Manager Workflows"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/help/working-as-a-project-manager.md", "docs/product/roles.md"]
last_updated: "2026-12-15"
---

# Manual Test: Project Manager Workflows

## Scope

Verifies the workflows of [Working as a Project Manager](../help/working-as-a-project-manager.md) on the seed data:

- Adding a proposal and winning it, and adding its project with the features it needs, approved by the Engineering Director with the proposal.
- Adding a column to Proposals.
- Keeping a project on track: its milestones, its scope history and its features.
- Choosing a feature's first cycle, moving another feature to a later cycle and a milestone to another date, and seeing what a release holds.
- Making a release with a note.
- Seeing who works on what in Capacity's People and Features tabs.
- Checking, approving and rejecting others' drafts on the Drafts page.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with:

- A browser window at least 1,440 pixels wide.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Project Manager:** `project.manager@fathom.test`
- **Engineering Director:** `engineering.director@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Reset the Database](manual-test-basics.md#reset-the-database) and [Submit](manual-test-basics.md#submit).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Private button, the Group by menu, the details button, the side panel, tabs and seeded dates. This test adds:

- **Typed dates:** unlike the Basics' dates, this test's steps type dates as digits with no separators, such as `20300415`.

## Test Cases

Run the test cases in order, in about 35 minutes. Start with Start Fathom, then Reset the Database. Record each step's result as [Recording Results](manual-test-basics.md#recording-results) sets out.

### PROJECT-01: A Project Is Kept on Track

**Account:** Project Manager, `project.manager@fathom.test`; the first test case.

**Preconditions:** Reset the Database run. Signed out.

- [ ] `C618` Sign in as the Project Manager, `project.manager@fathom.test`.
  - **Expected:** The **Overview** page opens, reading "Acting as Project Manager".
  - **Notes:**

- [ ] `704A` Select the **Projects** link beside **Update Projects and Proposals**.
  - **Expected:**
    - The **Projects** page opens.
    - The **Projects** tab is chosen.
  - **Notes:**

- [ ] `AA7F` Select the details button at the right of the **Name** cell of 'Depot Operations'.
  - **Expected:**
    - The side panel is headed 'Depot Operations'.
    - Under **Milestones** are 'Depot pilot', dated before today, and 'All depots live', dated after it.
    - Each is followed by ", customer delivery".
    - **Next delivery** shows the date of 'All depots live'.
  - **Notes:**

- [ ] `B474` Read **Scope history**, at the end of the panel.
  - **Expected:**
    - 'Barcode Scanning', 'Work Order Sync' and 'Parts Lookup' are listed, in that order.
    - Each is followed in grey by "Added" and a date.
  - **Notes:**

- [ ] `34CA` Open the **⋯** menu of 'Depot Operations' in the table, and select **Show on Features**.
  - **Expected:**
    - The **Features** page opens, showing only 'Parts Lookup', 'Barcode Scanning' and 'Work Order Sync'.
    - A pill above the table reads "Projects: P-2017 Depot Operations".
  - **Notes:**

### PROJECT-02: Who Works on What, by Month and by Work

**Account:** Project Manager, `project.manager@fathom.test`, the same as PROJECT-01.

**Preconditions:** Signed in with this account.

- [ ] `BACA` Select the **Capacity** page in the left-hand menu, then the **Features** tab.
  - **Expected:**
    - The page is headed **Capacity**, with **Features** chosen in its tabs.
    - **Group by** is above the table, naming no grouping.
    - The table has a **Work** column on the left, listing features and activities.
    - The table has a column for each month; the current month is the second beside the **Work** column, after last month.
  - **Notes:**

- [ ] `BC1E` Select **Feature team** in the Group by menu.
  - **Expected:**
    - The rows are grouped under the feature teams in order of name, then **No feature team**.
    - Each team's name follows a small square in its colour; a team with no colour has no square.
    - A team with a lead names it after its count, such as "Lead Avery Fictional".
  - **Notes:**

- [ ] `BD46` Select the **People** tab.
  - **Expected:**
    - **People** is chosen in the **Capacity** page's tabs.
    - The table has a **Person** column on the left, and the current month is the second month beside it, after last month.
  - **Notes:**

- [ ] `5181` Select **Feature team** in the Group by menu.
  - **Expected:**
    - It is grouped by **Feature team**.
    - Cells list features, each on a line of its own with its percentage at the right, such as "50%".
  - **Notes:**

- [ ] `FBBB` Search for `Silje Holm-Schrøder`, and read her cell in the current month's column.
  - **Expected:**
    - The cell lists 'Offline Sync' with "75%" and 'Usage Alerts' with "50%".
    - Its last line reads "Over", with "+25%" at the right.
    - "Over" and "+25%" are red and bold.
  - **Notes:**

### PROJECT-03: Others' Drafts Are Approved and Rejected

**Account:** Project Manager, `project.manager@fathom.test`, the same as PROJECT-02.

**Preconditions:** None beyond PROJECT-02.

- [ ] `AF7A` Select the **Drafts** page in the left-hand menu.
  - **Expected:** The **Drafts** page opens, with **To decide** chosen beside the page's title.
  - **Notes:**

- [ ] `59A3` Search for `Search and discovery`.
  - **Expected:** One row is shown, with a tick box:
    - **Record** reads 'Search and discovery'.
    - **What changes** sets **Name** from "Search" to "Search and discovery".
    - **Type** reads "Feature team".
    - **Made by** reads "Engineering Operations Manager".
  - **Notes:**

- [ ] `FD04` Point at that row, and select the details button that shows at the right of its **Record** cell.
  - **Expected:** A details panel opens beside the table:
    - Its title is a yellow dot, then 'Search and discovery'.
    - **State** reads "Waiting".
    - **What changes** sets **Name** from "Search" to "Search and discovery".
    - **Made by** reads "Engineering Operations Manager".
  - **Notes:**

- [ ] `BE6F` Tick that row's tick box.
  - **Expected:**
    - The tick box is ticked.
    - At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `9D51` Select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 1 draft?" opens.
  - **Notes:**

- [ ] `D32E` Select **Approve** in the dialog.
  - **Expected:** A notification says "Approved 1 draft."
  - **Notes:**

- [ ] `4CBA` Search for `Simone Jean`.
  - **Expected:** One row is shown, with a tick box:
    - **Record** reads 'Simone Jean'.
    - **What changes** changes **Reports to** from "Viktoria Holmberg" to "Silje Holm-Schrøder".
    - After that, **What changes** changes **Reporting since** from one date to another.
    - **Type** reads "Person".
    - **Made by** reads "Engineering Operations Manager".
  - **Notes:**

- [ ] `F85F` Tick that row's tick box.
  - **Expected:**
    - The tick box is ticked.
    - At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `ADC8` Select **Reject…** at the right of the page's heading.
  - **Expected:**
    - A dialog titled "Reject 1 draft?" opens.
    - It has a **Reason** box.
  - **Notes:**

- [ ] `5B0B` Type `Fictional reason: wait for the new team plan.` in **Reason**.
  - **Expected:** **Reason** shows what was typed.
  - **Notes:**

- [ ] `5B7D` Select **Reject**.
  - **Expected:**
    - A notification says "Rejected 1 draft."
    - The table reads "No matching drafts".
  - **Notes:**

### PROJECT-04: A Project Manager Keeps a View of One Project's Milestones

Covered by [VIEW-01](saved-views-manual-test.md#view-01-a-personal-view-is-kept-to-its-maker) in Saved Views.

### PROJECT-05: A Proposal Is Won, and Its Project Given a Feature

**Account:** Project Manager, `project.manager@fathom.test`, the same as PROJECT-03.

**Preconditions:** None beyond PROJECT-03.

- [ ] `BA28` Select the **Projects** page in the left-hand menu.
  - **Expected:** The **Projects** page opens.
  - **Notes:**

- [ ] `3FD7` Select the **Proposals** tab.
  - **Expected:** The table lists the proposals.
  - **Notes:**

- [ ] `CAA7` Select **New proposal**.
  - **Expected:** The side panel opens, headed **New proposal**.
  - **Notes:**

- [ ] `0F14` Type `Fictional Ferry Proposal` in **Name**, and press Enter.
  - **Expected:**
    - The side panel is headed with a hollow violet dot before `Fictional Ferry Proposal`.
    - **Status** reads "Open".
  - **Notes:**

- [ ] `B944` Select the change button in the **Status** row, and choose **Won**.
  - **Expected:** **Status** shows "Won".
  - **Notes:**

- [ ] `85FB` Select the **Projects** tab, then **New project**.
  - **Expected:** The side panel opens, headed **New project**.
  - **Notes:**

- [ ] `DD04` Select the change button in the **Customers** row, pick 'Bluefin Harbour Authority', and press Enter.
  - **Expected:** **Customers** shows 'Bluefin Harbour Authority'.
  - **Notes:**

- [ ] `CF2D` Select the change button in the **Proposals** row, pick `Fictional Ferry Proposal`, and press Enter.
  - **Expected:** **Proposals** shows `Fictional Ferry Proposal`.
  - **Notes:**

- [ ] `F0BB` Type `Fictional Harbour Lights` in **Name**, and press Enter.
  - **Expected:**
    - The side panel is headed with a hollow violet dot before `Fictional Harbour Lights`.
    - **First milestone**, **Last milestone** and **Next delivery** read "None".
  - **Notes:**

- [ ] `3A1A` Select **Add milestone**.
  - **Expected:** A dialog titled "New milestone" opens.
  - **Notes:**

- [ ] `1C84` Tick **Customer delivery**.
  - **Expected:** **Customer delivery** is ticked.
  - **Notes:**

- [ ] `9A53` Type `Pilot` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `1F9A` Type `20300315` in **Due**, and press Enter.
  - **Expected:**
    - The dialog closes.
    - Under **Milestones**, a hollow violet dot before `Pilot`.
    - Under `Pilot`, the date for `2030-03-15` and ", customer delivery".
    - **First milestone**, **Last milestone** and **Next delivery** each show the date for `2030-03-15`.
  - **Notes:**

- [ ] `93D7` Select the **Features** cell of `Fictional Harbour Lights`, press Enter, type `Scheduler`, and press Enter to pick 'Scheduler API'.
  - **Expected:**
    - A list of features is open, with a search box.
    - 'Scheduler API' has a tick.
  - **Notes:**

- [ ] `1D41` Press Enter.
  - **Expected:** The list closes, and the **Features** cell names 'Scheduler API'.
  - **Notes:**

- [ ] `4E89` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### PROJECT-06: A Feature and a Milestone Move When Dates Change

**Account:** Project Manager, `project.manager@fathom.test`, the same as PROJECT-05.

**Preconditions:** None beyond PROJECT-05.

- [ ] `294B` Select the **Features** page in the left-hand menu.
  - **Expected:** The **Features** page opens.
  - **Notes:**

- [ ] `DF81` Select **Clear view** in the Views menu.
  - **Expected:** The table lists every feature.
  - **Notes:**

- [ ] `13DC` In the row 'Partner Portal', select the **Target cycle** cell, press Enter, and choose the 'Platform' schedule's cycle two quarters after the one today is in, such as **Platform: 27.2**.
  - **Expected:**
    - **Target cycle** reads the cycle chosen, with a hollow violet dot before it.
    - **Release** names 'Harbor 3'.
  - **Notes:**

- [ ] `E166` Search for `Scheduler API`.
  - **Expected:** Only the row of 'Scheduler API' is listed.
  - **Notes:**

- [ ] `F5F8` Select its **Target cycle** cell, press Enter, and choose the cycle listed after the one it shows.
  - **Expected:**
    - **Target cycle** reads the cycle chosen, with a hollow violet dot before it.
    - **Release** names 'Harbor 3'.
  - **Notes:**

- [ ] `4D28` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

- [ ] `4EAA` Select the **Releases** page in the left-hand menu, then the **Releases** tab.
  - **Expected:** The table lists the releases, 'Harbor 3' among them.
  - **Notes:**

- [ ] `5482` Select the details button at the right of the first cell of the row for 'Harbor 3'.
  - **Expected:**
    - The side panel is headed 'Harbor 3'.
    - Its **Features** row lists 'Scheduler API' among its features, one to a line.
    - **Show on Features** is under the list.
  - **Notes:**

- [ ] `F5B9` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The table lists the projects.
  - **Notes:**

- [ ] `BC4D` Select the details button at the right of the **Name** cell of 'Depot Operations'.
  - **Expected:** Under **Milestones**, 'All depots live' is listed after 'Depot pilot'.
  - **Notes:**

- [ ] `5DEB` Open the **⋯** menu of 'All depots live' under **Milestones**, and select **Edit…**.
  - **Expected:** A dialog titled "Edit milestone" opens, with 'All depots live' in **Name**.
  - **Notes:**

- [ ] `2CDA` Clear **Due**, and type `20300415`.
  - **Expected:** **Due** shows the date typed.
  - **Notes:**

- [ ] `9E47` Select **Save**.
  - **Expected:**
    - The dialog closes.
    - Under **Milestones**, 'All depots live' shows the date for `2030-04-15`, with a hollow violet dot before it.
    - **Next delivery** shows the date for `2030-04-15`.
  - **Notes:**

- [ ] `4F1A` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### PROJECT-07: A Release Is Made, With a Note

**Account:** Project Manager, `project.manager@fathom.test`, the same as PROJECT-06.

**Preconditions:** Signed in with this account. **Releases** page open from the left-hand menu.

- [ ] `38DB` Select **New release**.
  - **Expected:** A dialog titled "New release" opens, whose first field is **Schedule**.
  - **Notes:**

- [ ] `1C70` Choose 'Field Apps' in **Schedule**.
  - **Expected:** **Name**, **First cycle**, **Last cycle**, an empty **Ships on** and **Colour** follow it.
  - **Notes:**

- [ ] `B1A8` Type `Fictional Harbor 4` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `1FE0` Choose the last cycle in the list in **First cycle**.
  - **Expected:** **First cycle** shows the cycle chosen.
  - **Notes:**

- [ ] `D146` Choose the last cycle in the list in **Last cycle**.
  - **Expected:** The empty **Ships on** field shows, in grey, that cycle's last day followed by "(end of" and the cycle's name, such as "Jan 31, 2029 (end of FA29.1)".
  - **Notes:**

- [ ] `C642` Select **Make release**.
  - **Expected:**
    - A notification says "Drafted the new release."
    - The side panel is headed with a hollow violet dot before `Fictional Harbor 4`.
  - **Notes:**

- [ ] `67E5` Select the **⋯** button at the right of the first cell of the row for `Fictional Harbor 4`, then **Add note…**.
  - **Expected:**
    - A panel titled "Note for Fictional Harbor 4" opens beside the release's details.
    - **Editor** is chosen.
  - **Notes:**

- [ ] `C123` Type `Fictional ferry timetables`.
  - **Expected:** The note shows what was typed.
  - **Notes:**

- [ ] `58FA` Select **Save**.
  - **Expected:**
    - A notification says "Drafted the note on Fictional Harbor 4."
    - The note's panel closes.
    - The **Note** row in the release's details reads `Fictional ferry timetables`.
  - **Notes:**

- [ ] `FF3E` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### PROJECT-08: A Column Is Added to Proposals

**Account:** Project Manager, `project.manager@fathom.test`, the same as PROJECT-07.

**Preconditions:** None beyond PROJECT-07.

- [ ] `959F` Select the **Projects** page in the left-hand menu.
  - **Expected:** The **Projects** page opens.
  - **Notes:**

- [ ] `74B9` Select the **Proposals** tab.
  - **Expected:** The table lists the proposals.
  - **Notes:**

- [ ] `7C32` Select **New column**.
  - **Expected:** A dialog titled **New column** opens.
  - **Notes:**

- [ ] `203B` Type `Fictional Region` in **Name**, and press Enter.
  - **Expected:** A `Fictional Region` column is at the right end of the table, with a hollow violet dot before its name in the header.
  - **Notes:**

- [ ] `5F7C` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### PROJECT-09: The Engineering Director Approves the Project With the Proposal It Depends On

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from PROJECT-08.

**Preconditions:** PROJECT-05 done. Signed in with this account. **Projects** page open from the left-hand menu, **Projects** tab chosen.

- [ ] `A361` Open the **⋯** menu of `Fictional Harbour Lights`, and select **Approve draft…**.
  - **Expected:**
    - A dialog titled "Approve 2 drafts?" opens.
    - Under "Also approves the drafts these depend on:", it lists "the proposal Fictional Ferry Proposal".
  - **Notes:**

- [ ] `383E` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 2 drafts."
    - `Fictional Harbour Lights` has no dot.
  - **Notes:**

**Afterwards:** Run Reset the Database.
