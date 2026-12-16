---
title: "Manual Test: Acceptance, Reviewing the Plan"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-planning-the-work-manual-test.md", "docs/help/working-as-a-project-manager.md", "docs/help/working-as-an-engineering-director.md", "docs/help/how-work-moves-between-roles.md", "docs/help/drafts-page.md", "docs/help/discussions.md", "docs/help/keys-and-links.md", "docs/help/mentions.md", "docs/product/roles.md"]
last_updated: "2026-12-16"
---

# Manual Test: Acceptance, Reviewing the Plan

## Scope

Verifies that the plan [Planning the Work](acceptance-planning-the-work-manual-test.md) submitted passes between roles until nothing waits, as [Working as an Engineering Director](../../help/working-as-an-engineering-director.md), [Working as a Project Manager](../../help/working-as-a-project-manager.md) and [How Work Moves Between Roles](../../help/how-work-moves-between-roles.md) describe:

- The Engineering Director signs in for the first time, rejects the release with a reason, approves the rest of the plan in one pass, hands a project over to another owner and goes from a project to its features.
- The Engineering Director mentions the Project Manager in a feature's discussion, naming another feature by its key.
- The Project Manager changes the rejected release, reads the mention at its message, adds a milestone, and takes a feature off the proposal with a reason.
- The Engineering Director approves the rest, their own draft included, and reads the plan and how the rejected release went.
- The Project Manager is asked which owner of a project to keep.

## Test Environment

What [Planning the Work](acceptance-planning-the-work-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide, signed in as the Project Manager on the **Projects** page, with 15 drafts waiting and the Private button reading **Private (1)**.
- The password list, open in a plain text editor.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made these accounts:

- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, whose first sign-in is in this test, with the new password `fictional odile password`
- **Project Manager:** `tomas.reed@fathom.test`, shown in Fathom as `Tomas Reed`, with the password `fictional tomas password`

## Common Procedures

This test uses [Change a Generated Password](../manual-test-basics.md#change-a-generated-password) and [Submit](../manual-test-basics.md#submit). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, a row's slot, the Private button, the tick box, the side panel, the details button, the change button, the ⋯ menu and the Group by menu. This test adds:

- **Typed dates:** unlike the Basics' dates, this test's steps type dates as digits with no separators, such as `20300901`.
- **Next year:** the year after the current one. Its first cycles are named by its last two digits and their number, such as "27.2" for the second in 2027; the examples after "such as" are for a run in 2026.

## Test Cases

Run the test cases in the order they are in below, in about 50 minutes, straight after [Planning the Work](acceptance-planning-the-work-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Feature Teams](acceptance-feature-teams-manual-test.md) follows on from the last test case.

### REVIEW-01: The Engineering Director Signs In and Rejects the Release With a Reason

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from PLAN-12 in [Planning the Work](acceptance-planning-the-work-manual-test.md); the first test case. The first step signs out the Project Manager.

**Preconditions:** [Planning the Work](acceptance-planning-the-work-manual-test.md) run just before.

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

- [ ] `13AA` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Fifteen rows are shown, each with a tick box and **Made by** "Tomas Reed as Project Manager":
      - "Fictional Spring in Fictional Mainline", with **Type** "Release"
      - "Region on Proposals", "Fictional support on Projects", "Fictional sign-off on Milestones" and "Fictional notice on Releases", each with **Type** "Column"
      - `Fictional keeper briefing`, with **Type** "Activity"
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

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as REVIEW-01.

**Preconditions:** REVIEW-01 done. **Drafts** page open.

- [ ] `F7A5` Clear the search box.
  - **Expected:**
    - Fourteen rows are shown.
    - No row reads "Fictional Spring in Fictional Mainline".
  - **Notes:**

- [ ] `D8A1` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 14 drafts…**.
  - **Notes:**

- [ ] `E7B9` Select **Approve 14 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 14 drafts?" opens.
  - **Notes:**

- [ ] `F3AE` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 14 drafts."
    - The table reads "No drafts".
  - **Notes:**

- [ ] `0B7F` Select **All drafts** beside the page's title.
  - **Expected:** The table reads "No drafts".
  - **Notes:**

### REVIEW-12: A Project Is Handed Over to Another Owner

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as REVIEW-02.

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

- [ ] `D24D` Run Submit.
  - **Expected:** The Private button, which read **Private (1)**, is gone.
  - **Notes:**

### REVIEW-04: The Project's Features Are Found From It

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as REVIEW-12.

**Preconditions:** REVIEW-12 done.

- [ ] `9DAC` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The table lists `Fictional Lamp Room`, `Fictional Tide Gauge` and `Fictional Pier Lights`.
  - **Notes:**

- [ ] `EBBA` Select **Show on Features** in the ⋯ menu of `Fictional Lamp Room`.
  - **Expected:**
    - The **Features** page opens showing only `Fictional Tide Tables` and `Fictional Lamp Schedule`.
    - A pill above the table reads "Projects: FLR-1 Fictional Lamp Room".
  - **Notes:**

- [ ] `EB97` Select the **×** on the pill.
  - **Expected:** The pill is gone, and the table lists the three features.
  - **Notes:**

### REVIEW-05: A Feature's Discussion Asks the Project Manager, Naming Another Feature

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as REVIEW-04.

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

- [ ] `1370` Type `@tom`.
  - **Expected:**
    - A list of accounts opens by the **@**.
    - **Tomas Reed** is highlighted, with **Project Manager** under it.
  - **Notes:**

- [ ] `0ED3` Press Enter.
  - **Expected:**
    - The list closes.
    - The editor shows **@Tomas Reed**.
  - **Notes:**

- [ ] `31F7` Type `can this ship before`, a space, the key written down in `B941`, a space, then `does?`.
  - **Expected:** The editor reads "@Tomas Reed can this ship before", the key, then "does?".
  - **Notes:**

- [ ] `16F5` Select **Post**.
  - **Expected:**
    - The message shows under `Odile Brandt`.
    - It reads "@Tomas Reed can this ship before", the key, `Fictional Lamp Schedule`, then "does?".
    - The key is dimmed, and `Fictional Lamp Schedule` after it is a link.
  - **Notes:**

### REVIEW-06: The Rejected Release Is Changed

**Account:** Project Manager, `tomas.reed@fathom.test`, changed from REVIEW-05. The first step signs in as this account.

**Preconditions:** REVIEW-05 done.

- [ ] `9BD2` Sign out from the account menu, and sign in as the Project Manager, `tomas.reed@fathom.test`, with the password `fictional tomas password`.
  - **Expected:** The top bar's right end shows `Tomas Reed`.
  - **Notes:**

- [ ] `933C` Select the **Releases** page in the left-hand menu, then the **Releases** tab.
  - **Expected:** The row of `Fictional Spring` has a red dot in a ring, then a hollow violet dot, in its slot, and is faintly red.
  - **Notes:**

- [ ] `F87A` Open the ⋯ menu of `Fictional Spring`.
  - **Expected:**
    - The menu shows a red dot in a ring, then a hollow violet dot, before "Rejected, added".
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
    - The panel's heading still has a red dot in a ring, then a hollow violet dot, before it.
    - **Cycles** lists next year's first two cycles.
    - **Ships on** reads June 30 of next year.
    - The Private button reads **Private (2)**.
  - **Notes:**

### REVIEW-07: The Project Manager Reads a Mention at Its Message

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as REVIEW-06.

**Preconditions:** REVIEW-06 done.

- [ ] `73B5` Select the **Overview** page in the left-hand menu.
  - **Expected:**
    - **Mentions** in the left-hand menu is in bold, with **1** after it.
    - A card headed "Mentions (1)" under the greeting reads `Odile Brandt` on `Fictional Tide Tables`, then, dimmed, a message starting "@Tomas Reed can this ship before".
  - **Notes:**

- [ ] `ECCE` Select **Show on Mentions** under the card.
  - **Expected:** The **Mentions** page opens, with one row reading, in order:
    - **Where:** `Fictional Tide Tables`.
    - **Who:** `Odile Brandt`.
    - **Message:** starting "@Tomas Reed can this ship before".
  - **Notes:**

- [ ] `6B65` Point at the row and select its **Show message** button.
  - **Expected:**
    - The **Features** page opens, with the side panel of `Fictional Tide Tables`.
    - The Discussion panel is open under it, with the message of `Odile Brandt` in view.
    - In the message, the key of `Fictional Lamp Schedule` is dimmed, with `Fictional Lamp Schedule` after it as a link.
    - **Mentions** in the left-hand menu is no longer bold, with no number after it.
  - **Notes:**

- [ ] `165D` Select `Fictional Lamp Schedule` in the message.
  - **Expected:** The side panel is headed `Fictional Lamp Schedule`.
  - **Notes:**

### REVIEW-03: A Project Is Kept on Track

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as REVIEW-07.

**Preconditions:** REVIEW-07 done.

- [ ] `0C07` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The three projects are listed.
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

### REVIEW-08: A Feature Is Taken Off the Proposal, and Submitting Leaves the Owner Waiting

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as REVIEW-03.

**Preconditions:** REVIEW-03 done. **Projects** page open.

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

- [ ] `F818` Select **Private (4)** in the top bar.
  - **Expected:** The **Drafts** page opens, with **Private** chosen beside its title.
  - **Notes:**

- [ ] `8A90` Tick the box in the heading of the table.
  - **Expected:**
    - At the right of the page's heading, **Submit 3 changes…** is not greyed out.
    - Above the table, in grey text: "1 waits for Odile Brandt's draft."
  - **Notes:**

- [ ] `377A` Select **Submit 3 changes…**.
  - **Expected:**
    - A notification reads "Submitted 3 changes. 1 waits for Odile Brandt's draft."
    - The top bar shows **Private (1)**.
  - **Notes:**

- [ ] `BDF8` Select **To decide** beside the page's title.
  - **Expected:**
    - Four rows are shown.
    - Each is followed by a grey **Needs another approver** box, apart from "FPL-1 Fictional Pier Lights".
  - **Notes:**

### REVIEW-10: The Engineering Director Approves the Rest

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from REVIEW-08. The first step signs in as this account.

**Preconditions:** REVIEW-08 done.

- [ ] `29D0` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:** The top bar's right end shows `Odile Brandt`.
  - **Notes:**

- [ ] `C821` Select the **Drafts** page in the left-hand menu, then **To decide**.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Four rows are shown, each with a tick box:
      - "FPL-1 Fictional Pier Lights", with **Type** "Project" and **Made by** "Odile Brandt as Engineering Director"
      - "Fictional Spring in Fictional Mainline", with **Type** "Release" and **Made by** "Tomas Reed as Project Manager"
      - "Keepers trained of FLR-1 Fictional Lamp Room", with **Type** "Milestone" and **Made by** "Tomas Reed as Project Manager"
      - `Fictional Harbour Bid`, with **Type** "Proposal" and **Made by** "Tomas Reed as Project Manager"
  - **Notes:**

- [ ] `5F2E` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 4 drafts…**.
  - **Notes:**

- [ ] `EEC9` Select **Approve 4 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 4 drafts?" opens.
  - **Notes:**

- [ ] `C79B` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 4 drafts."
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
    - `Odile Brandt` "approved 4 drafts", with a line for the release `Fictional Spring`
    - `Tomas Reed` "drafted changes to the release Fictional Spring in Fictional Mainline"
    - `Tomas Reed` "drafted adding the release Fictional Spring in Fictional Mainline"
    - `Odile Brandt` "rejected the draft of" the release, with the reason "Fictional reason: ship it at the end of the second cycle."
    - `Tomas Reed`'s entries from [Planning the Work](acceptance-planning-the-work-manual-test.md), among them "drafted adding the release Fictional Spring in Fictional Mainline"
  - **Notes:**

### REVIEW-09: The Project Manager Is Asked Which Owner to Keep

**Account:** Project Manager, `tomas.reed@fathom.test`, changed from REVIEW-11. The first step signs in as this account.

**Preconditions:** REVIEW-11 done.

- [ ] `CAF6` Sign out from the account menu, and sign in as the Project Manager, `tomas.reed@fathom.test`, with the password `fictional tomas password`.
  - **Expected:** The top bar's right end shows `Tomas Reed`.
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

**Afterwards:** Run [Feature Teams](acceptance-feature-teams-manual-test.md) next, on this installation, signed in as the Project Manager on the **Drafts** page, with no draft waiting and no private change. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
