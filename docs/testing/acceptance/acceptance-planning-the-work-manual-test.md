---
title: "Manual Test: Acceptance, Planning the Work"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-setting-up-fathom-manual-test.md", "docs/help/working-as-a-product-manager.md", "docs/help/working-as-a-project-manager.md", "docs/help/projects.md", "docs/help/features.md", "docs/help/activities.md", "docs/help/releases.md", "docs/product/roles.md"]
last_updated: "2026-12-15"
---

# Manual Test: Acceptance, Planning the Work

## Scope

Verifies that a first plan is drafted, each part by the role whose job it is, on the installation [Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md) set up.

The Product Manager signs in for the first time and says what is wanted, as [Working as a Product Manager](../../help/working-as-a-product-manager.md) describes:

- The customers and features pasted in from files, with who one feature is for and when it's needed.
- A column added to each of Customers and Features.

The Project Manager approves those, then plans the work, as [Working as a Project Manager](../../help/working-as-a-project-manager.md) describes:

- The projects pasted in from a file, fixing the one row Fathom refuses.
- A proposal, a project's customer and its milestones added by hand.
- A column added to each of Proposals, Projects, Milestones, Releases and Schedules, and values typed in most of them.
- Each feature planned for a cycle, and the features tied to a project and the proposal.
- An activity on a project, and a release with a note.

The Project Manager's plan is then submitted in one go, for the Engineering Director to decide in [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md). One change made after that stays private.

## Test Environment

What [Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide, signed in as the Project Manager on the **Org chart** page, with no draft waiting.
- The password list, open in a plain text editor.
- This test's files, in `docs/testing/acceptance/data/` in the clone: `customers.tsv`, `projects.tsv` and `features.tsv`. Each starts with a line naming its columns, which is never copied, and separates its columns with tabs.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made these accounts:

- **Product Manager:** `priya.lund@fathom.test`, shown in Fathom as `Priya Lund`, whose first sign-in is in this test, with the new password `fictional priya password`
- **Project Manager:** `tomas.reed@fathom.test`, shown in Fathom as `Tomas Reed`, with the password `fictional tomas password`

## Common Procedures

This test uses [Change a Generated Password](../manual-test-basics.md#change-a-generated-password) and [Submit](../manual-test-basics.md#submit). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md). This test adds:

### Add a Column

For the name and type a step gives, on the page or tab it names:

1. Select **New column**, at the right of the page's heading.
2. Type the name in **Name**, and choose the type in **Type**.
3. Select **Add column**.
4. Confirm that the table's last column is headed with the name, after a hollow violet dot.

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, a row's slot, the Private button, the tick box, the side panel, the details button, the change button, the ⋯ menu and the Group by menu. This test adds:

- **Copy the rows of a file:** open the file named in the text editor, select every line but the first, and copy them.
- **Typed dates:** in a dialog's **Due**, steps type a date as digits with no separators, such as `20300315`.
- **Typed months:** steps type a month as digits with no separators, such as `202703`.
- **Next year:** the year after the current one. Its first cycles are named by its last two digits and their number, such as "27.1" and "27.2" for the first two in 2027; the examples after "such as" are for a run in 2026.
- **Empty row:** the row at the end of a table, with blank cells, where a new record is typed or pasted.

## Test Cases

Run the test cases in the order they are in below, in about 60 minutes, straight after [Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md) follows on from the last test case.

### PLAN-01: The Product Manager Signs In and Pastes the Customers

**Account:** Product Manager, `priya.lund@fathom.test`, changed from SETUP-19 in [Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md); the first test case. The first step signs out the Project Manager.

**Preconditions:** [Setting Up Fathom](acceptance-setting-up-fathom-manual-test.md) run just before.

- [ ] `E04B` Sign out from the account menu.
  - **Expected:** The **Sign in** page shows.
  - **Notes:**

- [ ] `D9FD` Sign in as the Product Manager, `priya.lund@fathom.test`, with the password beside it in the password list.
  - **Expected:** A page headed **Change password** shows, with no left-hand menu.
  - **Notes:**

- [ ] `1E96` Run Change a Generated Password, with the new password `fictional priya password`.
  - **Expected:**
    - Fathom opens on the **Overview**, which reads "Acting as Product Manager".
    - The top bar's right end shows `Priya Lund`.
  - **Notes:**

- [ ] `36C7` Select the **Projects** page in the left-hand menu.
  - **Expected:**
    - The **Projects** tab is chosen.
    - In the table, dimmed, it reads "No projects yet", above the empty row.
    - The count above the table reads "0 projects".
  - **Notes:**

- [ ] `CAF4` Select the **Customers** tab.
  - **Expected:** In the table, dimmed, it reads "No customers yet", above the empty row.
  - **Notes:**

- [ ] `514D` Copy the rows of `customers.tsv`.
  - **Expected:** Three lines are selected in the text editor, from `Fictional Ferry Co-op` to `Fictional Pier Market`.
  - **Notes:**

- [ ] `BA79` In Fathom, select the **Name** cell of the empty row.
  - **Expected:** The cell has a blue outline.
  - **Notes:**

- [ ] `CA7C` Paste.
  - **Expected:**
    - `Fictional Ferry Co-op`, `Fictional Lighthouse Trust` and `Fictional Pier Market` are listed, each with a hollow violet dot in its slot.
    - The Private button reads **Private (3)**.
  - **Notes:**

### PLAN-13: The Customers and the Features Each Get a Column

**Account:** Product Manager, `priya.lund@fathom.test`, the same as PLAN-01.

**Preconditions:** PLAN-01 done. **Projects** page open on the **Customers** tab.

- [ ] `2FB7` Run Add a Column, with the name `Fictional berths` and the type **Number**.
  - **Expected:** The dialog closes, and the column's cells are empty.
  - **Notes:**

- [ ] `73A3` Select the `Fictional berths` cell of `Fictional Ferry Co-op`, type `12`, and press Enter.
  - **Expected:** The cell reads "12", with no dot before it.
  - **Notes:**

- [ ] `A318` Select the **Features** page in the left-hand menu.
  - **Expected:**
    - In the table, dimmed, it reads "No features yet", above the empty row.
    - The count above it reads "0 features".
  - **Notes:**

- [ ] `BA95` Select **New column**.
  - **Expected:**
    - A dialog titled "New column" opens.
    - **Type** reads "Text".
  - **Notes:**

- [ ] `AB4F` Type `Depends on` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `2B2B` Choose **Record** in **Type**.
  - **Expected:**
    - **Table** follows **Type**, reading **Features**.
    - **Several records** follows it, unticked.
  - **Notes:**

- [ ] `404F` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Depends on** column is at the right end of the table, with a hollow violet dot before its name.
  - **Notes:**

### PLAN-06: The Features Are Pasted In, and One Says Who It's For and When

**Account:** Product Manager, `priya.lund@fathom.test`, the same as PLAN-13.

**Preconditions:** PLAN-13 done. **Features** page open.

- [ ] `315E` Copy the rows of `features.tsv`.
  - **Expected:** Three lines are selected in the text editor, from `Fictional Tide Tables` to `Fictional Gauge Alerts`.
  - **Notes:**

- [ ] `F01F` In Fathom, select the **Name** cell of the empty row.
  - **Expected:** The cell has a blue outline.
  - **Notes:**

- [ ] `C373` Paste.
  - **Expected:**
    - Three rows are added, each with its description and a hollow violet dot in its slot.
    - **Status** reads "Planned" for `Fictional Tide Tables` and `Fictional Gauge Alerts`, and "Possible" for `Fictional Lamp Schedule`.
    - The **Feature team** cell of each "Planned" feature shows **No feature team** in red.
    - The count reads "3 features".
  - **Notes:**

- [ ] `3125` Select the **Customers** cell of `Fictional Tide Tables`, press Enter, type `Ferry`, press Enter, and press Enter again.
  - **Expected:** The cell reads `Fictional Ferry Co-op`, with no dot before it.
  - **Notes:**

- [ ] `B7D5` Select the **Needed by** cell of `Fictional Tide Tables`, type March of next year, such as `202703`, and press Enter.
  - **Expected:** The cell reads that month, such as "Mar 2027".
  - **Notes:**

### PLAN-14: The Product Manager's Drafts Are Submitted, and the Project Manager Approves Them

**Account:** Product Manager, `priya.lund@fathom.test`, the same as PLAN-06. The second step signs in as the Project Manager, `tomas.reed@fathom.test`.

**Preconditions:** PLAN-06 done.

- [ ] `5283` Run Submit.
  - **Expected:** The Private button, which read **Private (8)**, is gone.
  - **Notes:**

- [ ] `606B` Sign out from the account menu, and sign in as the Project Manager, `tomas.reed@fathom.test`, with the password `fictional tomas password`.
  - **Expected:** The top bar's right end shows `Tomas Reed`.
  - **Notes:**

- [ ] `02E7` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Eight rows are shown, each with a tick box and **Made by** "Priya Lund as Product Manager":
      - `Fictional Ferry Co-op`, `Fictional Lighthouse Trust` and `Fictional Pier Market`, each with **Type** "Customer"
      - `Fictional Tide Tables`, `Fictional Lamp Schedule` and `Fictional Gauge Alerts`, each with **Type** "Feature"
      - "Fictional berths on Customers" and "Depends on on Features", each with **Type** "Column"
  - **Notes:**

- [ ] `197B` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 8 drafts…**.
  - **Notes:**

- [ ] `E4CC` Select **Approve 8 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 8 drafts?" opens.
  - **Notes:**

- [ ] `17FF` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 8 drafts."
    - The table reads "No drafts".
  - **Notes:**

### PLAN-02: The Projects Are Pasted In, and a Refused Row Is Fixed

**Account:** Project Manager, `tomas.reed@fathom.test`, the account PLAN-14 ended with.

**Preconditions:** PLAN-14 done.

- [ ] `BF5C` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** In the table, dimmed, it reads "No projects yet", above the empty row.
  - **Notes:**

- [ ] `F511` Copy the rows of `projects.tsv`.
  - **Expected:** Three lines are selected in the text editor, from `Fictional Lamp Room` to `Fictional Pier Lights`.
  - **Notes:**

- [ ] `F024` In Fathom, select the **Name** cell of the empty row.
  - **Expected:** The cell has a blue outline.
  - **Notes:**

- [ ] `11BF` Paste.
  - **Expected:**
    - Three rows are shown, one for each line. All but `Fictional Pier Lights` have a hollow violet dot in their slot.
    - `Fictional Lamp Room` reads `FLR-1` in **Project ID** and `Ada Quill` in **Owner**.
    - `Fictional Tide Gauge` reads `FTG-1` in **Project ID** and `Dara Finch` in **Owner**.
    - Under the row of `Fictional Pier Lights`, red text reads "No Owner called Odile Brant", and its **Owner** cell is empty.
  - **Notes:**

- [ ] `0A67` Select the **Owner** cell of `Fictional Pier Lights`, type `Odile`, and choose `Odile Brandt`.
  - **Expected:**
    - No red text shows.
    - The **Owner** cell of `Fictional Pier Lights` reads `Odile Brandt`.
    - Each of the three rows has a hollow violet dot in its slot.
    - The count reads "3 projects".
    - The Private button reads **Private (3)**.
  - **Notes:**

### PLAN-03: A Column and a Proposal Are Added by Hand

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-02.

**Preconditions:** PLAN-02 done.

- [ ] `70EA` Select the **Proposals** tab.
  - **Expected:** In the table, dimmed, it reads "No proposals yet", above the empty row.
  - **Notes:**

- [ ] `56E2` Run Add a Column, with the name `Region` and the type **Text**.
  - **Expected:** The dialog closes, and the column is empty.
  - **Notes:**

- [ ] `8EC4` Select **New proposal**.
  - **Expected:** The side panel opens, headed **New proposal**.
  - **Notes:**

- [ ] `95D8` Type `Fictional Harbour Bid` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `C86D` Select the change button in the **Customers** row, and pick `Fictional Lighthouse Trust`, and press Enter.
  - **Expected:** **Customers** shows `Fictional Lighthouse Trust`.
  - **Notes:**

- [ ] `5ED6` Type `North shore` in **Region**.
  - **Expected:** **Region** shows what was typed.
  - **Notes:**

- [ ] `487F` Select **Add**.
  - **Expected:**
    - The side panel is headed with a hollow violet dot before `Fictional Harbour Bid`.
    - **Status** reads "Open".
    - Under **Columns**, **Region** reads `North shore`.
  - **Notes:**

### PLAN-04: A Project Is Given Its Customer and Milestones

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-03.

**Preconditions:** PLAN-03 done.

- [ ] `5B14` Select the **Projects** tab.
  - **Expected:** The three projects are listed.
  - **Notes:**

- [ ] `399B` Select the details button at the right of the **Name** cell of `Fictional Lamp Room`.
  - **Expected:**
    - The side panel is headed with a hollow violet dot before `Fictional Lamp Room`.
    - Under **Milestones**, "None", then the **Add milestone** and **Show milestones** buttons.
  - **Notes:**

- [ ] `53B8` Select the change button in the **Customers** row, and pick `Fictional Ferry Co-op`, and press Enter.
  - **Expected:** **Customers** shows `Fictional Ferry Co-op`.
  - **Notes:**

- [ ] `94A7` Select **Add milestone**.
  - **Expected:** A dialog titled "New milestone" opens.
  - **Notes:**

- [ ] `F938` Type `Lamp trial` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `011F` Type `20300315` in **Due**.
  - **Expected:** **Due** shows the date typed.
  - **Notes:**

- [ ] `6DCE` Tick **Customer delivery**.
  - **Expected:** **Customer delivery** is ticked.
  - **Notes:**

- [ ] `C814` Select **Add milestone** in the dialog.
  - **Expected:**
    - Under **Milestones**, a hollow violet dot before `Lamp trial`.
    - Under `Lamp trial`, the date for `2030-03-15` and ", customer delivery".
  - **Notes:**

- [ ] `45E2` Select **Add milestone**.
  - **Expected:** A dialog titled "New milestone" opens.
  - **Notes:**

- [ ] `6D01` Type `Lamps lit` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `25FE` Type `20300630` in **Due**.
  - **Expected:** **Due** shows the date typed.
  - **Notes:**

- [ ] `D763` Leave **Customer delivery** unticked, and select **Add milestone** in the dialog.
  - **Expected:**
    - `Lamps lit` is listed after `Lamp trial`.
    - **First milestone** shows March 15, 2030.
    - **Last milestone** shows June 30, 2030.
    - **Next delivery** shows March 15, 2030.
  - **Notes:**

**Afterwards:** Select the **×** at the top right of the side panel.

### PLAN-05: Columns Are Added to Projects and Milestones

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-04.

**Preconditions:** PLAN-04 done. **Projects** page open on the **Projects** tab.

- [ ] `8BF3` Run Add a Column, with the name `Fictional support` and the type **Effort**.
  - **Expected:** The dialog closes, and the column's cells are empty.
  - **Notes:**

- [ ] `18B3` Select the `Fictional support` cell of `Fictional Lamp Room`, type `40`, and press Enter.
  - **Expected:**
    - The cell reads "40 h", with no dot before it.
    - The row keeps its hollow violet dot in its slot.
  - **Notes:**

- [ ] `0F90` Select the **Milestones** tab.
  - **Expected:** `Lamp trial` and `Lamps lit` are listed, each with a hollow violet dot in its slot.
  - **Notes:**

- [ ] `8F24` Run Add a Column, with the name `Fictional sign-off` and the type **Checkbox**.
  - **Expected:** The dialog closes, and the column's boxes are unticked.
  - **Notes:**

- [ ] `5C85` Select the `Fictional sign-off` cell of `Lamp trial`.
  - **Expected:** Its box is ticked, with no dot before it.
  - **Notes:**

### PLAN-07: Each Feature Is Planned for a Cycle

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-05.

**Preconditions:** PLAN-05 done.

- [ ] `7734` Select the **Features** page in the left-hand menu.
  - **Expected:** The three features are listed, with no dots.
  - **Notes:**

- [ ] `A748` Select the **Target cycle** cell of `Fictional Tide Tables`, press Enter, and choose next year's first cycle, such as **Fictional Mainline: 27.1**.
  - **Expected:**
    - The cell reads the cycle chosen, with a hollow violet dot before it.
    - **Release** reads "Fictional Mainline: Not released yet".
  - **Notes:**

- [ ] `74BE` Select the **Target cycle** cell of `Fictional Lamp Schedule`, press Enter, and choose next year's second cycle, such as **Fictional Mainline: 27.2**.
  - **Expected:** The cell reads the cycle chosen, with a hollow violet dot before it.
  - **Notes:**

- [ ] `73F0` Select the **Target cycle** cell of `Fictional Gauge Alerts`, press Enter, and choose next year's first cycle, such as **Fictional Mainline: 27.1**.
  - **Expected:** The cell reads the cycle chosen, with a hollow violet dot before it.
  - **Notes:**

### PLAN-08: The Features Are Tied to a Project and the Proposal

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-07.

**Preconditions:** PLAN-07 done.

- [ ] `3C39` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The **Projects** tab lists `Fictional Lamp Room`, `Fictional Tide Gauge` and `Fictional Pier Lights`.
  - **Notes:**

- [ ] `6D9D` Select the **Features** cell of `Fictional Lamp Room`, and press Enter.
  - **Expected:** A list of features opens, with a search box.
  - **Notes:**

- [ ] `83AD` Type `Tide`, and press Enter.
  - **Expected:** `Fictional Tide Tables` has a tick.
  - **Notes:**

- [ ] `66E7` Type `Lamp`, and press Enter.
  - **Expected:** `Fictional Lamp Schedule` has a tick.
  - **Notes:**

- [ ] `959D` Press Enter again.
  - **Expected:** The **Features** cell names `Fictional Tide Tables` and `Fictional Lamp Schedule`.
  - **Notes:**

- [ ] `D383` Select the details button at the right of the **Name** cell of `Fictional Lamp Room`.
  - **Expected:** Under **Scope history**, `Fictional Tide Tables` and `Fictional Lamp Schedule` are listed, each with a hollow violet dot before it, and "Added" and today's date in grey.
  - **Notes:**

- [ ] `CECB` Select the **Proposals** tab.
  - **Expected:** `Fictional Harbour Bid` is listed.
  - **Notes:**

- [ ] `CA12` Select the **Features** cell of `Fictional Harbour Bid`, and press Enter.
  - **Expected:** A list of features opens, with a search box.
  - **Notes:**

- [ ] `5C03` Type `Tide`, and press Enter.
  - **Expected:** `Fictional Tide Tables` has a tick.
  - **Notes:**

- [ ] `ADA9` Type `Gauge`, and press Enter.
  - **Expected:** `Fictional Gauge Alerts` has a tick.
  - **Notes:**

- [ ] `86BC` Press Enter again.
  - **Expected:** The **Features** cell names `Fictional Tide Tables` and `Fictional Gauge Alerts`.
  - **Notes:**

### PLAN-09: An Activity Is Added to a Project

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-08.

**Preconditions:** PLAN-08 done.

- [ ] `C4E4` Select the **Activities** page in the left-hand menu.
  - **Expected:** The **Activities** page opens, with no activities.
  - **Notes:**

- [ ] `E102` Select **New activity**.
  - **Expected:** The **New activity** form opens beside the table, with the cursor in **Name**.
  - **Notes:**

- [ ] `A2B5` Type `Fictional keeper briefing` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `0A7A` Select the change button in the **Project** row, and pick "FLR-1 Fictional Lamp Room".
  - **Expected:** **Project** reads "FLR-1 Fictional Lamp Room".
  - **Notes:**

- [ ] `E7D0` Select **Add**.
  - **Expected:**
    - The side panel is headed with a hollow violet dot before `Fictional keeper briefing`.
    - The table lists `Fictional keeper briefing`, with a hollow violet dot in its slot.
  - **Notes:**

### PLAN-10: A Release Is Made, With a Note

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-09.

**Preconditions:** PLAN-09 done.

- [ ] `AC26` Select the **Releases** page in the left-hand menu, then the **Releases** tab.
  - **Expected:**
    - In the table, dimmed, it reads "No releases yet".
    - A **New release** button is at the top right.
  - **Notes:**

- [ ] `DD51` Select **New release**.
  - **Expected:** A dialog titled "New release" opens, whose first field is **Schedule**.
  - **Notes:**

- [ ] `EF8F` Choose `Fictional Mainline` in **Schedule**.
  - **Expected:** **Name**, **First cycle**, **Last cycle**, an empty **Ships on** and **Colour** follow it.
  - **Notes:**

- [ ] `75DD` Type `Fictional Spring` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `AF81` Choose next year's first cycle in **First cycle**, such as "27.1 (Jan 1 to Mar 31, 2027)".
  - **Expected:**
    - **First cycle** and **Last cycle** both show the cycle chosen.
    - The empty **Ships on** field shows, in grey, the cycle's last day and its name, such as "Mar 31, 2027 (end of 27.1)".
  - **Notes:**

- [ ] `E09E` Select **Make release**.
  - **Expected:**
    - A notification says "Drafted the new release."
    - The side panel is headed with a hollow violet dot before `Fictional Spring`.
  - **Notes:**

- [ ] `F21E` Select the **⋯** button at the right of the first cell of the row for `Fictional Spring`, then **Add note…**.
  - **Expected:** A panel titled "Note for Fictional Spring" opens under the release's details.
  - **Notes:**

- [ ] `42C3` Type `Fictional tide tables for every harbour`.
  - **Expected:** The note shows what was typed.
  - **Notes:**

- [ ] `0AC0` Select **Save**.
  - **Expected:**
    - A notification says "Drafted the note on Fictional Spring."
    - The **Note** row in the release's details reads `Fictional tide tables for every harbour`.
  - **Notes:**

**Afterwards:** Select the **×** at the top right of the side panel.

### PLAN-11: Columns Are Added to Releases and Schedules

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-10.

**Preconditions:** PLAN-10 done. **Releases** page open on the **Releases** tab.

- [ ] `DC40` Run Add a Column, with the name `Fictional notice` and the type **Web link**.
  - **Expected:** The dialog closes, and the column's cells are empty.
  - **Notes:**

- [ ] `E975` Select the details button at the right of the first cell of the row for `Fictional Spring`.
  - **Expected:**
    - The side panel ends in a section headed **Columns**.
    - **Fictional notice** reads "None".
  - **Notes:**

- [ ] `C895` Select the change button in the **Fictional notice** row, type `https://example.com/notice`, and press Enter.
  - **Expected:** The row reads `example.com`, as a link, with no dot before it.
  - **Notes:**

- [ ] `58A6` Select the **Schedules** tab.
  - **Expected:**
    - The table lists `Fictional Mainline`, with no dot in its slot.
    - Its **Next release** reads `Fictional Spring`, and its **Ships on** the release's ship day, such as "Mar 31, 2027", each after a hollow violet dot.
    - Under it is a green **Live** row for `Fictional Mainline`.
  - **Notes:**

- [ ] `F4EC` Run Add a Column, with the name `Fictional review` and the type **Date**.
  - **Expected:** The dialog closes, and the column's cells are empty.
  - **Notes:**

- [ ] `23FB` Select the details button at the right of the first cell of the row for `Fictional Mainline`.
  - **Expected:**
    - The side panel has a section headed **Columns**.
    - **Fictional review** reads "None".
  - **Notes:**

- [ ] `D24C` Select the change button in the **Fictional review** row, type `2030-03-01`, and press Enter.
  - **Expected:** The row reads the date for `2030-03-01`, after a hollow violet dot.
  - **Notes:**

### PLAN-12: The Plan Is Submitted, and a Later Change Isn't

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as PLAN-11.

**Preconditions:** PLAN-11 done.

- [ ] `A3CC` Select the **Features** page in the left-hand menu.
  - **Expected:** The three features are listed, with no group headings.
  - **Notes:**

- [ ] `FC33` Select **Release** in the Group by menu.
  - **Expected:**
    - `Fictional Tide Tables` and `Fictional Gauge Alerts` are under the heading "Fictional Mainline: Fictional Spring, ships" and March 31 of next year.
    - `Fictional Lamp Schedule` is under the heading "Fictional Mainline: Not released yet".
  - **Notes:**

- [ ] `CBCB` Run Submit.
  - **Expected:** The Private button, which read **Private (17)**, is gone.
  - **Notes:**

- [ ] `E108` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The three projects are listed.
  - **Notes:**

- [ ] `FC12` Select the **Owner** cell of `Fictional Pier Lights`, press Enter, type `Ada`, and choose `Ada Quill`.
  - **Expected:**
    - The cell reads `Ada Quill`.
    - The Private button reads **Private (1)**.
  - **Notes:**

**Afterwards:** Run [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md) next, on this installation, without submitting. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
