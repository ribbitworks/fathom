---
title: "Manual Test: Dark Mode"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/design/visual-design.md", "docs/standards/ui-conventions.md", "docs/design/development-setup.md"]
last_updated: "2026-12-09"
---

# Manual Test: Dark Mode

## Scope

Verifies dark mode, the one manual test that checks it, which [Testing Standards § Manual Tests](../standards/testing.md#manual-tests) sets out:

- Fathom keeps the appearance chosen in each browser, and follows the computer's on **System**.
- Every page, with its main panels, dialogs and menus, its draft marks and its class marks, reads well: words easy to read, marks and tints easy to see and tell apart, and nothing left light.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with a browser window at least 1,440 pixels wide, and the computer's appearance set to light before the first test case.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Superuser:** `superuser@fathom.test`
- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Second Workforce Administrator:** `engineering.operations.manager.2@fathom.test`, shown in Fathom as "Second Engineering Operations Manager"
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data), [Reset the Database](manual-test-basics.md#reset-the-database) and [Discard the Unpublished Changes](manual-test-basics.md#discard-the-unpublished-changes).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms this test uses, such as the Appearance menu, marks, slots and Live rows. This test adds:

- **Computer's appearance:** the light or dark setting of the computer itself, such as **Appearance** in macOS System Settings, or the colour mode in Windows Settings.
- **Easy to read:** words stand out clearly from what is behind them, with nothing too faint, and no part of the screen is left light.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Recording Results](manual-test-basics.md#recording-results) sets out.

### DARK-01: Each Browser Keeps Its Appearance and Follows the Computer on System

**Account:** Superuser, `superuser@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **Light** chosen in the Appearance menu. **People** page open from the left-hand menu.

- [ ] `1006` Reload the page.
  - **Expected:** The **People** page opens again, in light colours.
  - **Notes:**

- [ ] `EEF1` Press Tab until the account button in the top bar has focus, and press Enter.
  - **Expected:**
    - Under **Appearance** are **System**, **Light** and **Dark**.
    - The tick is beside **Light** only.
    - The first item in the menu has focus.
  - **Notes:**

- [ ] `B4C6` Press the Down arrow key until **Dark** has focus, and press Enter.
  - **Expected:**
    - The menu closes.
    - The whole page turns dark at once: the left-hand menu, the table and the top bar.
  - **Notes:**

- [ ] `ADA0` Reload the page.
  - **Expected:**
    - The page opens dark.
    - In the account menu, the tick is beside **Dark**.
  - **Notes:**

- [ ] `2A0F` Sign out.
  - **Expected:** The **Sign in** page is dark.
  - **Notes:**

- [ ] `1B7A` Sign in as the Superuser, `superuser@fathom.test`.
  - **Expected:** The page is dark.
  - **Notes:**

- [ ] `E94C` Choose **System** in the Appearance menu.
  - **Expected:**
    - The page turns light, as the computer is set.
    - In the account menu, the tick is beside **System** only.
  - **Notes:**

- [ ] `FECD` Set the computer's appearance to dark.
  - **Expected:** Fathom turns dark with it.
  - **Notes:**

- [ ] `C349` Set the computer's appearance to light.
  - **Expected:** Fathom turns light again.
  - **Notes:**

- [ ] `DBAE` Choose **Light** in the Appearance menu, and reload the page.
  - **Expected:**
    - The page stays light.
    - In the account menu, the tick is beside **Light** only.
  - **Notes:**

- [ ] `A8A1` Choose **Dark** in the Appearance menu.
  - **Expected:** The page turns dark.
  - **Notes:**

- [ ] `900A` Open the account menu, and select **Change password…**.
  - **Expected:**
    - A dialog titled "Change password" opens.
    - Its fields, the words under them and its buttons are easy to read.
  - **Notes:**

- [ ] `C111` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

### DARK-02: The People Table and Its Marks

**Account:** Superuser, `superuser@fathom.test`, the same as DARK-01.

**Preconditions:** **Dark** chosen in the Appearance menu. **People** page open from the left-hand menu.

- [ ] `0B98` Type `Vianney Rousseau` in the search box.
  - **Expected:**
    - The yellow dot in the row's slot is easy to see.
    - The faintly yellow row is told apart from the page.
    - Every value in the row is easy to read.
  - **Notes:**

- [ ] `A2D6` Clear the search box, and type `Ophélie Roussel`.
  - **Expected:**
    - The red dot's ring is easy to see.
    - The faintly red row is told apart from the page.
    - Every value in the row is easy to read.
  - **Notes:**

- [ ] `061E` Clear the search box, and type `西尾 亮`.
  - **Expected:**
    - The yellow dots and green dots are easy to see.
    - The semibold values are easy to read.
    - The light green Live row is told apart from the row above it.
    - Every value in the Live row is easy to read.
  - **Notes:**

- [ ] `E2C9` Clear the search box, and type `우아현`.
  - **Expected:** The red **Left** box and its word are easy to read.
  - **Notes:**

- [ ] `95C2` Clear the search box.
  - **Expected:** Every person and planned hire is listed.
  - **Notes:**

- [ ] `A566` Scroll the table to the bottom.
  - **Expected:** These are all easy to read and tell apart:
    - the grey names of the planned hires
    - the faint yellow rows of drafted hires
    - the faint red row of 'Payments tester'
    - the light green Live rows under the drafted hires
  - **Notes:**

- [ ] `5D3B` Scroll the table back to the top.
  - **Expected:** The table's first rows show.
  - **Notes:**

- [ ] `62E5` Open the **ID** column menu, and select **Freeze up to this column**.
  - **Expected:** A line is at the right edge of **ID**.
  - **Notes:**

- [ ] `D031` Scroll the table sideways to the right.
  - **Expected:**
    - The frozen columns are dark.
    - Nothing from the columns underneath shows through.
    - The line and the shadow beside the frozen columns are easy to see.
  - **Notes:**

- [ ] `FE74` Scroll the table back to the left.
  - **Expected:** **Name** is the first column.
  - **Notes:**

- [ ] `13E6` Open the **ID** column menu, and select **Unfreeze columns**.
  - **Expected:** No line is at the right edge of **ID**.
  - **Notes:**

- [ ] `D665` Point at the right edge of the **Site** column's name.
  - **Expected:** The blue line on the edge is easy to see.
  - **Notes:**

- [ ] `47D6` Drag that edge to the right by about the width of the column.
  - **Expected:** **Site** widens with the pointer.
  - **Notes:**

- [ ] `F9C9` Open the Views menu.
  - **Expected:**
    - The menu shows **Widths: Site**, with an **×**.
    - **Widths: Site** is set apart from the items around it.
    - **Widths: Site** and its **×** are easy to read.
  - **Notes:**

- [ ] `AD42` Select **Widths: Site**.
  - **Expected:** **Site** goes back to its width.
  - **Notes:**

- [ ] `9B03` Open the **Site** column menu, and select **Hide column**.
  - **Expected:** The table has no **Site** column.
  - **Notes:**

- [ ] `4D1D` Open the Views menu.
  - **Expected:**
    - The heading **Hidden** and the column names under it, **Site** among them, are easy to read.
    - They are set apart from the items around them.
  - **Notes:**

- [ ] `F734` Select **Site**.
  - **Expected:** **Site** is back in the table.
  - **Notes:**

- [ ] `E10C` Select **Timeline** beside the **People** heading.
  - **Expected:**
    - The box saying "No people on the timeline yet" is told apart from the page.
    - Its words, and the **Add all** link under them, are easy to read.
  - **Notes:**

- [ ] `7D2B` Select **Add all** under the box's words, then scroll the timeline down and across.
  - **Expected:**
    - Each row's names, diamonds and colour strip are easy to read on the dark panel.
    - A name lifted a line, with a short line to its diamond, is easy to tell from the name under it.
    - The row names on the left stay over the scrolled timeline, with nothing drawn over them.
  - **Notes:**

- [ ] `6745` Select **Table** beside the **People** heading.
  - **Expected:** The table is back.
  - **Notes:**

### DARK-03: People's Panels, Dialogs and Menus

**Account:** Superuser, `superuser@fathom.test`, the same as DARK-02.

**Preconditions:** **Dark** chosen in the Appearance menu. **People** page open from the left-hand menu.

- [ ] `EFE1` Type `Simone Jean` in the search box.
  - **Expected:** Only the row of 'Simone Jean' and its Live row show.
  - **Notes:**

- [ ] `13FF` Select the details button in the row of 'Simone Jean', not its Live row.
  - **Expected:**
    - In the **Reports to** row, the yellow dot before 'Silje Holm-Schrøder' and the green dot before 'Viktoria Holmberg' are easy to see.
    - The red **Left** box is easy to read.
    - Every label, value, link and change button in the side panel is easy to read.
  - **Notes:**

- [ ] `7D45` Select the **⋯** button just before the **×** at the side panel's top right.
  - **Expected:** The menu and each of its items are easy to read.
  - **Notes:**

- [ ] `6E59` Press Esc.
  - **Expected:**
    - The menu closes.
    - The side panel stays open.
  - **Notes:**

- [ ] `D167` Select the change button beside **Grade**.
  - **Expected:** The list of grades is easy to read.
  - **Notes:**

- [ ] `23E5` Press Esc.
  - **Expected:** The list closes.
  - **Notes:**

- [ ] `DB97` Close the side panel with the **×** at its top right.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `2D10` Clear the search box, and type `REQ-2047`.
  - **Expected:** The row's **Fill** button is easy to read.
  - **Notes:**

- [ ] `3EF0` Select **Fill**.
  - **Expected:** These are all easy to read:
    - the panel's **New person** and **Existing person** choice
    - the panel's fields
  - **Notes:**

- [ ] `010A` Type `Fictional name` in **Name**.
  - **Expected:** **Name** holds `Fictional name`.
  - **Notes:**

- [ ] `BDD9` Select **Cancel**.
  - **Expected:**
    - A dialog titled "Stop filling this planned hire?" opens.
    - Its words and buttons are easy to read.
  - **Notes:**

- [ ] `6EA5` Select **Discard**.
  - **Expected:** The panel shows the hire's details.
  - **Notes:**

- [ ] `ADF0` Clear the search box.
  - **Expected:** Every person and planned hire is listed.
  - **Notes:**

- [ ] `F11A` Select **New person**.
  - **Expected:** The side panel opens, headed **New person**.
  - **Notes:**

- [ ] `844A` Type `2027-06-30` in **End**, and press Tab.
  - **Expected:** **End** holds `2027-06-30`.
  - **Notes:**

- [ ] `899B` Select the change button beside **State**, and choose **Request to hire**.
  - **Expected:**
    - The heading reads **New planned hire**.
    - Under **State**, a grey line reads "End was cleared, since a planned hire doesn't have it."
    - The grey line is easy to read.
  - **Notes:**

- [ ] `ED36` Select the change button beside **Position**, and choose 'SDET'.
  - **Expected:** **Position** reads 'SDET'.
  - **Notes:**

- [ ] `9C4F` Type `REQ-4100` in **ID**, and press Tab.
  - **Expected:**
    - The **Name** box shows "SDET, REQ-4100" in grey.
    - The grey words are easy to read.
    - Every label, value, box and button in the panel is easy to read.
  - **Notes:**

- [ ] `FBAE` Select **Cancel**.
  - **Expected:**
    - A dialog titled "Discard the new planned hire?" opens.
    - Its words and buttons are easy to read.
  - **Notes:**

- [ ] `1A9F` Select **Discard**.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `F16F` Open the **Site** column menu, and select **Edit column…**.
  - **Expected:** The checkboxes and their labels in the dialog are easy to read.
  - **Notes:**

- [ ] `7E5B` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

- [ ] `BCAA` Open the Views menu.
  - **Expected:** Its items are easy to read.
  - **Notes:**

- [ ] `7B5A` Select **Save view…**.
  - **Expected:** The dialog and its checkbox are easy to read.
  - **Notes:**

- [ ] `A466` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

- [ ] `219B` Select **Metrics** above the table.
  - **Expected:** The Metrics panel opens on the right.
  - **Notes:**

- [ ] `D222` Set **Break down by** to **Position**.
  - **Expected:** The panel's title, count line and figures are easy to read.
  - **Notes:**

- [ ] `6F4C` Press Esc.
  - **Expected:** The Metrics panel closes.
  - **Notes:**

- [ ] `108D` Select the Export button, then **CSV file**.
  - **Expected:**
    - A dialog titled "Export Confidential and Personal data?" opens.
    - Its words, **Confidential** and **Personal** included, read clearly on its dark background.
  - **Notes:**

- [ ] `6C08` Press Esc.
  - **Expected:** The dialog closes, and nothing is exported.
  - **Notes:**

### DARK-04: The Org Chart

**Account:** Superuser, `superuser@fathom.test`, the same as DARK-03.

**Preconditions:** **Dark** chosen in the Appearance menu. **Org chart** page open from the left-hand menu, with **Reporting teams** chosen in the teams switch.

- [ ] `5A9E` Look at the date row and the timeline above the chart.
  - **Expected:**
    - The date row is easy to read.
    - The timeline's month labels overlap neither each other nor the chart.
  - **Notes:**

- [ ] `53B9` Type `Simone` in the finder.
  - **Expected:** 'Simone Jean' is in the finder's list.
  - **Notes:**

- [ ] `38CD` Choose 'Simone Jean' in the finder's list.
  - **Expected:**
    - Her faintly yellow card is easy to tell apart from the untinted cards.
    - Every word on it is easy to read.
  - **Notes:**

- [ ] `E0F5` Select the name 'Simone Jean' on that card.
  - **Expected:**
    - Her details open beside the chart.
    - Every label, value, link, mark and change button in them is easy to read.
  - **Notes:**

- [ ] `272D` Select the **×** at the top right of the details.
  - **Expected:** The details close.
  - **Notes:**

- [ ] `55E6` Look at the cards under the card for 'Viktoria Holmberg', which reads **Hide 3 reports**.
  - **Expected:**
    - The faded light green card of 'Simone Jean', with a dashed edge, is easy to tell apart from the untinted cards.
    - The dashed line to her card is easy to see.
    - Every word on the card for '우아현' is easy to read.
  - **Notes:**

- [ ] `24A5` On the card for 'Lorenza Thiel', select **Show 8 reports**.
  - **Expected:** Her eight reports' cards show under her.
  - **Notes:**

- [ ] `FFC5` On the card for 'Atmananda Ganaka', select **Show 9 reports**.
  - **Expected:**
    - The team bands, dots and lines are teal and grape.
    - Each is easy to tell apart from the card behind it.
  - **Notes:**

- [ ] `52FF` Type `Engineering Manager, TBD` in the finder.
  - **Expected:** The finder's list offers one planned hire, "Engineering Manager, TBD-" and a number.
  - **Notes:**

- [ ] `9C06` Choose that planned hire in the finder's list.
  - **Expected:** The dashed edges and the grey boxes of the planned hires' cards are easy to see on the dark cards.
  - **Notes:**

- [ ] `2A6B` Choose **Feature teams** in the teams switch.
  - **Expected:** The bands, team names and positions are all easy to read on the dark cards.
  - **Notes:**

- [ ] `9A5C` Select the Feature teams button, then 'Payments core'.
  - **Expected:** The team panel's labels, values and change buttons are easy to read.
  - **Notes:**

- [ ] `A3B2` Select the change button in the **Feature lead** row.
  - **Expected:** **None** and the line under it are easy to see.
  - **Notes:**

- [ ] `F744` Point at the first person after the line.
  - **Expected:**
    - The person pointed at is on a dark grey background.
    - Their name and the line under it are easy to read.
  - **Notes:**

- [ ] `884A` Press Esc.
  - **Expected:** The list closes.
  - **Notes:**

- [ ] `87C9` Close the team panel with the **×** at its top right.
  - **Expected:** The panel closes, and nothing is changed.
  - **Notes:**

### DARK-05: Capacity's Feature Teams

**Account:** Superuser, `superuser@fathom.test`, the same as DARK-04.

**Preconditions:** **Dark** chosen in the Appearance menu. **Capacity** page open from the left-hand menu, with the **Feature teams** tab chosen.

- [ ] `B608` Select **Manager** in the Group by menu.
  - **Expected:** **Group by: Manager** shows.
  - **Notes:**

- [ ] `7B1E` Look at the table.
  - **Expected:** The team names, headings, group names and shaded cells are easy to read.
  - **Notes:**

- [ ] `F473` Type `Priscille Adam` in the search box.
  - **Expected:**
    - Her row's tint is easy to make out.
    - In the current month's column, the dot before her struck-through 'Mobile apps' is easy to see.
    - Every team name is easy to read.
  - **Notes:**

- [ ] `AC5E` Clear the search box.
  - **Expected:** Every person is listed.
  - **Notes:**

### DARK-06: The Plan Pages

**Account:** Superuser, `superuser@fathom.test`, the same as DARK-05.

**Preconditions:** **Dark** chosen in the Appearance menu.

- [ ] `6FDC` Select the **Overview** page in the left-hand menu.
  - **Expected:**
    - The greeting, and the dimmed line under it starting "Acting as", are easy to read.
    - The headings, such as **Plan** and **People**, stand apart from the jobs under them.
    - Every job's name, its link and its **Help** link are easy to read.
  - **Notes:**

- [ ] `07AE` Select the name of the first job under **Plan**.
  - **Expected:**
    - Its tasks show under it.
    - Every task's name, link and **Help** link is easy to read.
  - **Notes:**

- [ ] `EDE6` Select the **Features** page in the left-hand menu.
  - **Expected:**
    - Every word is easy to read.
    - The numbers in **Effort** are easy to read.
  - **Notes:**

- [ ] `A7F1` Select **Group by** above the table, then **Cycle**.
  - **Expected:**
    - The group headings are clearly set apart from the rows.
    - Each line between rows, above and below the group headings too, is one thin line running straight across the whole table.
  - **Notes:**

- [ ] `619B` Find the row 'Offline Sync', and look at its **Projects** and **Proposals** cells.
  - **Expected:**
    - The grey IDs are easy to read.
    - They are clearly lighter than the names.
  - **Notes:**

- [ ] `DC94` Point at the **Projects** cell of 'Offline Sync'.
  - **Expected:** The tip is easy to read.
  - **Notes:**

- [ ] `2FBD` Open the column menu of **Effort**.
  - **Expected:** The column menu is easy to read.
  - **Notes:**

- [ ] `4E40` Press Esc.
  - **Expected:** The column menu closes.
  - **Notes:**

- [ ] `3BDB` Select **Show details** in the **⋯** menu of 'Offline Sync'.
  - **Expected:**
    - The section headings are easy to read.
    - They stand apart from the rows under them.
  - **Notes:**

- [ ] `81D1` Point at the key under the side panel's title, such as **#FEATURE-** and a number.
  - **Expected:** The key and the thin outline around it are easy to see.
  - **Notes:**

- [ ] `30A0` Select the key.
  - **Expected:** The menu, with **Copy link** and **Copy key**, is easy to read.
  - **Notes:**

- [ ] `66CE` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `7F4B` Look at the **Discussion** row, the last under **Details**.
  - **Expected:** Its "5 messages", semibold in the link colour, is easy to read.
  - **Notes:**

- [ ] `4D2A` Select the **Discussion** row.
  - **Expected:**
    - The Discussion panel opens under the side panel.
    - Its authors, times and words are easy to read.
    - The bold "Ask." and the bullet list under it are easy to read.
  - **Notes:**

- [ ] `E61C` Select **Add message** at the bottom of the Discussion panel.
  - **Expected:** The editor, its toolbar, **Cancel** and **Post** are easy to read.
  - **Notes:**

- [ ] `968B` Type `Dark check`.
  - **Expected:** "Dark check" is easy to read in the editor.
  - **Notes:**

- [ ] `55D4` Select **Post**.
  - **Expected:** "Dark check" is the last message, with a **⋯** at its right, easy to see.
  - **Notes:**

- [ ] `B00D` Select the **⋯** of "Dark check".
  - **Expected:** A dark menu opens, **Edit message** easy to read and **Delete message…** in red, easy to read.
  - **Notes:**

- [ ] `CC6F` Select **Edit message**.
  - **Expected:** The editor holding "Dark check", its toolbar, **Cancel** and **Save** are easy to read in the message's place.
  - **Notes:**

- [ ] `FA2B` Select **Cancel**.
  - **Expected:** The message reads "Dark check" again.
  - **Notes:**

- [ ] `B2D5` Select the **⋯** of "Dark check".
  - **Expected:** The menu opens.
  - **Notes:**

- [ ] `9F1E` Select **Delete message…**.
  - **Expected:** A dark dialog asks "Delete the message?", its words easy to read and **Delete** in red.
  - **Notes:**

- [ ] `C5F7` Select **Delete**.
  - **Expected:**
    - "Message deleted", dimmed and in italics, is easy to read.
    - The notification and its **Undo** are easy to read.
  - **Notes:**

- [ ] `9C3D` Select **×** at the top right of the Discussion panel.
  - **Expected:** The Discussion panel closes.
  - **Notes:**

- [ ] `AFE9` Close the side panel with the **×** at its top right.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `C7D7` Select **New feature**.
  - **Expected:** The **New feature** panel opens beside the table.
  - **Notes:**

- [ ] `56C3` Select the open button in the **Notes** row.
  - **Expected:**
    - A second panel opens, titled "Notes for New feature".
    - Both panels are easy to read.
  - **Notes:**

- [ ] `0EB1` Close the **Notes for New feature** panel with the **×** at its top right.
  - **Expected:** The **Notes for New feature** panel closes.
  - **Notes:**

- [ ] `D5C3` Select **Cancel** in the **New feature** panel.
  - **Expected:** The panel closes.
  - **Notes:**

- [ ] `D381` Select **Board** beside the **Features** heading.
  - **Expected:**
    - The column headings and the cards are easy to read.
    - This month's red underline along its heading, and the strip's red underline, are clear against the dark page.
    - The **No date** column's shade is clear, and its cards stand out from it.
    - The blocks after **Size**, from dark to light, and the bars after **Risk**, green to red, are clear.
    - The red "Not staffed" on 'Scheduler API' is easy to read.
  - **Notes:**

- [ ] `6B2D` Select **Columns: Months**, then **Platform** under **A schedule's cycles**.
  - **Expected:** The column headings' release boxes are easy to read.
  - **Notes:**

- [ ] `C673` Point at the card of 'Offline Sync'.
  - **Expected:**
    - The grey key under its name is easy to read.
    - The **⋯** at its top right is easy to see.
  - **Notes:**

- [ ] `0BD3` Select the **⋯** on the card of 'Offline Sync'.
  - **Expected:** The menu, titled **Offline Sync**, is easy to read.
  - **Notes:**

- [ ] `AD25` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `2514` Select **Table** beside the **Features** heading.
  - **Expected:** The table of features shows.
  - **Notes:**

- [ ] `8F24` Select the **Activities** page in the left-hand menu.
  - **Expected:** The text and marks in the table are easy to read.
  - **Notes:**

- [ ] `E59B` Select **Show details** in the **⋯** menu of 'Data migration'.
  - **Expected:**
    - The text and marks in the side panel are easy to read.
    - The link 'Crane Control' under **Project** is easy to read.
  - **Notes:**

- [ ] `3C5E` Close the side panel with the **×** at its top right.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `37DA` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The tabs **Projects**, **Proposals**, **Customers** and **Milestones** are easy to read, and the chosen **Projects** tab stands out.
  - **Notes:**

- [ ] `9D69` Select **Show details** in the **⋯** menu of 'Crane Control'.
  - **Expected:**
    - The text and marks in the side panel are easy to read.
    - Under **Activities**, the names of its activities, such as 'Data migration', and **Add activity** are easy to read.
  - **Notes:**

- [ ] `7CCD` Select **Add activity** under **Activities** in the side panel.
  - **Expected:**
    - A **New activity** form opens under the details, with 'Crane Control' chosen in **Project**.
    - Both panels, and every label, box and button in the form, are easy to read.
  - **Notes:**

- [ ] `84C5` Select **Cancel** in the **New activity** form.
  - **Expected:** The form closes, and the details of 'Crane Control' stay open.
  - **Notes:**

- [ ] `B5E1` Select 'quay-layout.png' under **Papers** in the side panel.
  - **Expected:**
    - A panel titled **quay-layout.png** opens under the details, showing a drawing of a quay.
    - The line round the drawing, its title, its buttons and **Download** are easy to read.
  - **Notes:**

- [ ] `C42D` Close the 'quay-layout.png' panel with the **×** at its top right.
  - **Expected:** The panel closes, and the details of 'Crane Control' stay open.
  - **Notes:**

- [ ] `D78F` Close the side panel with the **×** at its top right.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `AFC0` Select the **Milestones** tab.
  - **Expected:** The text, the tabs and the ticked **Customer delivery** boxes are easy to read.
  - **Notes:**

- [ ] `A49F` Select the **Releases** page in the left-hand menu.
  - **Expected:**
    - The page is titled **Releases**.
    - The tabs **Releases**, **Cycles** and **Schedules** beside the heading are easy to read, and the chosen **Releases** tab stands out.
  - **Notes:**

- [ ] `89F3` Select **Quarter** among the timeline's zoom buttons.
  - **Expected:**
    - The strip's names are easy to read.
    - The tint and this quarter's underline are clear against the dark page.
  - **Notes:**

- [ ] `E480` Select the timeline's **Zoom in**, its **+** button, until it is turned off.
  - **Expected:** The turned-off **+** shows a grey box around its dim sign, as **−** beside it has a box, not only the dim sign.
  - **Notes:**

- [ ] `82FD` Select the box for the quarter after next in the strip, such as **Q2 2027**.
  - **Expected:** That quarter's box is filled blue, and its white name is easy to read.
  - **Notes:**

- [ ] `D109` Select the details button at the right of the first cell of the row for 'Harbor 2 LTS'.
  - **Expected:**
    - The panel of 'Harbor 2 LTS' opens.
    - The key under its name, its **Details** rows, the colour's square and the yellow dots are easy to read.
  - **Notes:**

- [ ] `EC95` Select the open button at the right of the **Note** row.
  - **Expected:**
    - A second panel opens beside the release's details.
    - The note's headings, bullets, checklist, red text and link are easy to read.
    - Both panels read well.
  - **Notes:**

- [ ] `FFAE` Select **New release**.
  - **Expected:** A dialog titled "New release" opens, and is easy to read.
  - **Notes:**

- [ ] `ADC9` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

- [ ] `D9A9` Select the **Cycles** tab.
  - **Expected:** The table and its **Current** column are easy to read.
  - **Notes:**

- [ ] `AAB8` Select **Year** at the top right of the timeline.
  - **Expected:** Each cycle's name is easy to read in its block, the current cycle's in bold.
  - **Notes:**

- [ ] `BC7E` Select the details button at the right of the first cell of the row whose **Schedule** reads 'Platform' and whose **Current** reads "Current".
  - **Expected:** The cycle's panel opens, and its **Details** rows are easy to read.
  - **Notes:**

- [ ] `973D` Select the **Schedules** tab.
  - **Expected:**
    - The table is easy to read.
    - On the timeline, each schedule's cycle blocks are clear against the dark page.
  - **Notes:**

- [ ] `36A8` Select the details button at the right of the first cell of the row for 'Platform'.
  - **Expected:**
    - The panel of 'Platform' opens.
    - The **Details** rows and the **Cycles** table are easy to read.
  - **Notes:**

- [ ] `01BB` Select **Earlier cycles**, followed by a count in brackets, such as **Earlier cycles (3)**, in the **Cycles** section.
  - **Expected:** The earlier cycles, in grey, are easy to read.
  - **Notes:**

- [ ] `CD9F` Select the details button at the right of the first cell of the row for 'Patches'.
  - **Expected:**
    - The panel of 'Patches' opens.
    - The yellow **Retired** box in its heading is easy to read.
  - **Notes:**

- [ ] `3F7A` Select the **⋯** button at the right of the first cell of the row for 'Patches', then **Approve draft…**.
  - **Expected:** A dialog titled "Approve 1 draft?" opens, and is easy to read.
  - **Notes:**

- [ ] `9009` Select **Approve**.
  - **Expected:**
    - A notification says "Approved 1 draft."
    - The grey **Retired** box in the heading of the side panel is easy to read.
  - **Notes:**

- [ ] `07F1` Select **Views**.
  - **Expected:** **Show retired (1)** is easy to read in the menu.
  - **Notes:**

- [ ] `0D38` Select **Show retired (1)**.
  - **Expected:** 'Patches' is listed again, and the **Retired** box after its name is easy to read.
  - **Notes:**

- [ ] `043E` Select the **⋯** button at the right of the first cell of the row for 'Patches', then **Restore**.
  - **Expected:** A notification says "Drafted restoring Patches."
  - **Notes:**

- [ ] `B6E1` In the side panel, select the pencil at the right of the **Schedule ends** row.
  - **Expected:** A dialog titled "Change when Patches ends" opens, and is easy to read.
  - **Notes:**

- [ ] `E2D5` Type the last day of next month in **Schedule ends**, such as `20261231`.
  - **Expected:** The cycles under **Last cycles** are easy to read.
  - **Notes:**

- [ ] `6A1F` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

- [ ] `C4A9` In the side panel's **Cycles** section, select the pencil in the **Duration** cell of the row marked **Current**.
  - **Expected:** The menu, with **This cycle only…** and **This and later cycles…**, is easy to read.
  - **Notes:**

- [ ] `E07D` Select **This cycle only…**.
  - **Expected:** A dialog titled "Change the length of" and the cycle's name opens, and is easy to read.
  - **Notes:**

- [ ] `1F8B` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

- [ ] `071B` Select the **⋯** button at the right of the first cell of the row for 'Patches', then **Discard draft**.
  - **Expected:** A notification says "Discarded the draft."
  - **Notes:**

- [ ] `A5EF` Select **Views**, then **Clear view**.
  - **Expected:** 'Patches' is no longer listed.
  - **Notes:**

### DARK-07: The Other Pages

**Account:** Superuser, `superuser@fathom.test`, the same as DARK-06.

**Preconditions:** **Dark** chosen in the Appearance menu.

- [ ] `D46F` Select the **Drafts** page in the left-hand menu.
  - **Expected:** The page is titled **Drafts**.
  - **Notes:**

- [ ] `75B0` Select **All drafts** beside the page's title.
  - **Expected:** **All drafts** is chosen.
  - **Notes:**

- [ ] `63F6` Type `Ophélie Roussel` in the search box.
  - **Expected:**
    - The red dot's ring before her name, in the **Record** column, is easy to see.
    - The **Reason** in her row is easy to read.
  - **Notes:**

- [ ] `4D57` Clear the search box, and type `Viktoria Holmberg`.
  - **Expected:** The yellow dot before her name is easy to see.
  - **Notes:**

- [ ] `F7EB` Select the details button at the right of her **Record** cell.
  - **Expected:**
    - The side panel opens, headed by the yellow dot and her name, each easy to see.
    - Every label and value under **Details** is easy to read.
    - **Show on People** is easy to read.
  - **Notes:**

- [ ] `102D` Close the side panel with the **×** at its top right.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `2045` Look at the tabs beside the page's title.
  - **Expected:**
    - **To decide**, **Not published** and **All drafts** are easy to read.
    - The chosen tab, **All drafts**, is easy to tell from the others.
    - The dimmed count after each is easy to read.
  - **Notes:**

- [ ] `E77B` Select **To decide** beside the page's title.
  - **Expected:** Each row starts with a tick box, easy to see.
  - **Notes:**

- [ ] `3F35` Tick the tick box of the first row.
  - **Expected:**
    - The ticked box is easy to tell from the others.
    - **Reject…** and **Approve 1 draft…**, at the right of the page's heading, are easy to read.
  - **Notes:**

- [ ] `AC4B` Select the **Lists** page in the left-hand menu.
  - **Expected:** The page is titled **Lists**.
  - **Notes:**

- [ ] `0E1F` Type `Sites` in the search box.
  - **Expected:** The row of 'Sites' and its Live row show.
  - **Notes:**

- [ ] `B984` Select the details button of 'Sites'.
  - **Expected:**
    - The red dot's ring in the slot of 'Harbourside' is easy to see.
    - The yellow dots and the light green Live row under 'Northmere Labs' are easy to see.
    - Every value in the panel is easy to read.
  - **Notes:**

- [ ] `D1A7` Select the **Capacity** page in the left-hand menu, then the **Allocations** tab.
  - **Expected:**
    - The tabs read **Feature teams** and **Allocations**, with **Allocations** chosen.
    - The tabs, the column headings and the names are easy to read.
  - **Notes:**

- [ ] `D5E4` Look at the current month's column.
  - **Expected:** In the current month's column, these are easy to read and to tell apart:
    - the feature names, and the colour squares before them
    - the percentages
    - the red, bold "Over" and "Under" lines, and the figures at their right, such as "+25%" and "−50%"
  - **Notes:**

- [ ] `8CC8` Choose **Feature team** in the Group by menu.
  - **Expected:** The rows are grouped by feature team.
  - **Notes:**

- [ ] `6D09` Scroll the table to the bottom.
  - **Expected:** The total rows, headed **Total, person-months**, and the **Organization, person-months** row at the foot are easy to read and to tell apart from the rows above them.
  - **Notes:**

- [ ] `8F6E` Choose **Allocated to** in the Group by menu.
  - **Expected:** These are easy to read and to tell apart:
    - each heading, with its name and its hours
    - the **Allocated** row that ends each group
  - **Notes:**

- [ ] `04E5` Select the **Planning settings** page in the left-hand menu.
  - **Expected:**
    - The headings and values are easy to read.
    - The labels are dimmed beside their values.
  - **Notes:**

- [ ] `9D3A` Select "Mon to Fri" beside **Working days**.
  - **Expected:** The day boxes, the tinted ones' blue and every day's name are easy to read.
  - **Notes:**

- [ ] `1C6B` Press Esc.
  - **Expected:** **Working days** reads "Mon to Fri".
  - **Notes:**

- [ ] `E58F` Select "8" beside **Hours a day**.
  - **Expected:** A field in place of "8" holds "8".
  - **Notes:**

- [ ] `A65D` Replace the value with `4`, and press Enter.
  - **Expected:**
    - The hollow yellow dot before "4" is easy to see.
    - Under it, the green dot before "8" and the "8" are easy to see.
  - **Notes:**

- [ ] `4F75` Select the **⋯** button at the right of the **Hours a day** row.
  - **Expected:** The menu headed **Planning settings**, its mark and every word in it are easy to read.
  - **Notes:**

- [ ] `D7BD` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `C75D` Run Discard the Unpublished Changes.
  - **Expected:** **Hours a day** reads "8", with no mark.
  - **Notes:**

- [ ] `EA6B` Select the **Accounts** page in the left-hand menu.
  - **Expected:** The page is titled **Accounts**.
  - **Notes:**

- [ ] `A557` Type `super` in the search box.
  - **Expected:**
    - The page has a dark ground, and every word is easy to read.
    - The **×** in the search box is easy to see.
    - The grey "This account" box after "Superuser" is easy to read.
  - **Notes:**

- [ ] `BC33` Select the details button at the right of the **Name** cell of "Superuser".
  - **Expected:**
    - The side panel opens, headed "Superuser".
    - The grey "This account" box after the heading is easy to read.
    - Every label and value under **Details** is easy to read.
    - **Edit…** and the red outline and words of **Deactivate…** are easy to read.
  - **Notes:**

- [ ] `5F62` Close the side panel with the **×** at its top right.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `F493` Select the **Roles** page in the left-hand menu.
  - **Expected:** Every word is easy to read.
  - **Notes:**

- [ ] `9C3E` Select the details button at the right of the **Role** cell of **Team Member**.
  - **Expected:**
    - The side panel's **Details**, **Held by** and **Grants** are easy to read.
    - The grid's ticks, greyed ticks and empty boxes are easy to tell apart.
  - **Notes:**

- [ ] `B71A` Select the **⋯** at the top of the side panel.
  - **Expected:** The menu and its items are easy to read.
  - **Notes:**

- [ ] `E4D0` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `5A2B` Close the side panel with the **×** at its top right.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `7A65` Select the **Application settings** page in the left-hand menu.
  - **Expected:** Every heading, label and value is easy to read.
  - **Notes:**

- [ ] `602A` Select the **Data classes** page in the left-hand menu.
  - **Expected:**
    - The page is easy to read.
    - Each class's symbol is easy to see, and centred on its word.
  - **Notes:**

- [ ] `D5B2` Select the details button at the right of the **Name** cell of **Hiring plan**.
  - **Expected:** The side panel's **Details** are easy to read.
  - **Notes:**

- [ ] `3E9C` Select the **⋯** at the top of the side panel.
  - **Expected:** The menu and its items are easy to read.
  - **Notes:**

- [ ] `A16F` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `7C40` Close the side panel with the **×** at its top right.
  - **Expected:** The side panel closes.
  - **Notes:**

- [ ] `A8E0` Select the **Change history** page in the left-hand menu.
  - **Expected:** The entries are easy to read.
  - **Notes:**

- [ ] `FB85` Select the **Access history** page in the left-hand menu.
  - **Expected:** The entries are easy to read.
  - **Notes:**

- [ ] `5985` Select the **Help pages** page under **Help** in the left-hand menu.
  - **Expected:** Every word, heading and link is easy to read.
  - **Notes:**

- [ ] `4FE2` Select **How Fathom fits together** in the list of pages.
  - **Expected:**
    - The diagram's boxes, words and arrows are easy to read.
    - Each arrow's words stand clear of the arrow.
  - **Notes:**

- [ ] `E5EF` Select **About Fathom** under **Help** in the left-hand menu.
  - **Expected:** The box that opens is easy to read.
  - **Notes:**

- [ ] `7BF4` Close the box.
  - **Expected:** The box closes.
  - **Notes:**

- [ ] `67D9` In the browser's address bar, add `/go/FEATURE-99999` after the address Fathom is open at, replacing the rest, and press Enter.
  - **Expected:** The heading "Nothing found for #FEATURE-99999" is easy to read.
  - **Notes:**

- [ ] `68BB` Select the **Accounts** page in the left-hand menu, then **New account**.
  - **Expected:**
    - A dialog titled "New account" opens.
    - Its fields, its tick boxes of roles, the words under them and its buttons are easy to read.
  - **Notes:**

- [ ] `68D1` Type `Dark Mode Tester` in **Name**.
  - **Expected:** **Name** holds `Dark Mode Tester`.
  - **Notes:**

- [ ] `33B8` Type `dark.mode@fathom.test` in **Email address**.
  - **Expected:** **Email address** holds `dark.mode@fathom.test`.
  - **Notes:**

- [ ] `4DE8` Select **Create account**.
  - **Expected:**
    - A dialog titled "Password for Dark Mode Tester" opens.
    - The line starting "This password is shown only once." is easy to read.
    - The password's box, the eye button in it, **Copy** and **Done** are easy to see.
  - **Notes:**

- [ ] `56B4` Select **Copy**.
  - **Expected:** The button reads **Copied**.
  - **Notes:**

- [ ] `501E` Select **Done**.
  - **Expected:** The dialog closes, and `Dark Mode Tester` is listed.
  - **Notes:**

- [ ] `93B0` Sign out, and sign in as `dark.mode@fathom.test`, pasting the copied password.
  - **Expected:**
    - The **Change password** page opens, dark.
    - Its heading, the line "Fathom generated this password. A new password is required to continue.", its fields and its buttons are easy to read.
  - **Notes:**

- [ ] `E74D` Select **Sign out**.
  - **Expected:** The **Sign in** page is dark.
  - **Notes:**

### DARK-08: Other Accounts' Marks and Menus

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from DARK-07. Step `1B21` signs in as another account, step `88FB` as this one again, and step `6A94` as another.

**Preconditions:** Signed out on the **Sign in** page, as DARK-07 ends; the first step signs in as this account. **Dark** chosen in the Appearance menu.

- [ ] `00B7` Sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`.
  - **Expected:** The page is dark.
  - **Notes:**

- [ ] `4A37` Select the **People** page in the left-hand menu.
  - **Expected:** The table of people shows.
  - **Notes:**

- [ ] `09ED` Type `Mariana Metz` in the search box.
  - **Expected:** The hollow yellow dot before her new **Site** is easy to see.
  - **Notes:**

- [ ] `D6E1` Select the **Lists** page in the left-hand menu, then the details button of 'Sites'.
  - **Expected:** A panel opens with 'Sites' at the top.
  - **Notes:**

- [ ] `C86D` Type `Dark Harbour` in the empty row's **Name** box and press Enter.
  - **Expected:** 'Dark Harbour' is listed, after a hollow yellow dot.
  - **Notes:**

- [ ] `8D22` Select the **People** page in the left-hand menu.
  - **Expected:** The table of people shows.
  - **Notes:**

- [ ] `2DBC` Clear the search box, and type `Mariana Metz` in it.
  - **Expected:** The row of 'Mariana Metz' shows.
  - **Notes:**

- [ ] `A4B2` Select the **Site** cell in her row, press Enter, and choose 'Dark Harbour'.
  - **Expected:** Her **Site** reads 'Dark Harbour', after a hollow yellow dot.
  - **Notes:**

- [ ] `E490` Select the **⋯** button at the end of her row, then **Publish draft…**.
  - **Expected:**
    - A dialog titled "Publish 2 changes?" opens.
    - It names "Changed Mariana Metz".
    - Under that, it reads "Also publishes the changes it goes with:", then names "Added the choice Dark Harbour in Sites".
    - Its words and buttons are easy to read.
  - **Notes:**

- [ ] `37D3` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

- [ ] `E0D1` On **People**, select the details button of 'Carmine Labadie'.
  - **Expected:** The details are dark, and their **Timeline** section at the end is easy to read.
  - **Notes:**

- [ ] `8013` Select **Show timeline**.
  - **Expected:**
    - The timeline is dark, today's line red and easy to see.
    - Its dates, changes and linked names are easy to read.
  - **Notes:**

- [ ] `2E72` Select the timeline's **×**.
  - **Expected:** The timeline closes.
  - **Notes:**

- [ ] `BF58` Select the **Drafts** page in the left-hand menu, then **Not published** beside the page's title.
  - **Expected:** The row of 'Mariana Metz' is listed, with a tick box before it.
  - **Notes:**

- [ ] `F29F` Tick the tick box of the row of 'Mariana Metz'.
  - **Expected:**
    - The ticked boxes, hers and those of the changes that go with it, are easy to tell from the others.
    - The **Discard 2 changes…** button at the right of the page's heading is easy to read.
  - **Notes:**

- [ ] `194D` Select **Discard 2 changes…** at the right of the page's heading.
  - **Expected:**
    - A dialog titled "Discard 2 changes?" opens.
    - Its words and buttons, the red **Discard** among them, are easy to read.
  - **Notes:**

- [ ] `CD99` Select **Cancel**.
  - **Expected:** The dialog closes, and nothing is discarded.
  - **Notes:**

- [ ] `32D2` Select the **People** page in the left-hand menu, clear the search box, and type `Viktoria Holmberg` in it.
  - **Expected:** Her row is in the table, beside those of people who report to her.
  - **Notes:**

- [ ] `4B78` Select her **Position** cell, press Enter, and choose 'SDET'.
  - **Expected:** Her **Position** reads 'SDET', after a hollow yellow dot.
  - **Notes:**

- [ ] `1B21` Sign out, and sign in as the Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`.
  - **Expected:** The page is dark.
  - **Notes:**

- [ ] `8C18` Select **Publish** in the top bar.
  - **Expected:** A notification starting "Published" shows, easy to read.
  - **Notes:**

- [ ] `88FB` Sign out, and sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`.
  - **Expected:** The page is dark.
  - **Notes:**

- [ ] `7315` Select **Publish** in the top bar.
  - **Expected:**
    - A dialog titled with "Publish" and how many changes opens.
    - Its words, the two sides under "Viktoria Holmberg: **Position**", their dots, and the greyed **Publish** button with the line under it, are easy to read.
  - **Notes:**

- [ ] `CCA1` Select the left side under **Position**.
  - **Expected:** The side chosen is filled in blue, its words easy to read, and **Publish** no longer greyed out.
  - **Notes:**

- [ ] `678A` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

- [ ] `6A94` Sign out, and sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:**
    - The page is dark.
    - The **Mentions (1)** card under the greeting is easy to read: **Project Manager** in bold, the start of the message dimmed, the time and **Show on Mentions**.
  - **Notes:**

- [ ] `7C3E` Select **Show on Mentions**.
  - **Expected:**
    - The **Mentions** page opens, dark, its one row easy to read.
    - 'Offline Sync', under **Where**, is in bold in the link colour.
    - **Mentions** in the left-hand menu is in bold, its **1** easy to see.
  - **Notes:**

- [ ] `B62F` Open the account menu.
  - **Expected:**
    - The role menu's ticks and role names are easy to read.
    - **Messages**, with **Oldest first** and **Newest first**, is easy to read, with a tick beside **Oldest first**.
  - **Notes:**

- [ ] `40B0` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `B688` Under **Mine** in the left-hand menu, select **New page**.
  - **Expected:** A dark dialog titled **New page** opens, its words and **Name** box easy to read.
  - **Notes:**

- [ ] `B8BB` Type `Dark notes` and press Enter.
  - **Expected:** The **Columns** step's rows, their **Type** boxes and the **Back**, **Cancel** and **Add page** buttons are easy to read.
  - **Notes:**

- [ ] `BB8E` Select **Add page**.
  - **Expected:**
    - The page opens, dark, titled **Dark notes**.
    - The violet ring before its heading, and before **Dark notes** under **Mine** in the left-hand menu, is easy to see.
  - **Notes:**

- [ ] `9C47` Select the empty row's **Name** cell, type `Fictional row`, and press Enter.
  - **Expected:** The table lists 'Fictional row'.
  - **Notes:**

- [ ] `A7D3` Select the details button of 'Fictional row'.
  - **Expected:** The details are dark, their words easy to read.
  - **Notes:**

- [ ] `5E1B` Press Esc.
  - **Expected:** The details close.
  - **Notes:**

- [ ] `B98D` Select the **⋯** at the right of the page's heading.
  - **Expected:** A dark menu opens, its items and the red **Remove page…** easy to read.
  - **Notes:**

- [ ] `F6C3` Select **Remove page…**.
  - **Expected:** A dark dialog asks "Remove the Dark notes page?", its words, **Cancel** and the red **Remove** easy to read.
  - **Notes:**

- [ ] `8AE1` Select **Cancel**.
  - **Expected:** The dialog closes, and the page is still open.
  - **Notes:**

**Afterwards:** Choose **Light** in the Appearance menu, then run Reset the Database, ending on the **Sign in** page without signing in.
