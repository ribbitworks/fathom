---
title: "Manual Test: Acceptance, Columns and Private Pages"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-deciding-the-changes-manual-test.md", "docs/help/projects.md", "docs/help/releases.md", "docs/help/activities.md", "docs/help/private-pages.md", "docs/help/keys-and-links.md"]
last_updated: "2026-12-04"
---

# Manual Test: Acceptance, Columns and Private Pages

## Scope

Verifies what a team adds to the plan once it is built:

- The Product Manager adds a column to Projects, Customers, Milestones, Releases and Schedules, each of a different type, and an activity to a project.
- The Product Manager keeps a private page whose rows name people, and brings back a row removed from it.
- The Product Manager reads the features on the Board, copies a feature's link and exports the features.
- The Engineering Director approves the additions, without seeing the private page, and compares the work's effort with what is allocated to it, then reads a person's timeline and goes to a job from the Overview.

## Test Environment

What [Deciding the Changes](acceptance-deciding-the-changes-manual-test.md) left, run straight after it: Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide.

## Test Accounts

[The Team's Accounts](acceptance-team-accounts-manual-test.md) made these:

- **Product Manager:** `priya.lund@fathom.test`, shown in Fathom as `Priya Lund`, with the password `fictional priya password`
- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`

## Common Procedures

This test uses [Publish](../manual-test-basics.md#publish). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md). This test adds:

### Add a Column

For the name and type a step gives, on the tab it names:

1. Select **New column**, at the right of the page's heading.
2. Type the name in **Name**, and choose the type in **Type**.
3. Select **Add column**.
4. Confirm that the table's last column is headed with the name, after a hollow yellow dot.

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, the tick box, the side panel, the details button, the ⋯ menu and the Group by menu.

## Test Cases

Run the test cases in order, in about 35 minutes, straight after [Deciding the Changes](acceptance-deciding-the-changes-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Reading the Plan](acceptance-reading-the-plan-manual-test.md) follows on from the last test case.

### ADDED-01: Columns Are Added to Projects, Customers and Milestones

**Account:** Product Manager, `priya.lund@fathom.test`, changed from DECIDE-05 in [Deciding the Changes](acceptance-deciding-the-changes-manual-test.md); the first test case. The first step signs in as this account.

**Preconditions:** [Deciding the Changes](acceptance-deciding-the-changes-manual-test.md) run just before.

- [ ] `545B` Sign out from the account menu, and sign in as the Product Manager, `priya.lund@fathom.test`, with the password `fictional priya password`.
  - **Expected:** The top bar's right end shows `Priya Lund`.
  - **Notes:**

- [ ] `6BE7` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The table lists the three projects.
  - **Notes:**

- [ ] `8BF3` Run Add a Column, with the name `Fictional support` and the type **Effort**.
  - **Expected:** The dialog closes, and the column's cells are empty.
  - **Notes:**

- [ ] `18B3` Select the `Fictional support` cell of `Fictional Lamp Room`, type `40`, and press Enter.
  - **Expected:** The cell reads "40 h", after a hollow yellow dot.
  - **Notes:**

- [ ] `3EC4` Select the **Customers** tab.
  - **Expected:** The table lists the three customers.
  - **Notes:**

- [ ] `2FB7` Run Add a Column, with the name `Fictional berths` and the type **Number**.
  - **Expected:** The dialog closes, and the column's cells are empty.
  - **Notes:**

- [ ] `73A3` Select the `Fictional berths` cell of `Fictional Ferry Co-op`, type `12`, and press Enter.
  - **Expected:** The cell reads "12", after a hollow yellow dot.
  - **Notes:**

- [ ] `0F90` Select the **Milestones** tab.
  - **Expected:** `Lamp trial` is listed.
  - **Notes:**

- [ ] `8F24` Run Add a Column, with the name `Fictional sign-off` and the type **Checkbox**.
  - **Expected:** The dialog closes, and the column's boxes are unticked.
  - **Notes:**

- [ ] `5C85` Select the `Fictional sign-off` cell of `Lamp trial`.
  - **Expected:** Its box is ticked, after a hollow yellow dot.
  - **Notes:**

### ADDED-02: Columns Are Added to Releases and Schedules

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-01.

**Preconditions:** ADDED-01 done.

- [ ] `A2C0` Select the **Releases** page in the left-hand menu, then the **Releases** tab.
  - **Expected:** The table lists `Fictional Spring`.
  - **Notes:**

- [ ] `DC40` Run Add a Column, with the name `Fictional notice` and the type **Web link**.
  - **Expected:** The dialog closes, and the column's cells are empty.
  - **Notes:**

- [ ] `E975` Select the details button at the right of the first cell of the row for `Fictional Spring`.
  - **Expected:**
    - The side panel ends in a section headed **Columns**.
    - **Fictional notice** reads "None".
  - **Notes:**

- [ ] `C895` Select the pencil at the right of the **Fictional notice** row, type `https://example.com/notice`, and press Enter.
  - **Expected:** The row reads `example.com`, as a link, after a hollow yellow dot.
  - **Notes:**

- [ ] `58A6` Select the **Schedules** tab.
  - **Expected:** The table lists `Fictional Mainline`.
  - **Notes:**

- [ ] `F4EC` Run Add a Column, with the name `Fictional review` and the type **Date**.
  - **Expected:** The dialog closes, and the column's cells are empty.
  - **Notes:**

- [ ] `23FB` Select the details button at the right of the first cell of the row for `Fictional Mainline`.
  - **Expected:**
    - The side panel has a section headed **Columns**.
    - **Fictional review** reads "None".
  - **Notes:**

- [ ] `D24C` Select the pencil at the right of the **Fictional review** row, type `2030-03-01`, and press Enter.
  - **Expected:** The row reads the date for `2030-03-01`, after a hollow yellow dot.
  - **Notes:**

### ADDED-03: A Feature Is Estimated

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-02.

**Preconditions:** ADDED-02 done.

- [ ] `7C4C` Select the **Features** page in the left-hand menu.
  - **Expected:** The table lists the three features.
  - **Notes:**

- [ ] `D2FA` Select the **Effort** cell of `Fictional Tide Tables`, type `400`, and press Enter.
  - **Expected:** The cell reads "400 h", after a hollow yellow dot.
  - **Notes:**

### ADDED-04: An Activity Is Added to a Project

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-03.

**Preconditions:** ADDED-03 done.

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
    - The side panel is headed with a hollow yellow dot before `Fictional keeper briefing`.
    - The table lists `Fictional keeper briefing`, with a hollow yellow dot in its slot.
  - **Notes:**

### ADDED-05: The Additions Are Published

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-04.

**Preconditions:** ADDED-04 done.

- [ ] `0EE9` Run Publish.
  - **Expected:** The Publish button, which read **Publish 12 changes**, is gone.
  - **Notes:**

### ADDED-06: A Private Page Names People

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-05.

**Preconditions:** ADDED-05 done.

- [ ] `A5E7` Under **Mine** in the left-hand menu, select **New page**.
  - **Expected:** A dialog titled "New page" opens, with the cursor in **Name**.
  - **Notes:**

- [ ] `EE84` Type `Fictional follow-ups`, and press Enter.
  - **Expected:** A table headed **Name** and **Type** shows, with an empty row at its end.
  - **Notes:**

- [ ] `7A31` Type `Who` in the empty row.
  - **Expected:** The row reads `Who` and **Text**, with a new empty row under it.
  - **Notes:**

- [ ] `C5E8` Choose **Record** in its **Type**.
  - **Expected:** **Table** shows beside it, reading **People**.
  - **Notes:**

- [ ] `B982` Select **Add page**.
  - **Expected:**
    - The page opens, headed `Fictional follow-ups` after a violet ring.
    - Its table has the columns **Name** and **Who**.
  - **Notes:**

- [ ] `DFA8` Select the empty row's **Name** cell, type `Ask about the lamps`, and press Enter.
  - **Expected:** The table lists `Ask about the lamps`, with no dot.
  - **Notes:**

- [ ] `5C8A` Select the **Who** cell of `Ask about the lamps`, and press Enter.
  - **Expected:** A list of people opens.
  - **Notes:**

- [ ] `BD90` Type `Cleo`, and press Enter.
  - **Expected:** The **Who** cell reads `Cleo Marsh`.
  - **Notes:**

### ADDED-07: A Removed Row Is Brought Back

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-06.

**Preconditions:** ADDED-06 done.

- [ ] `0C48` Select **Remove row** in the ⋯ menu of `Ask about the lamps`.
  - **Expected:**
    - The row is gone.
    - A notification says "Removed Ask about the lamps.", with **Undo**.
  - **Notes:**

- [ ] `0BAA` Select **Undo** in the notification.
  - **Expected:** The row is back, with `Cleo Marsh` in its **Who** cell.
  - **Notes:**

### ADDED-08: The Features Are Read on the Board

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-07.

**Preconditions:** ADDED-07 done.

- [ ] `DCC5` Select the **Features** page in the left-hand menu, then **Board**, just after the page's heading.
  - **Expected:** The board shows, with a button reading **Columns: Months** above it.
  - **Notes:**

- [ ] `A4F1` Select **Columns: Months**, then **Fictional Mainline** under **A schedule's cycles**.
  - **Expected:**
    - Under next year's first cycle, such as "Cycle 27.1": the cards `Fictional Tide Tables` and `Fictional Gauge Alerts`.
    - Under its second cycle, such as "Cycle 27.2": the card `Fictional Lamp Schedule`.
  - **Notes:**

- [ ] `3E0A` Select **Table**, just after the page's heading.
  - **Expected:** The table lists the three features.
  - **Notes:**

### ADDED-09: A Feature's Link Opens It

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-08.

**Preconditions:** ADDED-08 done.

- [ ] `C96B` Select the details button at the right of the **Name** cell of `Fictional Tide Tables`.
  - **Expected:** The side panel is headed `Fictional Tide Tables`, with a key starting "#FEATURE-" under it.
  - **Notes:**

- [ ] `D908` Select the key, then **Copy link**.
  - **Expected:** A notification says "Link copied."
  - **Notes:**

- [ ] `D365` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `EF33` Paste the link into the browser's address bar, and press Enter.
  - **Expected:** The **Features** page opens, with the details of `Fictional Tide Tables` beside the table.
  - **Notes:**

### ADDED-10: The Features Are Exported

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-09.

**Preconditions:** ADDED-09 done.

- [ ] `382D` Select the Export button, drawn as an arrow pointing down, at the right of the page's heading, then **CSV file**.
  - **Expected:** The browser saves a file whose name starts `fathom_features_`, or first opens the Save dialog with that name.
  - **Notes:**

### ADDED-11: The Engineering Director Approves the Additions

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from ADDED-10. The first step signs in as this account.

**Preconditions:** ADDED-10 done.

- [ ] `3D5F` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:**
    - The top bar's right end shows `Odile Brandt`.
    - Under **Mine** in the left-hand menu, only **New page** shows.
  - **Notes:**

- [ ] `2F14` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - Twelve rows are shown.
    - Each has **Made by** "Priya Lund as Product Manager".
    - Five have **Type** "Column".
  - **Notes:**

- [ ] `AA9D` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 12 drafts…**.
  - **Notes:**

- [ ] `7E2C` Select **Approve 12 drafts…**.
  - **Expected:** A dialog titled "Approve 12 drafts?" opens.
  - **Notes:**

- [ ] `96D3` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 12 drafts."
    - The table reads "No drafts".
  - **Notes:**

- [ ] `DA0B` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The `Fictional support` cell of `Fictional Lamp Room` reads "40 h", with no dot.
  - **Notes:**

### ADDED-12: Effort Is Compared With What Is Allocated

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as ADDED-11.

**Preconditions:** ADDED-11 done.

- [ ] `59CA` Select the **Capacity** page in the left-hand menu, then the **Allocations** tab.
  - **Expected:** There is a row for each person and a column for each month.
  - **Notes:**

- [ ] `B1BF` Select **Allocated to** in the Group by menu.
  - **Expected:**
    - A heading reads `Fictional Tide Tables`, then "1 person" and "Effort 400 h".
    - **Allocated** and **Remaining** follow, each with its hours.
  - **Notes:**

### ADDED-13: A Person's Timeline Is Read

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as ADDED-12.

**Preconditions:** ADDED-12 done.

- [ ] `B3C7` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens, and `Cleo Marsh` is in the table.
  - **Notes:**

- [ ] `62DA` Select the details button at the right of the **Name** cell of `Cleo Marsh`.
  - **Expected:** The side panel ends in a section headed **Timeline**.
  - **Notes:**

- [ ] `F41E` Select **Show timeline**.
  - **Expected:**
    - The timeline opens under the details, newest first.
    - It names `Ada Quill` as the manager, and `Tide team`.
  - **Notes:**

### ADDED-14: The Overview Leads to Each Job

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as ADDED-13.

**Preconditions:** ADDED-13 done.

- [ ] `9D05` Select the **Overview** page in the left-hand menu.
  - **Expected:**
    - The jobs are grouped under headings, among them **Plan**, **People** and **Capacity**.
    - Each job has a link to its page, and one to **Help**.
  - **Notes:**

- [ ] `1EC8` Select **Org chart** under "Find Someone".
  - **Expected:** The **Org chart** page opens.
  - **Notes:**

**Afterwards:** Run [Reading the Plan](acceptance-reading-the-plan-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
