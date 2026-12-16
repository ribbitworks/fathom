---
title: "Manual Test: Acceptance, Setting Up Fathom"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**", "packages/db/migrations/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-installing-fathom-manual-test.md", "docs/help/setting-up-fathom.md", "docs/product/roles.md"]
last_updated: "2026-12-16"
---

# Manual Test: Acceptance, Setting Up Fathom

## Scope

Verifies that a brand-new Fathom is set up as [Setting Up Fathom](../../help/setting-up-fathom.md) describes, on the installation [Installing Fathom](acceptance-installing-fathom-manual-test.md) made, in three rounds the Project Manager approves. Each account signs in for the first time on the way.

1. The Workforce Administrator pastes the positions and a list of sites in from files, adds a column, sets the working time, and adds a schedule with its cycles and a column.
2. The Workforce Administrator adds one person by hand and pastes in the rest, fixing the two rows Fathom refuses.
3. The Workforce Administrator chooses everyone's manager, names the two reporting teams, gives each person a site, and adds a probation column with one working out the day it ends. The Project Manager then reads the people and the org chart.

## Test Environment

What [Installing Fathom](acceptance-installing-fathom-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, with the **Sign in** page showing in a browser window at least 1,440 pixels wide.
- The password list, open in a plain text editor.
- This test's files, in `docs/testing/acceptance/data/` in the clone: `positions.tsv`, `sites.tsv` and `people.tsv`. Each starts with a line naming its columns, which is never copied, and separates its columns with tabs.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made these:

- **Workforce Administrator:** `ines.harrow@fathom.test`, shown in Fathom as `Ines Harrow`, whose new password is `fictional ines password`
- **Project Manager:** `tomas.reed@fathom.test`, shown in Fathom as `Tomas Reed`, whose new password is `fictional tomas password`

## Common Procedures

This test uses [Change a Generated Password](../manual-test-basics.md#change-a-generated-password) and [Submit](../manual-test-basics.md#submit). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, a row's slot, the Private button, the tick box, the side panel and cards. This test adds:

- **Copy the rows of a file:** open the file named in the text editor, select every line but the first, and copy them.
- **Typed dates:** unlike the Basics' dates, this test's steps type dates as digits with no separators, such as `20270101`.
- **Next year:** the year after the current one. Its first cycles are named by its last two digits and their number, such as "27.1" for the first in 2027; the examples after "such as" are for a run in 2026.
- **Empty row:** the row at the end of a table or a list's panel, with blank cells, where a new record or choice is typed or pasted.

## Test Cases

Run the test cases in the order they are in below, in about 60 minutes, straight after [Installing Fathom](acceptance-installing-fathom-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Planning the Work](acceptance-planning-the-work-manual-test.md) follows on from the last test case.

### SETUP-01: The Workforce Administrator Signs In for the First Time

Covered by [SETUP-02](#setup-02-the-workforce-administrator-signs-in-and-pastes-the-positions).

### SETUP-02: The Workforce Administrator Signs In and Pastes the Positions

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, changed from INSTALL-10 in [Installing Fathom](acceptance-installing-fathom-manual-test.md); the first test case.

**Preconditions:** [Installing Fathom](acceptance-installing-fathom-manual-test.md) run just before. **Sign in** page showing.

- [ ] `793D` Sign in as the Workforce Administrator, `ines.harrow@fathom.test`, with the password beside it in the password list.
  - **Expected:** A page headed **Change password** shows, with no left-hand menu.
  - **Notes:**

- [ ] `41C4` Run Change a Generated Password, with the new password `fictional ines password`.
  - **Expected:**
    - Fathom opens on the **Overview**.
    - The top bar's right end shows `Ines Harrow`.
  - **Notes:**

- [ ] `F7A4` Select the **Lists** page in the left-hand menu.
  - **Expected:** **Positions** and **Hiring states** are among the lists, each with a grey **Built in** box.
  - **Notes:**

- [ ] `D201` Select the details button of **Positions**.
  - **Expected:**
    - The panel opens with **Positions** at the top.
    - Its choices are **Employee** and **Manager**.
    - An empty row is under them.
  - **Notes:**

- [ ] `02AA` Copy the rows of `positions.tsv`.
  - **Expected:** Four lines are selected in the text editor, from `Software Engineer` to `Engineering Director`.
  - **Notes:**

- [ ] `665F` In Fathom, select the empty row's **Name** box.
  - **Expected:** The cursor is in the box.
  - **Notes:**

- [ ] `48B5` Paste.
  - **Expected:**
    - Four rows are added under **Manager**, in the order of the file: `Software Engineer`, `Test Engineer`, `Engineering Manager` and `Engineering Director`.
    - Each has its description from the file.
    - Each has a hollow violet dot in its slot.
  - **Notes:**

### SETUP-03: A List of Sites Is Made and Pasted In

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-02.

**Preconditions:** SETUP-02 done. **Lists** page open.

- [ ] `3F4F` Select **New list**.
  - **Expected:**
    - A dialog titled "New list" opens.
    - It has **Name**, **Description (optional)** and **Class**.
  - **Notes:**

- [ ] `17A6` Type `Sites` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `56C9` Leave **General** chosen under **Class**, and select **Create list**.
  - **Expected:**
    - The dialog closes.
    - The panel opens with `Sites` at the top, and only an empty row.
  - **Notes:**

- [ ] `672F` Copy the rows of `sites.tsv`.
  - **Expected:** Two lines are selected in the text editor, `Harbourside` and `Northmere`.
  - **Notes:**

- [ ] `628C` In Fathom, select the empty row's **Name** box.
  - **Expected:** The cursor is in the box.
  - **Notes:**

- [ ] `0F1C` Paste.
  - **Expected:** `Harbourside` and `Northmere` are listed, each with its description and a hollow violet dot in its slot.
  - **Notes:**

### SETUP-04: A Column Uses the New List

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-03.

**Preconditions:** SETUP-03 done.

- [ ] `5DBC` Select the **People** page in the left-hand menu.
  - **Expected:**
    - The table has its column names, then, dimmed, "No people yet", above the empty row.
    - The count above the table reads "0 people on" and today's date, such as "0 people on Nov 20, 2026".
  - **Notes:**

- [ ] `A7E9` Select **New column**.
  - **Expected:**
    - A dialog titled "New column" opens.
    - **Type** reads "Text".
  - **Notes:**

- [ ] `7DC8` Type `Site` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `F69B` Choose **Choice from a list** in **Type**.
  - **Expected:** **List** shows.
  - **Notes:**

- [ ] `DD49` Choose **Sites (new)** in **List**.
  - **Expected:** **List** reads "Sites (new)".
  - **Notes:**

- [ ] `DFB9` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - The table has a **Site** column, with a hollow violet dot before its name.
  - **Notes:**

### SETUP-06: The Working Time Is Set

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-04.

**Preconditions:** SETUP-04 done.

- [ ] `6FE1` Select the **Planning settings** page in the left-hand menu.
  - **Expected:** Under **Working time**, the rows read, from the top:
    - **Hours a day**: "8"
    - **Working days**: "Mon to Fri"
    - **Week starts on**: "Monday"
    - **Working days a month**: "20"
  - **Notes:**

- [ ] `B89A` Select "8" beside **Hours a day**.
  - **Expected:** A field in place of "8" holds "8", with the focus in it.
  - **Notes:**

- [ ] `6B27` Replace the value with `7`, and press Enter.
  - **Expected:**
    - **Hours a day** reads "7" after a hollow violet dot.
    - Under it, "8" follows a green dot.
  - **Notes:**

### SETUP-05: A Schedule Is Set Up With Its Cycles and a Column

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-06.

**Preconditions:** SETUP-06 done.

- [ ] `6D23` Select the **Releases** page in the left-hand menu.
  - **Expected:**
    - The **Releases** tab is chosen beside the heading.
    - In the table, dimmed, it reads "No releases yet", with the link **Make a schedule first** under it.
    - The only control at the top right is the greyed-out Export icon.
  - **Notes:**

- [ ] `24A4` Select the **Schedules** tab.
  - **Expected:**
    - In the table, dimmed, it reads "No schedules yet".
    - A **New schedule** button is at the top right.
  - **Notes:**

- [ ] `8D10` Select **New schedule**.
  - **Expected:** A dialog titled "New schedule" opens.
  - **Notes:**

- [ ] `74A1` Type `Fictional Mainline` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `AB34` Select **Add schedule**.
  - **Expected:**
    - A notification says "Drafted the new schedule."
    - The side panel is headed with a hollow violet dot before `Fictional Mainline`.
    - "None" is under **Cycles**.
  - **Notes:**

- [ ] `466C` In the side panel, select the pencil at the right of the **Name pattern** row.
  - **Expected:** A dialog titled "Set up cycles for Fictional Mainline" opens.
  - **Notes:**

- [ ] `96B2` Type the first day of next year in **First cycle starts**, such as `20270101`, leaving **Each cycle lasts** at `3`, **Months**, and **Names** at `{YY}.{N}`.
  - **Expected:**
    - Under **First cycles**, the first row reads next year's first cycle and its dates, January 1 to March 31, such as "27.1", "Jan 1 to Mar 31, 2027".
    - The second row reads its second cycle, April 1 to June 30, such as "27.2", "Apr 1 to Jun 30, 2027".
    - The third row reads its third cycle, July 1 to September 30, such as "27.3", "Jul 1 to Sep 30, 2027".
  - **Notes:**

- [ ] `06B8` Select **Set up cycles**.
  - **Expected:**
    - A notification says "Drafted the cycles."
    - **Name pattern** reads `{YY}.{N}`, and **Cycle length** "3 months".
    - The first row under **Cycles** is next year's first cycle, such as "27.1", starting on January 1 and ending on March 31.
  - **Notes:**

- [ ] `3D51` Select **New column**.
  - **Expected:** A dialog titled "New column" opens.
  - **Notes:**

- [ ] `6801` Type `Fictional review` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `B266` Choose **Date** in **Type**.
  - **Expected:** **Type** shows **Date**.
  - **Notes:**

- [ ] `94B4` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - The table has a **Fictional review** column, with a hollow violet dot before its name.
    - In the side panel, under **Columns**, **Fictional review** reads "None".
  - **Notes:**

- [ ] `D24C` Select the change button in the **Fictional review** row, type `20300301`, and press Enter.
  - **Expected:** The row reads that day, such as "Mar 1, 2030".
  - **Notes:**

### SETUP-07: The First Round Is Submitted

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-05.

**Preconditions:** SETUP-05 done.

- [ ] `7F64` Run Submit.
  - **Expected:** The Private button, which read **Private (12)**, is gone.
  - **Notes:**

### SETUP-08: The Project Manager Signs In for the First Time

Covered by [SETUP-09](#setup-09-the-project-manager-signs-in-and-approves-the-first-round).

### SETUP-09: The Project Manager Signs In and Approves the First Round

**Account:** Project Manager, `tomas.reed@fathom.test`, changed from SETUP-07. The first step signs out the Workforce Administrator.

**Preconditions:** SETUP-07 done.

- [ ] `090F` Sign out from the account menu.
  - **Expected:** The **Sign in** page shows.
  - **Notes:**

- [ ] `ED3E` Sign in as the Project Manager, `tomas.reed@fathom.test`, with the password beside it in the password list.
  - **Expected:** A page headed **Change password** shows, with no left-hand menu.
  - **Notes:**

- [ ] `931F` Run Change a Generated Password, with the new password `fictional tomas password`.
  - **Expected:**
    - Fathom opens on the **Overview**.
    - The top bar's right end shows `Tomas Reed`.
  - **Notes:**

- [ ] `DC83` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Twelve rows are shown, each with a tick box, whose **Record** reads:
      - `Software Engineer in Positions`, `Test Engineer in Positions`, `Engineering Manager in Positions`, `Engineering Director in Positions`, `Harbourside in Sites` and `Northmere in Sites`, each with **Type** "Choice"
      - `Sites`, with **Type** "List"
      - `Site` and "Fictional review on Schedules", each with **Type** "Column"
      - `Fictional Mainline`, with **Type** "Schedule"
      - `Fictional Mainline from` and the first day of next year, such as "Fictional Mainline from Jan 1, 2027", with **Type** "Cycles"
      - "Planning settings", with **Type** "Planning settings"
    - Each row's **Made by** reads "Ines Harrow as Workforce Administrator".
  - **Notes:**

- [ ] `91DD` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 12 drafts…**.
  - **Notes:**

- [ ] `A18F` Select **Approve 12 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 12 drafts?" opens.
  - **Notes:**

- [ ] `0EA5` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 12 drafts."
    - The table reads "No drafts".
  - **Notes:**

### SETUP-10: One Person Is Added by Hand

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, changed from SETUP-09.

**Preconditions:** SETUP-09 done.

- [ ] `D066` Sign out from the account menu, and sign in as the Workforce Administrator, `ines.harrow@fathom.test`, with the password `fictional ines password`.
  - **Expected:** The top bar's right end shows `Ines Harrow`.
  - **Notes:**

- [ ] `EA9C` Select the **People** page in the left-hand menu.
  - **Expected:**
    - The **People** page opens, reading "No people yet", dimmed, above the empty row.
    - **Site** has no dot before its name.
  - **Notes:**

- [ ] `641B` Select **New person** at the top right of the page.
  - **Expected:**
    - The details panel opens, headed **New person**.
    - **State** reads "Hired".
  - **Notes:**

- [ ] `CFE2` Type `Odile Brandt` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `A8CA` Type `EMP-100` in **ID**.
  - **Expected:** **ID** shows what was typed.
  - **Notes:**

- [ ] `0F03` Choose **Engineering Director** in **Position** from its change button.
  - **Expected:** **Position** reads "Engineering Director".
  - **Notes:**

- [ ] `B335` Select **Add**.
  - **Expected:**
    - The panel shows `Odile Brandt`.
    - Her row reads `EMP-100` in **ID**, "Engineering Director" in **Position** and "Hired" in **State**.
    - Her row has a hollow violet dot in its slot.
    - The count reads "1 person on" and today's date.
  - **Notes:**

- [ ] `E216` Click once in the **Has reports** cell of `Odile Brandt`.
  - **Expected:** Her box is checked.
  - **Notes:**

### SETUP-11: The Rest Are Pasted In, and Two Refused Rows Are Fixed

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-10.

**Preconditions:** SETUP-10 done. **People** page open.

- [ ] `8E48` Copy the rows of `people.tsv`.
  - **Expected:** Six lines are selected in the text editor, from `Ada Quill` to `Freya Holt`.
  - **Notes:**

- [ ] `ED3F` In Fathom, select the **Name** cell of the empty row.
  - **Expected:** The cell has a blue outline.
  - **Notes:**

- [ ] `30FC` Paste.
  - **Expected:**
    - Six rows are shown under `Odile Brandt`, one for each line. All but `Ada Quill` and `Dara Finch` have a hollow violet dot in their slot.
    - Under the row of `Ada Quill`, red text reads "Choose Yes or No for Has reports", and her **Has reports** box is clear.
    - Under the row of `Dara Finch`, red text reads "No Position called Sofware Engineer", and her **Position** cell is empty.
    - `Bram Oakes` reads "Software Engineer" in **Position**, with capitals.
    - The count still reads "1 person on" and today's date.
  - **Notes:**

- [ ] `257F` Click once in the **Has reports** cell of `Ada Quill`.
  - **Expected:**
    - Her box is checked.
    - The red text under her row is gone.
  - **Notes:**

- [ ] `BDF7` Press Enter.
  - **Expected:**
    - The red text under the row of `Dara Finch` still shows.
    - The count still reads "1 person on" and today's date.
  - **Notes:**

- [ ] `C9F0` Select the **Position** cell of `Dara Finch`, type `Soft`, and choose **Software Engineer**.
  - **Expected:**
    - No red text shows.
    - Each of the six rows has a hollow violet dot in its slot.
    - `Dara Finch` reads "Software Engineer" in **Position**.
    - Each of the seven rows reads "Hired" in **State**, and only `Odile Brandt` and `Ada Quill` have **Has reports** checked.
    - The count reads "7 people on" and today's date.
  - **Notes:**

- [ ] `F17C` Run Submit.
  - **Expected:** The Private button is gone.
  - **Notes:**

### SETUP-12: The Project Manager Approves the People

**Account:** Project Manager, `tomas.reed@fathom.test`, changed from SETUP-11.

**Preconditions:** SETUP-11 done.

- [ ] `B353` Sign out from the account menu, and sign in as the Project Manager, `tomas.reed@fathom.test`, with the password `fictional tomas password`.
  - **Expected:** The top bar's right end shows `Tomas Reed`.
  - **Notes:**

- [ ] `3DFA` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Seven rows are shown, one for each person added in SETUP-10 and SETUP-11, each with **Type** "Person".
  - **Notes:**

- [ ] `614A` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 7 drafts…**.
  - **Notes:**

- [ ] `02E0` Select **Approve 7 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 7 drafts?" opens.
  - **Notes:**

- [ ] `2FD2` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 7 drafts."
    - The table reads "No drafts".
  - **Notes:**

### SETUP-13: Each Person's Manager Is Chosen

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, changed from SETUP-12.

**Preconditions:** SETUP-12 done.

- [ ] `C1E7` Sign out from the account menu, and sign in as the Workforce Administrator, `ines.harrow@fathom.test`, with the password `fictional ines password`.
  - **Expected:** The top bar's right end shows `Ines Harrow`.
  - **Notes:**

- [ ] `32BF` Select the **People** page in the left-hand menu.
  - **Expected:**
    - Seven rows are listed, none with a dot.
    - Only `Odile Brandt` and `Ada Quill` have **Has reports** checked.
  - **Notes:**

- [ ] `9C19` Select the **Reports to** cell of `Ada Quill`, press Enter, type `Odile`, and choose `Odile Brandt`.
  - **Expected:**
    - The **Reports to** cell reads `Odile Brandt`, with a hollow violet dot before it.
    - **Reporting since** holds today's date.
  - **Notes:**

- [ ] `66CE` Select the **Reports to** cell of `Dara Finch`, press Enter, type `Odile`, and choose `Odile Brandt`.
  - **Expected:** The **Reports to** cell of `Dara Finch` reads `Odile Brandt`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `32EA` Select the **Reports to** cell of `Emil Stone`, press Enter, type `Odile`, and choose `Odile Brandt`.
  - **Expected:** The **Reports to** cell of `Emil Stone` reads `Odile Brandt`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `BE6A` Select the **Reports to** cell of `Bram Oakes`, press Enter, type `Ada`, and choose `Ada Quill`.
  - **Expected:** The **Reports to** cell of `Bram Oakes` reads `Ada Quill`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `B9D9` Select the **Reports to** cell of `Cleo Marsh`, press Enter, type `Ada`, and choose `Ada Quill`.
  - **Expected:** The **Reports to** cell of `Cleo Marsh` reads `Ada Quill`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `BDF6` Select the **Reports to** cell of `Freya Holt`, press Enter, type `Ada`, and choose `Ada Quill`.
  - **Expected:**
    - Each of the six rows reads its new manager, with a hollow violet dot before it.
    - `Odile Brandt` has no manager.
  - **Notes:**

### SETUP-14: The Reporting Teams Are Named

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-13.

**Preconditions:** SETUP-13 done. **People** page open.

- [ ] `F688` Select the details button in the row of `Odile Brandt`.
  - **Expected:**
    - The details panel is headed `Odile Brandt`.
    - In its **Reporting** section, **Team name** reads "None".
  - **Notes:**

- [ ] `3955` Select the word **None** beside **Team name**, type `Keepers`, and press Enter.
  - **Expected:** **Team name** reads `Keepers`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `7E5D` Select the details button in the row of `Ada Quill`.
  - **Expected:**
    - The details panel is headed `Ada Quill`.
    - In its **Reporting** section, **Team name** reads "None".
  - **Notes:**

- [ ] `1FED` Select the word **None** beside **Team name**, type `Lamp crew`, and press Enter.
  - **Expected:** **Team name** reads `Lamp crew`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `3B45` Close the details with the **×** at their top right.
  - **Expected:** The details close.
  - **Notes:**

### SETUP-15: Each Person Is Given a Site

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-14.

**Preconditions:** SETUP-14 done. **People** page open.

- [ ] `B58B` Select the **Site** cell of `Odile Brandt`, press Enter, and choose `Harbourside`.
  - **Expected:** The cell reads `Harbourside`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `A1B3` Select the **Site** cell of `Ada Quill`, press Enter, and choose `Northmere`.
  - **Expected:** The cell reads `Northmere`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `AB90` Select the **Site** cell of `Bram Oakes`, press Enter, and choose `Harbourside`.
  - **Expected:** The cell reads `Harbourside`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `C20B` Select the **Site** cell of `Cleo Marsh`, press Enter, and choose `Northmere`.
  - **Expected:** The cell reads `Northmere`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `2E88` Select the **Site** cell of `Dara Finch`, press Enter, and choose `Harbourside`.
  - **Expected:** The cell reads `Harbourside`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `B4C7` Select the **Site** cell of `Emil Stone`, press Enter, and choose `Harbourside`.
  - **Expected:** The cell reads `Harbourside`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `93E7` Select the **Site** cell of `Freya Holt`, press Enter, and choose `Northmere`.
  - **Expected:** Each of the seven rows reads its site, with a hollow violet dot before it.
  - **Notes:**

### SETUP-16: Columns Are Added to Work Out the End of a Probation

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-15.

**Preconditions:** SETUP-15 done. **People** page open.

- [ ] `DEA0` Select **New column**.
  - **Expected:**
    - A dialog titled "New column" opens.
    - **Type** reads "Text".
  - **Notes:**

- [ ] `E3BC` Type `Probation` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `6B78` Choose **Duration** in **Type**.
  - **Expected:** **Type** reads **Duration**.
  - **Notes:**

- [ ] `2200` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Probation** column is at the right end of the table, with a hollow violet dot before its name.
  - **Notes:**

- [ ] `AC21` Select **New column**.
  - **Expected:** A dialog titled "New column" opens.
  - **Notes:**

- [ ] `53D7` Type `Probation ends` in **Name**.
  - **Expected:** **Name** shows what was typed.
  - **Notes:**

- [ ] `69D9` Choose **Calculated date** in **Type**.
  - **Expected:** **Start** and **Add** show under **Type**, each empty.
  - **Notes:**

- [ ] `2983` Open **Start**, and choose **Start**.
  - **Expected:**
    - **Start** reads "Start".
    - **Personal** is chosen under **Class**.
  - **Notes:**

- [ ] `1A0C` Open **Add**, and choose **Probation**.
  - **Expected:** **Add** reads "Probation".
  - **Notes:**

- [ ] `F857` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - A **Probation ends** column is at the right end of the table, after **Probation**, with a hollow violet dot before its name.
    - The **Probation ends** column's name has an eye with a line through it before it.
  - **Notes:**

### SETUP-17: The Last Round Is Submitted

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as SETUP-16.

**Preconditions:** SETUP-16 done.

- [ ] `96DA` Run Submit.
  - **Expected:** The Private button, which read **Private (9)**, is gone.
  - **Notes:**

### SETUP-18: The Project Manager Approves the Last Round

**Account:** Project Manager, `tomas.reed@fathom.test`, changed from SETUP-17.

**Preconditions:** SETUP-17 done.

- [ ] `D059` Sign out from the account menu, and sign in as the Project Manager, `tomas.reed@fathom.test`, with the password `fictional tomas password`.
  - **Expected:** The top bar's right end shows `Tomas Reed`.
  - **Notes:**

- [ ] `BACC` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Nine rows are shown, each with a tick box, whose **Record** reads:
      - each of the seven people, with **Type** "Person"
      - `Probation` and `Probation ends`, each with **Type** "Column"
  - **Notes:**

- [ ] `2DA3` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 9 drafts…**.
  - **Notes:**

- [ ] `8D1D` Select **Approve 9 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 9 drafts?" opens.
  - **Notes:**

- [ ] `A965` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 9 drafts."
    - The table reads "No drafts".
  - **Notes:**

### SETUP-19: The Project Manager Reads the People and Reporting Lines

**Account:** Project Manager, `tomas.reed@fathom.test`, the same as SETUP-18.

**Preconditions:** SETUP-18 done.

- [ ] `0DFB` Select the **People** page in the left-hand menu.
  - **Expected:**
    - No row has a dot.
    - **Reporting team** reads `Lamp crew` for `Bram Oakes`, `Cleo Marsh` and `Freya Holt`.
    - **Reporting team** reads `Keepers` for `Ada Quill`, `Dara Finch` and `Emil Stone`.
    - **Site** reads `Harbourside` for `Odile Brandt`, `Bram Oakes`, `Dara Finch` and `Emil Stone`.
    - **Site** reads `Northmere` for `Ada Quill`, `Cleo Marsh` and `Freya Holt`.
  - **Notes:**

- [ ] `F023` Select the **Org chart** page in the left-hand menu.
  - **Expected:**
    - `Odile Brandt` is at the top, with `Engineering Director` under the name and `Keepers` under that.
    - `Dara Finch` and `Emil Stone` are in a column under her.
    - `Ada Quill`, with `Engineering Manager` under the name and `Lamp crew` under that, is to the right of that column.
    - Her card ends with "Show 3 reports".
  - **Notes:**

- [ ] `0B32` On the card for `Ada Quill`, select **Show 3 reports**.
  - **Expected:** `Bram Oakes`, `Cleo Marsh` and `Freya Holt` appear in a column under her.
  - **Notes:**

**Afterwards:** Run [Planning the Work](acceptance-planning-the-work-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
