---
title: "Manual Test: Acceptance, Changing the Team Over Time"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-feature-colours-manual-test.md", "docs/help/working-as-a-workforce-administrator.md", "docs/help/working-as-an-engineering-director.md", "docs/help/people.md", "docs/product/roles.md"]
last_updated: "2026-12-16"
---

# Manual Test: Acceptance, Changing the Team Over Time

## Scope

Verifies that the team changes over time, as [Working as a Workforce Administrator](../../help/working-as-a-workforce-administrator.md) and [Working as an Engineering Director](../../help/working-as-an-engineering-director.md) describe, on the organization the earlier acceptance tests set up:

- The Workforce Administrator adds a planned hire with a probation whose end is worked out from its start, moves `Emil Stone` to another manager, and makes `Dara Finch` an Engineering Manager. The Engineering Director approves the round.
- The Engineering Director agrees the planned hire and approves it, reads `Dara Finch`'s timeline and an earlier day, moves the Sites list to **Personal**, and shares a view of People.
- The Workforce Administrator fills the planned hire with a new person, plans `Emil Stone`'s move to `Dara Finch` on a later day, and gives `Freya Holt` an end date, then clears it. The Engineering Director approves the fill and the move, and reads the planned day in his timeline.
- The Engineering Manager counts the people by site.

## Test Environment

What [Feature Colours](acceptance-feature-colours-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide, signed in as the Engineering Director on the **Activities** page, with no draft waiting.
- The password list, open in a plain text editor.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made these:

- **Workforce Administrator:** `ines.harrow@fathom.test`, shown in Fathom as `Ines Harrow`, with the password `fictional ines password`
- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`
- **Engineering Manager:** `ada.quill@fathom.test`, shown in Fathom as `Ada Quill`, with the password `fictional ada password`

## Common Procedures

This test uses [Submit](../manual-test-basics.md#submit). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, a row's slot, the Private button, the tick box, the details button, the side panel, the change button, cards, the teams switch, the Group by menu and the Views menu. This test adds:

- **Typed dates:** unlike the Basics' dates, this test's steps type dates as digits with no separators, such as `20270301`.
- **Months from today:** the steps name months by where they fall from the current month. The examples after "such as" are for a run in December 2026.
  - **Six months ago:** the first day of the sixth month before the current one, such as `20260601`.
  - **Three months from now:** the first day of the third month after the current one, such as `20270301`.
  - **Eight months from now:** the eighth month after the current one, such as August 2027.
- **Yesterday:** the day before the run, such as `20261213` in a run on December 14, 2026.
- **Date row:** the row above the **People** table holding the **Date** box, the left arrow, a timeline of months, the right arrow and **Today**.
- **Probation and Probation ends cells:** cells in the columns of those names, at the right end of the **People** table; scroll right to reach them.

## Test Cases

Run the test cases in order, in about 60 minutes, straight after [Feature Colours](acceptance-feature-colours-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Reading the Plan](acceptance-reading-the-plan-manual-test.md) follows on from the last test case.

### CHANGE-01: A Planned Hire Is Added With a Probation

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, changed from COLOUR-04 in [Feature Colours](acceptance-feature-colours-manual-test.md); the first test case. The first step signs out the Engineering Director.

**Preconditions:** [Feature Colours](acceptance-feature-colours-manual-test.md) run just before.

- [ ] `B7D2` Sign out from the account menu, and sign in as the Workforce Administrator, `ines.harrow@fathom.test`, with the password `fictional ines password`.
  - **Expected:** The top bar's right end shows `Ines Harrow`.
  - **Notes:**

- [ ] `5E1C` Select the **People** page in the left-hand menu.
  - **Expected:** Seven rows are listed, none with a dot.
  - **Notes:**

- [ ] `1A4E` Select **New person** at the top right of the page.
  - **Expected:** The details panel opens, headed **New person**.
  - **Notes:**

- [ ] `83A1` Select the change button beside **State**, and choose **Request to hire**.
  - **Expected:** **State** reads "Request to hire".
  - **Notes:**

- [ ] `C885` Type `Fictional tide engineer` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `AB5D` Type `REQ-7001` in **ID**.
  - **Expected:** **ID** shows what was typed.
  - **Notes:**

- [ ] `681B` Type the first day of three months from now in **Start**, such as `20270301`.
  - **Expected:** **Start** shows the date typed.
  - **Notes:**

- [ ] `CDF1` Choose **Software Engineer** in **Position** from its change button.
  - **Expected:** **Position** reads "Software Engineer".
  - **Notes:**

- [ ] `6FE0` Choose `Ada Quill` in **Reports to** from its change button.
  - **Expected:** **Reports to** reads `Ada Quill`.
  - **Notes:**

- [ ] `251A` Select **Add**.
  - **Expected:**
    - The panel shows `Fictional tide engineer`.
    - Its row reads "Request to hire" in **State** and `Ada Quill` in **Reports to**.
    - Its row has a hollow violet dot in its slot.
    - The Private button reads **Private (1)**.
  - **Notes:**

- [ ] `3CE0` Select the **Probation** cell of `Fictional tide engineer`, type `6 mo`, and press Enter.
  - **Expected:**
    - The cell reads "6 mo".
    - The **Probation ends** cell of `Fictional tide engineer` reads the last day of eight months from now, such as "Aug 31, 2027".
    - The Private button still reads **Private (1)**.
  - **Notes:**

### CHANGE-02: Someone Moves to Another Manager

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as CHANGE-01.

**Preconditions:** CHANGE-01 done. **People** page open.

- [ ] `8F34` Select the **Reports to** cell of `Emil Stone`, press Enter, type `Ada`, and choose `Ada Quill`.
  - **Expected:**
    - The cell reads `Ada Quill`, with a hollow violet dot before it.
    - **Reporting team** reads `Lamp crew`.
    - The Private button reads **Private (2)**.
  - **Notes:**

- [ ] `594C` Select the **Org chart** page in the left-hand menu.
  - **Expected:** The chart opens.
  - **Notes:**

- [ ] `C64A` Choose **Reporting teams** in the teams switch.
  - **Expected:** **Reporting teams** is chosen in the teams switch.
  - **Notes:**

- [ ] `3A86` Select **Show levels**, then **All levels**.
  - **Expected:**
    - Under `Ada Quill`, a card for `Emil Stone` has a hollow violet dot before his name.
    - Under `Odile Brandt`, a light green card with grey words and a dashed edge shows where `Emil Stone` is now.
  - **Notes:**

### CHANGE-03: Dara Finch Becomes an Engineering Manager

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as CHANGE-02.

**Preconditions:** CHANGE-02 done.

- [ ] `4D2D` Select the **People** page in the left-hand menu.
  - **Expected:** `Dara Finch` reads "Software Engineer" in **Position**, and her **Has reports** box is clear.
  - **Notes:**

- [ ] `3BB9` Select the **Position** cell of `Dara Finch`, press Enter, type `Engineering M`, and choose **Engineering Manager**.
  - **Expected:**
    - The cell reads "Engineering Manager", with a hollow violet dot before it.
    - A Live row under it reads "Software Engineer".
  - **Notes:**

- [ ] `01B6` Click once in the **Has reports** cell of `Dara Finch`, above its Live row.
  - **Expected:**
    - Her box is checked, with a hollow violet dot before it.
    - The Live row's box is still clear.
  - **Notes:**

- [ ] `4560` Run Submit.
  - **Expected:** The Private button, which read **Private (3)**, is gone.
  - **Notes:**

### CHANGE-04: The Engineering Director Approves the Round

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from CHANGE-03.

**Preconditions:** CHANGE-03 done.

- [ ] `9A3E` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:** The top bar's right end shows `Odile Brandt`.
  - **Notes:**

- [ ] `4DFF` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Three rows are shown, each with a tick box, whose **Made by** reads "Ines Harrow as Workforce Administrator".
    - One row's **Record** reads `Fictional tide engineer`, with **Type** "Planned hire".
    - One row's **Record** reads `Emil Stone`, and its **What changes** reads "Reports to from Odile Brandt to Ada Quill".
    - One row's **Record** reads `Dara Finch`, and its **What changes** reads "Position from Software Engineer to Engineering Manager; Has reports from No to Yes".
  - **Notes:**

- [ ] `1DA4` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 3 drafts…**.
  - **Notes:**

- [ ] `73CF` Select **Approve 3 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 3 drafts?" opens.
  - **Notes:**

- [ ] `59DA` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 3 drafts."
    - The table reads "No drafts".
  - **Notes:**

### CHANGE-05: The Planned Hire Is Agreed, and the Director Approves It

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as CHANGE-04.

**Preconditions:** CHANGE-04 done.

- [ ] `060E` Select the **People** page in the left-hand menu.
  - **Expected:** The row of `Fictional tide engineer` reads "Request to hire" in **State**.
  - **Notes:**

- [ ] `42AD` Select the **State** cell of `Fictional tide engineer`, press Enter, and choose **Approved to hire**.
  - **Expected:** The cell reads "Approved to hire", with a hollow violet dot before it.
  - **Notes:**

- [ ] `4DE1` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

- [ ] `5BAF` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - One row is shown, whose **Record** reads `Fictional tide engineer`, with a tick box.
    - Its **Made by** reads "Odile Brandt as Engineering Director".
  - **Notes:**

- [ ] `779C` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `5A8F` Select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 1 draft?" opens.
  - **Notes:**

- [ ] `84AF` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 1 draft."
    - The table reads "No drafts".
  - **Notes:**

### CHANGE-06: Two Timelines and an Earlier Day

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as CHANGE-05.

**Preconditions:** CHANGE-05 done.

- [ ] `FAFE` Select the **People** page in the left-hand menu.
  - **Expected:** `Dara Finch` reads "Engineering Manager" in **Position**, and her **Has reports** box is checked, with no dot.
  - **Notes:**

- [ ] `C5D0` Select the details button at the right of the **Name** cell of `Dara Finch`.
  - **Expected:**
    - The side panel's **Position** reads "Engineering Manager", and **Has reports** reads "Yes".
    - The side panel ends in a section headed **Timeline**, which lists today's date.
  - **Notes:**

- [ ] `8DEC` Select **Show timeline**.
  - **Expected:**
    - The timeline opens under the details, newest first.
    - The first day listed is today's date, under the red line.
    - Among that day's lines, in this order:
      - "**Position** Engineering Manager changed from Software Engineer"
      - "**Has reports** Yes changed from No"
  - **Notes:**

- [ ] `F3A0` Select the timeline's **×**.
  - **Expected:** The timeline closes, and the details stay open.
  - **Notes:**

- [ ] `DAED` Clear the **Date** box in the date row, type the date of six months ago, such as `20260601`, and press Enter.
  - **Expected:**
    - The **Date** box shows six months ago.
    - `Dara Finch` reads "Software Engineer" in **Position**, and her **Has reports** box is clear.
    - The side panel's **Position** reads "Software Engineer", and **Has reports** reads "No".
  - **Notes:**

- [ ] `AB4F` Select **Today** in the date row.
  - **Expected:**
    - The **Date** box shows today.
    - `Dara Finch` reads "Engineering Manager" in **Position**, and her **Has reports** box is checked.
  - **Notes:**

- [ ] `62DA` Select the details button at the right of the **Name** cell of `Cleo Marsh`.
  - **Expected:** The side panel ends in a section headed **Timeline**.
  - **Notes:**

- [ ] `F41E` Select **Show timeline**.
  - **Expected:**
    - The timeline opens under the details, newest first.
    - It names `Ada Quill` as the manager, and `Tide team`.
  - **Notes:**

### CHANGE-07: The Sites List Is Moved to Personal

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as CHANGE-06.

**Preconditions:** CHANGE-06 done.

- [ ] `7D86` Select the **Data classes** page under **Administration** in the left-hand menu.
  - **Expected:**
    - One table follows the heading, with the columns **Name**, **Kind**, **Class** and **About**.
    - In the row of `Sites`, **Kind** reads **List** and **Class** reads **General**.
  - **Notes:**

- [ ] `28BF` Select **Change class…** in the **⋯** menu at the end of the row of `Sites`.
  - **Expected:**
    - A dialog titled "Change class of Sites" opens.
    - **General** is chosen.
  - **Notes:**

- [ ] `F1EB` Select **Personal**.
  - **Expected:** **Personal** is chosen.
  - **Notes:**

- [ ] `6C2D` Select **Change**.
  - **Expected:**
    - The dialog closes.
    - `Sites` reads an eye with a line through it, then **Personal**.
    - The Private button doesn't appear.
  - **Notes:**

- [ ] `EE9D` Select the **Access history** page in the left-hand menu.
  - **Expected:** The newest entry names `Odile Brandt` and the class of `Sites`, and ends in a grey **Worth checking** box.
  - **Notes:**

### CHANGE-08: A View of People Is Shared

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as CHANGE-07.

**Preconditions:** CHANGE-07 done.

- [ ] `E872` Select the **People** page in the left-hand menu.
  - **Expected:** The **Site** column's name has an eye with a line through it before it.
  - **Notes:**

- [ ] `9FE5` Select **Reports to** in the Group by menu.
  - **Expected:**
    - The headings read "Ada Quill, Lamp crew", "Odile Brandt, Keepers" and "No manager", in that order.
    - Each heading says how many people it holds.
  - **Notes:**

- [ ] `F9DB` Open the Views menu, and select **Save view…**.
  - **Expected:** The dialog shows a checkbox, **Share**, not ticked, below **Name**.
  - **Notes:**

- [ ] `ADB7` Type `Fictional teams` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `B76F` Tick **Share**.
  - **Expected:** The checkbox is ticked.
  - **Notes:**

- [ ] `37FA` Select **Save view**.
  - **Expected:**
    - The dialog closes.
    - The Views button reads `Fictional teams`.
  - **Notes:**

- [ ] `BF8B` Open the Views menu.
  - **Expected:** The heading **Shared views** is above `Fictional teams`.
  - **Notes:**

### CHANGE-09: The Planned Hire Is Filled With a New Person

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, changed from CHANGE-08.

**Preconditions:** CHANGE-08 done.

- [ ] `D4F7` Sign out from the account menu, and sign in as the Workforce Administrator, `ines.harrow@fathom.test`, with the password `fictional ines password`.
  - **Expected:** The top bar's right end shows `Ines Harrow`.
  - **Notes:**

- [ ] `F108` Select the **People** page in the left-hand menu.
  - **Expected:** A **Fill** button is at the right of the **Name** cell of `Fictional tide engineer`.
  - **Notes:**

- [ ] `5B37` Select **Fill**.
  - **Expected:**
    - The details panel is headed `Fictional tide engineer`.
    - Under **Fill planned hire**, **New person** is selected.
    - The fields are **Name**, **ID**, **Position**, **Start** and **Reports to**.
    - **Position** reads "Software Engineer", and **Reports to** `Ada Quill`.
  - **Notes:**

- [ ] `2B01` Type `Gil Ashby` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `BE07` Type `EMP-107` in **ID**.
  - **Expected:** **ID** shows what was typed.
  - **Notes:**

- [ ] `0B9F` Select **Fill** at the foot of the panel.
  - **Expected:**
    - The panel is headed with a hollow violet dot before `Gil Ashby`.
    - The row of `Fictional tide engineer` has no **Fill** button, and has a hollow violet dot in its slot.
  - **Notes:**

- [ ] `C8A9` Run Submit.
  - **Expected:** The Private button, which read **Private (2)**, is gone.
  - **Notes:**

### CHANGE-10: Emil Stone's Move to Dara Finch Is Planned

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as CHANGE-09.

**Preconditions:** CHANGE-09 done.

- [ ] `3E5B` Select the **People** page in the left-hand menu.
  - **Expected:** The **Date** box in the date row shows today.
  - **Notes:**

- [ ] `0249` Clear the **Date** box in the date row, type the date of three months from now, such as `20270301`, and press Enter.
  - **Expected:**
    - The **Date** box shows three months from now.
    - `Emil Stone` reads `Ada Quill` in **Reports to**.
  - **Notes:**

- [ ] `0E6E` Select the **Reports to** cell of `Emil Stone`, press Enter, type `Dara`, and choose `Dara Finch`.
  - **Expected:**
    - The cell reads `Dara Finch`, with a hollow violet dot before it.
    - A Live row under it reads `Ada Quill`.
  - **Notes:**

- [ ] `2F3A` Select **Today** in the date row.
  - **Expected:**
    - The **Date** box shows today.
    - The **Reports to** cell of `Emil Stone` reads `Ada Quill` alone, with a hollow violet dot before it.
    - A Live row under it reads `Ada Quill`, with nothing after it.
  - **Notes:**

- [ ] `5900` Run Submit.
  - **Expected:** The Private button, which read **Private (1)**, is gone.
  - **Notes:**

### CHANGE-11: Freya Holt Leaves People Until Show Departed

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as CHANGE-10.

**Preconditions:** CHANGE-10 done.

- [ ] `A0C9` Select the **People** page in the left-hand menu.
  - **Expected:** `Freya Holt`'s row reads "Hired" in **State**, and her **End** is empty.
  - **Notes:**

- [ ] `2F1D` Open the Views menu.
  - **Expected:** There is no **Show departed** item.
  - **Notes:**

- [ ] `19DD` Press Esc.
  - **Expected:** The Views menu closes.
  - **Notes:**

- [ ] `F264` Select the **End** cell of `Freya Holt`, press Enter, type yesterday's date, such as `20261213`, and press Enter.
  - **Expected:**
    - `Freya Holt`'s row leaves the table.
    - The Private button reads **Private (1)**.
  - **Notes:**

- [ ] `0F70` Open the Views menu.
  - **Expected:** Its last item, after a line, is **Show departed (1)**.
  - **Notes:**

- [ ] `1DC3` Select **Show departed (1)**.
  - **Expected:** The item is ticked, and the menu stays open.
  - **Notes:**

- [ ] `6BAF` Press Esc.
  - **Expected:**
    - `Freya Holt`'s row is back, with **State** reading "Left".
    - Her **End** reads yesterday, with a hollow violet dot before it.
    - A Live row under it has an empty **End**.
  - **Notes:**

- [ ] `7A06` Select her **End** cell, above its Live row, and press Delete.
  - **Expected:**
    - **End** is empty.
    - **State** reads "Hired".
    - The Live row is gone.
    - The Private button is gone.
  - **Notes:**

- [ ] `8F8F` Open the Views menu, and select **Show departed (0)**.
  - **Expected:** The item is ticked, and the menu stays open.
  - **Notes:**

- [ ] `DB7F` Press Esc.
  - **Expected:** `Freya Holt`'s row stays.
  - **Notes:**

- [ ] `06FA` Open the Views menu.
  - **Expected:** There is no **Show departed** item.
  - **Notes:**

### CHANGE-12: The Engineering Director Approves the Fill and the Move

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from CHANGE-11.

**Preconditions:** CHANGE-11 done.

- [ ] `6E2D` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:** The top bar's right end shows `Odile Brandt`.
  - **Notes:**

- [ ] `26A1` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Three rows are shown, whose **Record** reads `Fictional tide engineer`, `Gil Ashby` and `Emil Stone`.
    - The **What changes** of `Emil Stone` names the move and the day three months from now, such as "Reports to from Ada Quill to Dara Finch on Mar 1, 2027".
  - **Notes:**

- [ ] `6FB6` Tick the tick box of the row whose **Record** reads `Fictional tide engineer`.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `0AD6` Select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:** The dialog reads "Also approves the drafts these depend on:" and names `Gil Ashby`.
  - **Notes:**

- [ ] `EDB2` Select **Approve** in the dialog.
  - **Expected:** One row is left, whose **Record** reads `Emil Stone`.
  - **Notes:**

- [ ] `6932` Tick that row's tick box.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `7172` Select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 1 draft?" opens.
  - **Notes:**

- [ ] `734D` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 1 draft."
    - The table reads "No drafts".
  - **Notes:**

- [ ] `49EB` Select the **People** page in the left-hand menu.
  - **Expected:**
    - A row for `Gil Ashby` reads `EMP-107` in **ID**, "Software Engineer" in **Position**, `Ada Quill` in **Reports to** and `Lamp crew` in **Reporting team**, with no dot.
    - No row is named `Fictional tide engineer`.
    - The **Reports to** cell of `Emil Stone` reads `Ada Quill` alone, with no dot.
  - **Notes:**

### CHANGE-13: Emil Stone's Timeline Shows the Planned Day

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as CHANGE-12.

**Preconditions:** CHANGE-12 done. **People** page open on today.

- [ ] `8CCF` Select the details button at the right of the **Name** cell of `Emil Stone`.
  - **Expected:**
    - The side panel's **Reports to** reads `Ada Quill`, then, in grey, `Dara Finch` from the day three months from now.
    - The side panel ends in a section headed **Timeline**.
  - **Notes:**

- [ ] `9054` Select **Show timeline**.
  - **Expected:**
    - The first day listed is the day three months from now, above the red line.
    - That day reads, in grey, "**Reports to** Dara Finch changed from Ada Quill".
  - **Notes:**

- [ ] `9746` Select the timeline's **×**.
  - **Expected:** The timeline closes, and the details stay open.
  - **Notes:**

### CHANGE-14: The People Are Counted by Site

**Account:** Engineering Manager, `ada.quill@fathom.test`, changed from CHANGE-13.

**Preconditions:** CHANGE-13 done.

- [ ] `F5A8` Sign out from the account menu, and sign in as the Engineering Manager, `ada.quill@fathom.test`, with the password `fictional ada password`.
  - **Expected:** The top bar's right end shows `Ada Quill`.
  - **Notes:**

- [ ] `7C01` Select the **People** page in the left-hand menu.
  - **Expected:**
    - The **Site** column's name has an eye with a line through it before it.
    - The row of `Gil Ashby` has an empty **Site**.
  - **Notes:**

- [ ] `0A4A` Select **Metrics** above the table.
  - **Expected:** The Metrics panel opens on the right.
  - **Notes:**

- [ ] `E19A` Set **Break down by** to **Site**.
  - **Expected:** The panel counts 4 at `Harbourside`, 3 at `Northmere` and 1 under **Empty**.
  - **Notes:**

**Afterwards:** Run [Reading the Plan](acceptance-reading-the-plan-manual-test.md) next, on this installation, signed in as the Engineering Manager on the **People** page, with the Metrics panel open. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
