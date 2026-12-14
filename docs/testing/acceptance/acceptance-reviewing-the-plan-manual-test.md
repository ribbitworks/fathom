---
title: "Manual Test: Acceptance, Reviewing the Plan"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-planning-the-work-manual-test.md", "docs/help/working-as-a-project-manager.md", "docs/help/working-as-a-product-manager.md", "docs/help/working-as-an-engineering-director.md", "docs/help/how-work-moves-between-roles.md", "docs/help/drafts-page.md", "docs/help/discussions.md", "docs/help/keys-and-links.md", "docs/help/mentions.md", "docs/product/roles.md"]
last_updated: "2026-12-14"
---

# Manual Test: Acceptance, Reviewing the Plan

## Scope

Verifies that the plan [Planning the Work](acceptance-planning-the-work-manual-test.md) submitted passes between roles until nothing waits, as [Working as a Project Manager](../../help/working-as-a-project-manager.md) and [How Work Moves Between Roles](../../help/how-work-moves-between-roles.md) describe:

- The Project Manager rejects the release with a reason, approves the rest of the plan in one pass, changes a project's owner, adds a milestone and goes from the project to its features.
- The Project Manager mentions the Product Manager in a feature's discussion, naming another feature by its key.
- The Product Manager changes the rejected release, reads the mention at its message, and takes a feature off the proposal with a reason.
- The Product Manager approves the Project Manager's drafts, then is asked which owner of a project to keep.
- The Engineering Director signs in for the first time, approves the rest, and reads the plan and how the rejected release went.

## Test Environment

What [Planning the Work](acceptance-planning-the-work-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide, signed in as the Product Manager on the **Projects** page, with 22 drafts waiting and the Private button reading **Private (1)**.
- The password list, open in a plain text editor.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made these accounts:

- **Project Manager:** `tomas.reed@fathom.test`, shown in Fathom as `Tomas Reed`, with the password `fictional tomas password`
- **Product Manager:** `priya.lund@fathom.test`, shown in Fathom as `Priya Lund`, with the password `fictional priya password`
- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, whose first sign-in is in this test, with the new password `fictional odile password`

## Common Procedures

This test uses [Change a Generated Password](../manual-test-basics.md#change-a-generated-password) and [Submit](../manual-test-basics.md#submit). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, a row's slot, the Private button, the tick box, the side panel, the details button, the change button, the ⋯ menu and the Group by menu. This test adds:

- **Typed dates:** unlike the Basics' dates, this test's steps type dates as digits with no separators, such as `20300901`.
- **Next year:** the year after the current one. Its first cycles are named by its last two digits and their number, such as "27.2" for the second in 2027; the examples after "such as" are for a run in 2026.

## Test Cases

Run the test cases in order, in about 50 minutes, straight after [Planning the Work](acceptance-planning-the-work-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Feature Teams](acceptance-feature-teams-manual-test.md) follows on from the last test case.

### REVIEW-01: The Release Is Rejected With a Reason

**Account:** Project Manager, `tomas.reed@fathom.test`, changed from PLAN-12 in [Planning the Work](acceptance-planning-the-work-manual-test.md); the first test case. The first step signs in as this account.

**Preconditions:** [Planning the Work](acceptance-planning-the-work-manual-test.md) run just before.

- [ ] `B45C` Sign out from the account menu, and sign in as the Project Manager, `tomas.reed@fathom.test`, with the password `fictional tomas password`.
  - **Expected:** The top bar's right end shows `Tomas Reed`.
  - **Notes:**

- [ ] `13AA` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Twenty-two rows are shown, each with a tick box and **Made by** "Priya Lund as Product Manager":
      - "Fictional Spring in Fictional Mainline", with **Type** "Release"
      - "Fictional Mainline", with **Type** "Schedule"
      - "Region on Proposals", "Fictional support on Projects", "Fictional berths on Customers", "Fictional sign-off on Milestones", "Depends on on Features", "Fictional notice on Releases" and "Fictional review on Schedules", each with **Type** "Column"
      - `Fictional keeper briefing`, with **Type** "Activity"
      - `Fictional Ferry Co-op`, `Fictional Lighthouse Trust` and `Fictional Pier Market`, each with **Type** "Customer"
      - "FLR-1 Fictional Lamp Room", "FTG-1 Fictional Tide Gauge" and "FPL-1 Fictional Pier Lights", each with **Type** "Project"
      - "Lamp trial of FLR-1 Fictional Lamp Room" and "Lamps lit of FLR-1 Fictional Lamp Room", each with **Type** "Milestone"
      - `Fictional Tide Tables`, `Fictional Lamp Schedule` and `Fictional Gauge Alerts`, each with **Type** "Feature"
      - `Fictional Harbour Bid`, with **Type** "Proposal"
  - **Notes:**

- [ ] `5C64` Type `Fictional Spring` in the search box.
  - **Expected:** One row is shown, whose **Record** reads "Fictional Spring in Fictional Mainline".
  - **Notes:**

- [ ] `A10A` Tick that row's tick box.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `3B96` Select **Reject…** at the right of the page's heading.
  - **Expected:** A dialog titled "Reject 1 draft?" opens, with a **Reason** box.
  - **Notes:**

- [ ] `3F40` Type `Fictional reason: ship it at the end of the second cycle.` in **Reason**.
  - **Expected:** **Reason** shows what was typed.
  - **Notes:**

- [ ] `F797` Select **Reject**.
  - **Expected:**
    - A notification says "Rejected 1 draft."
    - The table reads "No matching drafts".
  - **Notes:**

### REVIEW-02: The Rest of the Plan Is Approved in One Pass

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as REVIEW-01.

**Preconditions:** REVIEW-01 done. **Drafts** page open.

- [ ] `F7A5` Clear the search box.
  - **Expected:**
    - Twenty-one rows are shown.
    - No row reads "Fictional Spring in Fictional Mainline".
  - **Notes:**

- [ ] `D8A1` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 21 drafts…**.
  - **Notes:**

- [ ] `E7B9` Select **Approve 21 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 21 drafts?" opens.
  - **Notes:**

- [ ] `F3AE` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 21 drafts."
    - The table reads "No drafts".
  - **Notes:**

- [ ] `0B7F` Select **All drafts** beside the page's title.
  - **Expected:** The table reads "No drafts".
  - **Notes:**

### REVIEW-03: A Project Is Kept on Track

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as REVIEW-02.

**Preconditions:** REVIEW-02 done.

- [ ] `EE07` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:**
    - The table lists `Fictional Lamp Room`, `Fictional Tide Gauge` and `Fictional Pier Lights`, with no dots.
    - The `Fictional support` cell of `Fictional Lamp Room` reads "40 h", with no dot.
  - **Notes:**

- [ ] `1D65` Select the **Owner** cell of `Fictional Pier Lights`, press Enter, type `Dara`, and choose `Dara Finch`.
  - **Expected:**
    - The cell reads `Dara Finch`, with a hollow violet dot before it.
    - A Live row under it reads `Odile Brandt`.
  - **Notes:**

- [ ] `D3C8` Select the details button at the right of the **Name** cell of `Fictional Lamp Room`.
  - **Expected:**
    - The side panel is headed `Fictional Lamp Room`.
    - **Customers** shows `Fictional Ferry Co-op`.
    - Under **Milestones**, `Lamp trial` and `Lamps lit`.
    - Under **Scope history**, `Fictional Tide Tables` and `Fictional Lamp Schedule`, each followed by "Added" and today's date, with no dots.
  - **Notes:**

- [ ] `F58C` Select **Add milestone**.
  - **Expected:** A dialog titled "New milestone" opens.
  - **Notes:**

- [ ] `96CF` Type `Keepers trained` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `DA6C` Type `20300901` in **Due**.
  - **Expected:** **Due** shows the date typed.
  - **Notes:**

- [ ] `559C` Tick **Customer delivery**.
  - **Expected:** **Customer delivery** is ticked.
  - **Notes:**

- [ ] `9E0E` Select **Add milestone** in the dialog.
  - **Expected:**
    - `Keepers trained` is listed after `Lamps lit`, with a hollow violet dot before it.
    - **Last milestone** shows September 1, 2030.
  - **Notes:**

- [ ] `D24D` Run Submit.
  - **Expected:** The Private button, which read **Private (2)**, is gone.
  - **Notes:**

### REVIEW-04: The Project's Features Are Found From It

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as REVIEW-03.

**Preconditions:** REVIEW-03 done. **Projects** page open, on the **Projects** tab.

- [ ] `EBBA` Select **Show on Features** in the ⋯ menu of `Fictional Lamp Room`.
  - **Expected:**
    - The **Features** page opens showing only `Fictional Tide Tables` and `Fictional Lamp Schedule`.
    - A pill above the table reads "Projects: FLR-1 Fictional Lamp Room".
  - **Notes:**

- [ ] `EB97` Select the **×** on the pill.
  - **Expected:** The pill is gone, and the table lists the three features.
  - **Notes:**

### REVIEW-05: A Feature's Discussion Asks the Product Manager, Naming Another Feature

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as REVIEW-04.

**Preconditions:** REVIEW-04 done. **Features** page open, listing the three features.

- [ ] `B941` Select the details button at the right of the **Name** cell of `Fictional Lamp Schedule`, and write down the key under its name.
  - **Expected:** The side panel is headed `Fictional Lamp Schedule`, with a key starting "#FEATURE-" under it.
  - **Notes:**

- [ ] `CD2B` Select the details button at the right of the **Name** cell of `Fictional Tide Tables`.
  - **Expected:** The side panel is headed `Fictional Tide Tables`.
  - **Notes:**

- [ ] `B91E` Select the **Discussion** row.
  - **Expected:** The Discussion panel opens under the side panel, reading "No messages yet."
  - **Notes:**

- [ ] `6B9A` Select **Add message**.
  - **Expected:** An editor opens at the bottom of the panel, with the cursor in it.
  - **Notes:**

- [ ] `1370` Type `@pri`.
  - **Expected:**
    - A list of accounts opens by the **@**.
    - **Priya Lund** is highlighted, with **Product Manager** under it.
  - **Notes:**

- [ ] `0ED3` Press Enter.
  - **Expected:**
    - The list closes.
    - The editor shows **@Priya Lund**.
  - **Notes:**

- [ ] `31F7` Type `can this ship before`, a space, the key written down in `B941`, a space, then `does?`.
  - **Expected:** The editor reads "@Priya Lund can this ship before", the key, then "does?".
  - **Notes:**

- [ ] `16F5` Select **Post**.
  - **Expected:**
    - The message shows under `Tomas Reed`.
    - It reads "@Priya Lund can this ship before", the key, `Fictional Lamp Schedule`, then "does?".
    - The key is dimmed, and `Fictional Lamp Schedule` after it is a link.
  - **Notes:**

### REVIEW-06: The Rejected Release Is Changed

**Account:** Product Manager, `priya.lund@fathom.test`, changed from REVIEW-05. The first step signs in as this account.

**Preconditions:** REVIEW-05 done.

- [ ] `9BD2` Sign out from the account menu, and sign in as the Product Manager, `priya.lund@fathom.test`, with the password `fictional priya password`.
  - **Expected:** The top bar's right end shows `Priya Lund`.
  - **Notes:**

- [ ] `933C` Select the **Releases** page in the left-hand menu, then the **Releases** tab.
  - **Expected:** The row of `Fictional Spring` has a red dot in a ring in its slot, and is faintly red.
  - **Notes:**

- [ ] `F87A` Open the ⋯ menu of `Fictional Spring`.
  - **Expected:**
    - The menu shows a red dot in a ring, then "Rejected, added".
    - Under it, "Reason: Fictional reason: ship it at the end of the second cycle."
    - The menu offers **Submit for approval…** and **Discard private change**.
  - **Notes:**

- [ ] `B9E5` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `E864` Select the details button at the right of the first cell of the row for `Fictional Spring`.
  - **Expected:** The release's details open on the right, headed `Fictional Spring`, with a **Cycles** row.
  - **Notes:**

- [ ] `AFDC` Select the change button in the **Cycles** row.
  - **Expected:**
    - A dialog titled "Change the cycles of Fictional Spring" opens.
    - **First cycle** and **Last cycle** each read next year's first cycle.
  - **Notes:**

- [ ] `6CA7` Choose next year's second cycle in **Last cycle**, such as "27.2 (Apr 1 to Jun 30, 2027)".
  - **Expected:** **Last cycle** shows the cycle chosen.
  - **Notes:**

- [ ] `ECBC` Select **Save**.
  - **Expected:**
    - The dialog closes.
    - The panel's heading still has a red dot in a ring before it.
    - **Cycles** lists next year's first two cycles.
    - **Ships on** reads June 30 of next year.
    - The Private button reads **Private (2)**.
  - **Notes:**

### REVIEW-07: The Product Manager Reads a Mention at Its Message

**Account:** Product Manager, `priya.lund@fathom.test`, the same as REVIEW-06.

**Preconditions:** REVIEW-06 done.

- [ ] `73B5` Select the **Overview** page in the left-hand menu.
  - **Expected:**
    - **Mentions** in the left-hand menu is in bold, with **1** after it.
    - A card headed "Mentions (1)" under the greeting reads `Tomas Reed` on `Fictional Tide Tables`, then, dimmed, a message starting "@Priya Lund can this ship before".
  - **Notes:**

- [ ] `ECCE` Select **Show on Mentions** under the card.
  - **Expected:** The **Mentions** page opens, with one row reading, in order:
    - **Where:** `Fictional Tide Tables`.
    - **Who:** `Tomas Reed`.
    - **Message:** starting "@Priya Lund can this ship before".
  - **Notes:**

- [ ] `6B65` Point at the row and select its **Show message** button.
  - **Expected:**
    - The **Features** page opens, with the side panel of `Fictional Tide Tables`.
    - The Discussion panel is open under it, with the message of `Tomas Reed` in view.
    - In the message, the key of `Fictional Lamp Schedule` is dimmed, with `Fictional Lamp Schedule` after it as a link.
    - **Mentions** in the left-hand menu is no longer bold, with no number after it.
  - **Notes:**

- [ ] `165D` Select `Fictional Lamp Schedule` in the message.
  - **Expected:** The side panel is headed `Fictional Lamp Schedule`.
  - **Notes:**

### REVIEW-08: A Feature Is Taken Off the Proposal, and Submitting Leaves the Owner Waiting

**Account:** Product Manager, `priya.lund@fathom.test`, the same as REVIEW-07.

**Preconditions:** REVIEW-07 done.

- [ ] `0C07` Select the **Projects** page in the left-hand menu.
  - **Expected:** The **Projects** page opens.
  - **Notes:**

- [ ] `7DF1` Select the **Proposals** tab.
  - **Expected:** The **Features** cell of `Fictional Harbour Bid` names `Fictional Tide Tables` and `Fictional Gauge Alerts`.
  - **Notes:**

- [ ] `A8B6` Select the **Features** cell of `Fictional Harbour Bid`, and press Enter.
  - **Expected:** A list of features opens, with `Fictional Tide Tables` and `Fictional Gauge Alerts` picked.
  - **Notes:**

- [ ] `2FC7` Type `Gauge`, and press Enter.
  - **Expected:** `Fictional Gauge Alerts` has no tick.
  - **Notes:**

- [ ] `DA9C` Press Enter again.
  - **Expected:** The **Features** cell names `Fictional Gauge Alerts`, struck through after a hollow violet dot, then `Fictional Tide Tables`.
  - **Notes:**

- [ ] `F142` Select **Show details** in the ⋯ menu of `Fictional Harbour Bid`.
  - **Expected:**
    - Under **Scope history**, the first row has a hollow violet dot, then `Fictional Gauge Alerts`.
    - Its next line reads "Removed" and today's date, in grey.
  - **Notes:**

- [ ] `13A6` Select the change button at the right of the first row under **Scope history**.
  - **Expected:** An empty box opens under "Removed" and today's date, with the cursor in it.
  - **Notes:**

- [ ] `18B5` Type `Fictional reason: the bid covers tide times only`, and press Enter.
  - **Expected:** The first row's last line reads "Reason: Fictional reason: the bid covers tide times only".
  - **Notes:**

- [ ] `F818` Select **Private (3)** in the top bar.
  - **Expected:** The **Drafts** page opens, with **Private** chosen beside its title.
  - **Notes:**

- [ ] `8A90` Tick the box in the heading of the table.
  - **Expected:**
    - At the right of the page's heading, **Submit 2 changes…** is not greyed out.
    - Above the table, in grey text: "1 waits for Tomas Reed's draft."
  - **Notes:**

- [ ] `377A` Select **Submit 2 changes…**.
  - **Expected:**
    - A notification reads "Submitted 2 changes. 1 waits for Tomas Reed's draft."
    - The top bar shows **Private (1)**.
  - **Notes:**

### REVIEW-09: The Product Manager Approves the Project Manager's Drafts, Then Is Asked Which Owner to Keep

**Account:** Product Manager, `priya.lund@fathom.test`, the same as REVIEW-08.

**Preconditions:** REVIEW-08 done.

- [ ] `B718` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Four rows are shown, each with a tick box:
      - "Keepers trained of FLR-1 Fictional Lamp Room", with **Type** "Milestone" and **Made by** "Tomas Reed as Project Manager"
      - "FPL-1 Fictional Pier Lights", with **Type** "Project" and **Made by** "Tomas Reed as Project Manager"
      - "Fictional Spring in Fictional Mainline", with **Type** "Release", and `Fictional Harbour Bid`, with **Type** "Proposal", each with **Made by** "Priya Lund as Product Manager" and followed by a grey **Needs another approver** box
  - **Notes:**

- [ ] `7E6D` Tick the tick box of the row of "Keepers trained of FLR-1 Fictional Lamp Room".
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `A059` Tick the tick box of the row of "FPL-1 Fictional Pier Lights".
  - **Expected:** The button reads **Approve 2 drafts…**.
  - **Notes:**

- [ ] `B97E` Select **Approve 2 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 2 drafts?" opens.
  - **Notes:**

- [ ] `B7AC` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 2 drafts."
    - The two rows of the Product Manager's own drafts are left.
  - **Notes:**

- [ ] `E502` Select **Private (1)** in the top bar.
  - **Expected:** **Private** is chosen beside the page's title, with one row.
  - **Notes:**

- [ ] `60F6` Tick the box in the heading of the table.
  - **Expected:** At the right of the page's heading, **Submit 1 change…** is not greyed out.
  - **Notes:**

- [ ] `4E85` Select **Submit 1 change…**.
  - **Expected:**
    - A dialog titled "Submit 1 change?" opens.
    - Its first line reads "Someone else also changed the project Fictional Pier Lights's Owner.", then "It was Odile Brandt." in grey.
    - Under it, two sides: `Ada Quill`, with "Private" under the name, and `Dara Finch`, with "Live" under the name.
    - **Submit 1 change** is greyed out.
  - **Notes:**

- [ ] `0A2C` Select the side that reads `Dara Finch`.
  - **Expected:**
    - That side is filled in blue.
    - **Submit 1 change** is no longer greyed out.
  - **Notes:**

- [ ] `54B5` Select **Submit 1 change** in the dialog.
  - **Expected:**
    - A notification says "Nothing was submitted."
    - The Private button is gone.
  - **Notes:**

### REVIEW-10: The Engineering Director Signs In and Approves the Rest

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from REVIEW-09. The first step signs out the Product Manager.

**Preconditions:** REVIEW-09 done.

- [ ] `507F` Sign out from the account menu.
  - **Expected:** The **Sign in** page shows.
  - **Notes:**

- [ ] `386D` Sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password beside it in the password list.
  - **Expected:** A page headed **Change password** shows, with no left-hand menu.
  - **Notes:**

- [ ] `AA16` Run Change a Generated Password, with the new password `fictional odile password`.
  - **Expected:**
    - Fathom opens on the **Overview**, which reads "Acting as Engineering Director".
    - The top bar's right end shows `Odile Brandt`.
  - **Notes:**

- [ ] `C821` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Two rows are shown, each with a tick box and **Made by** "Priya Lund as Product Manager":
      - "Fictional Spring in Fictional Mainline", with **Type** "Release"
      - `Fictional Harbour Bid`, with **Type** "Proposal"
  - **Notes:**

- [ ] `5F2E` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 2 drafts…**.
  - **Notes:**

- [ ] `EEC9` Select **Approve 2 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 2 drafts?" opens.
  - **Notes:**

- [ ] `C79B` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 2 drafts."
    - The table reads "No drafts".
  - **Notes:**

### REVIEW-11: The Engineering Director Reads the Plan and the Release's History

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as REVIEW-10.

**Preconditions:** REVIEW-10 done.

- [ ] `D093` Select the **Features** page in the left-hand menu.
  - **Expected:**
    - The table lists `Fictional Tide Tables`, `Fictional Lamp Schedule` and `Fictional Gauge Alerts`, with no group headings.
    - No row has a dot.
  - **Notes:**

- [ ] `FE07` Select **Release** in the Group by menu.
  - **Expected:**
    - One heading reads "Fictional Mainline: Fictional Spring, ships" and June 30 of next year.
    - The three features are under it.
  - **Notes:**

- [ ] `4A03` Select the **Change history** page in the left-hand menu.
  - **Expected:** The **Change history** page opens.
  - **Notes:**

- [ ] `D87A` Type `Fictional Spring` in the search box.
  - **Expected:** The entries read, newest first:
    - `Odile Brandt` "approved 2 drafts", with a line for the release `Fictional Spring`
    - `Priya Lund` "drafted changes to the release Fictional Spring in Fictional Mainline"
    - `Priya Lund` "drafted adding the release Fictional Spring in Fictional Mainline"
    - `Tomas Reed` "rejected the draft of" the release, with the reason "Fictional reason: ship it at the end of the second cycle."
    - `Priya Lund`'s entries from [Planning the Work](acceptance-planning-the-work-manual-test.md), among them "drafted adding the release Fictional Spring in Fictional Mainline"
  - **Notes:**

**Afterwards:** Run [Feature Teams](acceptance-feature-teams-manual-test.md) next, on this installation, signed in as the Engineering Director on the **Change history** page, with no draft waiting and no private change. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
