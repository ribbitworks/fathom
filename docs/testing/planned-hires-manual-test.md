---
title: "Manual Test: Planned Hires on People"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**", "packages/fixtures/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/people.md"]
last_updated: "2026-11-28"
---

# Manual Test: Planned Hires on People

## Scope

Verifies planned hires shown as rows of the People table:

- How their rows look beside people's, their names, and the **State** column.
- People who have left.
- A planned manager whom other planned hires report to.
- Adding one with the keyboard and by pasting.
- What a Feature Lead sees.
- Filling a hire from its details panel with a new or an existing person, approved on the Drafts page.
- Filling a hire on a feature team: the team and lead its person takes on, and a team's draft refusing the fill.

[Fictional Data](../design/development-setup.md#fictional-data) describes the seed data, with its planned hires.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with:

- A plain text editor, for copying rows to paste.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Engineering Director:** `engineering.director@fathom.test`
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data) and [Discard the Unpublished Changes](manual-test-basics.md#discard-the-unpublished-changes). Restore the Seed Data also removes anyone added by filling a seeded hire.

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Publish button, searching for text and the ⋯ menu. This test adds:

- **Hire rows:** the rows at the bottom of the People table whose **ID** is a requisition, such as 'REQ-2042', or starts with "TBD-".
- **Fill button:** the button reading **Fill** at the right of an approved hire row's **Name** cell.

## Test Cases

Run the test cases in the order they are listed. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### HIRE-01: Hire Rows Sit Under the People and Read Well

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `0DE2` Read the column headers from left to right.
  - **Expected:**
    - **Name**, **ID**, **Position** and **Has reports** come first, in that order.
    - **State** comes after the added columns, just before **Start**.
    - **End** comes after **Start**.
    - There is no **Kind** column.
  - **Notes:**

- [ ] `FF79` Scroll to the bottom of the table.
  - **Expected:**
    - The hire rows come after every person.
    - One empty row follows them.
    - The empty row's cells are all blank.
  - **Notes:**

- [ ] `383C` Read the **Name** cells of the hire rows 'REQ-2042' and 'REQ-2047', then of 'Backend engineer 1', 'Backend engineer 2' and 'Payments tester'.
  - **Expected:**
    - "SDET, REQ-2042" and "Software Engineer, REQ-2047", in grey italics.
    - 'Backend engineer 1', 'Backend engineer 2' and 'Payments tester' in the usual colour.
  - **Notes:**

- [ ] `D2C9` Read the **Start**, **End** and **Reporting since** cells of the row for 'Payments tester', and the **Start** cell of a person.
  - **Expected:**
    - The **Start** cell of 'Payments tester' holds a day, such as "Feb 1, 2027", followed by a small grey **Expected** box.
    - Its **End** and **Reporting since** cells are blank.
    - The person's **Start** cell has no **Expected** box.
  - **Notes:**

### HIRE-03: Hiring States and People's States Are Filtered Together

Covered by [HIRE-10](#hire-10-a-person-who-has-left-shows-left).

### HIRE-04: A Planned Hire Is Added With the Keyboard Alone

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as HIRE-01.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, then **Clear view** selected in the **Views** menu above the table.

- [ ] `A03C` Select the **Name** cell of the empty row at the bottom of the table.
  - **Expected:** The empty row's **Name** cell is selected.
  - **Notes:**

- [ ] `F913` Using only the keyboard, move to the row's **State** cell.
  - **Expected:** The row's **State** cell is selected.
  - **Notes:**

- [ ] `E8B6` Press Enter, choose **Request to hire**, and press Enter.
  - **Expected:**
    - The row's **State** cell reads "Request to hire".
    - Its other cells are blank.
  - **Notes:**

- [ ] `7CDA` Using only the keyboard, move to the row's **Position** cell.
  - **Expected:** The row's **Position** cell is selected.
  - **Notes:**

- [ ] `857C` Press Enter, choose 'SDET', and press Enter.
  - **Expected:**
    - The row is added with an ID starting with "TBD-".
    - Its **Name** reads "SDET, TBD-" followed by the number in its ID, in grey italics.
    - The row has a hollow yellow dot in its slot.
  - **Notes:**

### HIRE-05: Planned Hires Are Pasted From a Text Editor

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as HIRE-04.

**Preconditions:** Signed in with this account. **People** page open. In the text editor, two lines, typed with the Tab key where shown:

- First line: `Fictional pasted hire`, Tab, `REQ-3001`, Tab, `SDET`, Tab, `Request to hire`.
- Second line: Tab, `REQ-3002`, Tab, `Software Engineer`, Tab, `Request to hire`.

- [ ] `470C` In the text editor, select both lines and copy them.
  - **Expected:** Both lines are highlighted in the text editor.
  - **Notes:**

- [ ] `19B3` Select the **Name** cell of the empty row at the bottom of the table.
  - **Expected:** The empty row's **Name** cell is selected.
  - **Notes:**

- [ ] `4EA4` Paste.
  - **Expected:** Two hire rows are added:
    - `Fictional pasted hire`, with ID `REQ-3001`
    - "Software Engineer, REQ-3002", in grey italics
    - Each reads "Request to hire" in **State**
    - Each has a hollow yellow dot in its slot
  - **Notes:**

**Afterwards:** Run Discard the Unpublished Changes.

### HIRE-06: A Planned Hire Is Added, Approved, and Seen by a Feature Lead

Covered by [HIRE-13](#hire-13-a-planned-hire-is-filled-with-a-new-person) and [HIRE-07](#hire-07-a-feature-lead-sees-placeholders-only).

### HIRE-10: A Person Who Has Left Shows Left

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as HIRE-05.

**Preconditions:** Signed in with this account. **People** page open.

- [ ] `AAC4` Select the **State** header, then **Filter…**.
  - **Expected:**
    - **Request to hire**, **Approved to hire**, **Hired** and **Left** are listed together, followed by **Empty** and **Not empty**.
    - There is no **Retired** heading.
  - **Notes:**

- [ ] `2EAE` Tick **Left** only.
  - **Expected:** **Left** is the only choice ticked.
  - **Notes:**

- [ ] `F1B2` Press Esc.
  - **Expected:**
    - Only people are shown, with no hire rows.
    - 'Viktoria Holmberg' is among them.
    - Every **State** cell reads "Left".
    - Every **End** cell holds a date that has passed.
  - **Notes:**

**Afterwards:** Open the **Views** menu above the table, and select **Clear view**.

### HIRE-07: A Feature Lead Sees Placeholders Only

**Account:** Feature Lead, `feature.lead@fathom.test`, changed from HIRE-10.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `CC22` Select the **State** header, then **Filter…**.
  - **Expected:** The choices include **Request to hire** and **Approved to hire**.
  - **Notes:**

- [ ] `4D21` Tick **Request to hire**.
  - **Expected:** **Request to hire** is ticked.
  - **Notes:**

- [ ] `A3AF` Tick **Approved to hire**.
  - **Expected:** **Approved to hire** is ticked.
  - **Notes:**

- [ ] `32FF` Press Esc.
  - **Expected:**
    - Only hire rows are shown.
    - None has a dot.
    - 'REQ-2036' is among them.
    - The **Start** cell of 'REQ-2036' reads a month and year, such as "Mar 2027", followed by a small grey **Expected** box.
    - 'REQ-2050' is not among them.
  - **Notes:**

- [ ] `A133` Read the **Name** cells of 'Backend engineer 1' and 'REQ-2042', and the **Site** cell of 'Backend engineer 1'.
  - **Expected:**
    - 'Backend engineer 1' in the usual colour.
    - "SDET, REQ-2042" in grey italics.
    - The **Site** cell reads 'Kestrel Bay'.
  - **Notes:**

- [ ] `56BE` Select **Clear all** above the table.
  - **Expected:** Every row is shown again.
  - **Notes:**

- [ ] `610D` Select **Metrics** above the table.
  - **Expected:** **Break down by** is shown.
  - **Notes:**

- [ ] `FCA6` Choose **Start** in **Break down by**.
  - **Expected:**
    - A row for each month a hire is expected, such as "Jan 2027", in month order.
    - A **No date** row counting the people.
  - **Notes:**

### HIRE-11: A View of Planned Hires Alone Is Saved and Applied

Covered by [HIRE-07](#hire-07-a-feature-lead-sees-placeholders-only).

### HIRE-12: Planned Hires Report to a Planned Manager

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from HIRE-07.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, then **Clear view** selected in the **Views** menu above the table.

- [ ] `312D` Search for `Engineering Manager TBD`.
  - **Expected:**
    - Three rows are shown:
      - the planned Engineering Manager, whose **Name** reads "Engineering Manager, TBD-" and a number, in grey italics
      - 'Platform engineer'
      - "SDET, TBD-" and another number
    - The planned Engineering Manager's **Has reports** cell shows a checked box.
  - **Notes:**

- [ ] `71B8` Search for `Platform engineer TBD`.
  - **Expected:**
    - One row is shown.
    - Its **Name** reads 'Platform engineer'.
    - Its **Reports to** and **Reporting team** both read "Engineering Manager, TBD-" and the same number.
  - **Notes:**

### HIRE-13: A Planned Hire Is Filled With a New Person

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as HIRE-12. Step `6F7D` signs in as another account.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `8EC5` Search for `Backend engineer 2`, and look at the **Name** cell of the row for 'Backend engineer 2'.
  - **Expected:**
    - A **Fill** button sits at the right of the cell.
    - 'Backend engineer 2' is still readable beside it.
  - **Notes:**

- [ ] `0DD1` Select **Fill**.
  - **Expected:**
    - The panel beside the table is headed 'Backend engineer 2'.
    - Under **Fill this planned hire**, **New person** is selected next to **Existing person**.
    - The fields are **Name**, **ID**, **Position**, **Start** and **Reports to**.
    - **Position** reads 'Software Engineer'.
    - **Position** has no change button.
    - **Start** holds the date in the row's **Start** cell, visible beside the panel.
    - **Reports to** holds the name in the row's **Reports to** cell.
  - **Notes:**

- [ ] `B707` Type `Fictional new starter` in **Name**.
  - **Expected:** **Name** holds `Fictional new starter`.
  - **Notes:**

- [ ] `ECCC` Type `EMP-9001` in **ID**.
  - **Expected:** **ID** holds `EMP-9001`.
  - **Notes:**

- [ ] `0EC8` Select **Fill** at the foot of the panel.
  - **Expected:**
    - The form closes.
    - The panel is headed `Fictional new starter`.
    - A hollow yellow dot is before the heading.
    - The 'Backend engineer 2' row no longer has a **Fill** button.
    - The 'Backend engineer 2' row has a hollow yellow dot in its slot.
  - **Notes:**

- [ ] `B81E` Select the Publish button.
  - **Expected:** A notification says "Published 2 changes."
  - **Notes:**

- [ ] `6F7D` Sign in as the Engineering Director, `engineering.director@fathom.test`, changing account.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `1F65` Select the **Drafts** page in the left-hand menu.
  - **Expected:** The **Drafts** page opens, with **To decide** chosen beside the page's title.
  - **Notes:**

- [ ] `83A3` Search for `Backend engineer 2`.
  - **Expected:** A row's **Record** reads 'Backend engineer 2'.
  - **Notes:**

- [ ] `D979` Tick the tick box of the row of 'Backend engineer 2'.
  - **Expected:**
    - The row's tick box is ticked.
    - At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `1BCB` Select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:**
    - A dialog titled "Approve 2 drafts?" opens.
    - It reads "Also approves the drafts these depend on:", and names `Fictional new starter` under it.
  - **Notes:**

- [ ] `36EF` In the dialog, select **Approve**.
  - **Expected:**
    - The dialog closes.
    - A notification says "Approved 2 drafts."
  - **Notes:**

- [ ] `639B` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `298C` Search for `Fictional new starter`.
  - **Expected:** One row:
    - No dot.
    - 'Software Engineer' in **Position**.
    - A name in **Reports to**.
    - 'Ashgrove' in **Site**.
  - **Notes:**

### HIRE-14: A Planned Hire Is Filled With Someone Already in Fathom

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from HIRE-13.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `13FE` Search for `REQ-2042`.
  - **Expected:**
    - The "SDET, REQ-2042" row is shown.
    - It has a **Fill** button.
  - **Notes:**

- [ ] `53D7` Select the row's **Fill** button.
  - **Expected:** Under **Fill this planned hire**, **New person** is selected next to **Existing person**.
  - **Notes:**

- [ ] `111D` In the panel, select **Existing person**.
  - **Expected:**
    - The **Person** row is empty.
    - A change button is at its right.
    - **Position** reads the planned hire's position.
    - **Position** has no change button.
  - **Notes:**

- [ ] `5EC6` Select the change button.
  - **Expected:**
    - A list opens.
    - Each entry shows a name, an ID in brackets, and a position.
    - The entries are in name order.
    - No planned hires are listed.
    - The panel stays the same width as the list opens.
  - **Notes:**

- [ ] `70EB` Without typing, select the first person in the list. If no **Reporting since** row then shows, select the change button and choose the next person in the list.
  - **Expected:**
    - The panel stays the same width as the list closes.
    - The **Person** row shows the person chosen.
    - **Position** still reads the planned hire's position.
    - **Reports to** reads the name in the row's **Reports to** cell in the table.
    - **Reporting since** holds today's date.
  - **Notes:**

- [ ] `FC42` Select **Fill** at the foot of the panel.
  - **Expected:**
    - The form closes.
    - The panel is headed with the person chosen in Step `70EB`.
    - Its **Reports to** row reads the name the **Reports to** row showed in Step `70EB`.
    - A hollow yellow dot is before the **Reports to** row.
    - Its **Position** row reads the planned hire's position.
    - A hollow yellow dot is before the **Position** row.
  - **Notes:**

### HIRE-15: Filling a Planned Manager Moves Its Planned Hires

Proved by automated tests in `apps/server/src/fills-filling.test.ts` and `apps/web/src/hire-fill-form.test.tsx`.

### HIRE-16: The Fill Form Reads Well, and Leaving It Asks First

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as HIRE-14.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `DB8B` Search for `REQ-2047`, and look at the row.
  - **Expected:** The row's **Fill** button is easy to read.
  - **Notes:**

- [ ] `145E` Select **Fill**.
  - **Expected:** These are all easy to read:
    - the panel's **New person** and **Existing person** choice
    - the panel's fields
  - **Notes:**

- [ ] `746A` Type `Fictional name` in **Name**.
  - **Expected:** **Name** holds `Fictional name`.
  - **Notes:**

- [ ] `60D4` Select **Cancel**.
  - **Expected:**
    - A dialog titled "Stop filling this planned hire?" opens.
    - It offers **Keep filling** and **Discard**.
  - **Notes:**

- [ ] `5A61` Select **Discard**.
  - **Expected:**
    - The panel shows the hire's details.
    - A **Fill** button is under its heading.
    - Focus is on the **Fill** button.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### HIRE-17: The Fill Form Names the Feature Team the Hire's Person Joins

Covered by [HIRE-19](#hire-19-filling-a-hire-on-a-feature-team-puts-its-person-on-the-team) `631F`; the day following the start date entered is proved by `apps/web/src/hire-fill-form-teams.test.tsx` and `apps/web/e2e/fill-hire-teams.test.ts`.

### HIRE-18: A Fill Is Refused While a Draft Changes the Hire's Feature Team

Covered by the UI test `apps/web/e2e/fill-hire-teams.test.ts`.

### HIRE-19: Filling a Hire on a Feature Team Puts Its Person on the Team

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as HIRE-16. Step `B722` signs in as another account.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `06B4` Search for `REQ-2053`.
  - **Expected:** One row shows, 'Data engineer'.
  - **Notes:**

- [ ] `631F` Select the **Fill** button in its **Name** cell.
  - **Expected:**
    - After the form's fields, a **Feature teams** row reads a small square in the team's colour, then 'Field tools', with no day after it.
    - There is no **Leads** row.
  - **Notes:**

- [ ] `F359` Type `Fictional joiner` in **Name**.
  - **Expected:** **Name** holds `Fictional joiner`.
  - **Notes:**

- [ ] `484F` Type `EMP-9003` in **ID**.
  - **Expected:** **ID** holds `EMP-9003`.
  - **Notes:**

- [ ] `623D` Clear **Start**, and type the first day of the month two months after the current one, as digits alone, such as `20270101` on a seed restored on 26 November 2026. Write down the date it shows.
  - **Expected:**
    - **Start** shows the date typed.
    - **Feature teams** reads a small square in the team's colour, 'Field tools', then, in grey, "from" and the date typed.
  - **Notes:**

- [ ] `81F0` Select **Fill** at the foot of the panel.
  - **Expected:**
    - The form closes.
    - The panel is headed `Fictional joiner`, after a hollow yellow dot.
  - **Notes:**

- [ ] `F7E2` Select the Publish button.
  - **Expected:** A notification says "Published" followed by the number of changes.
  - **Notes:**

- [ ] `B722` Sign in as the Engineering Director, `engineering.director@fathom.test`, changing account.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `BCA5` Select the **Drafts** page in the left-hand menu.
  - **Expected:** The **Drafts** page opens, with **To decide** chosen beside the page's title.
  - **Notes:**

- [ ] `E113` Type `Data engineer` in the search box.
  - **Expected:**
    - A row's **Record** reads 'Data engineer'.
    - Its **What changes** reads "Filled by filled in: `Fictional joiner`; `Fictional joiner` joins 'Field tools'".
  - **Notes:**

- [ ] `2E99` Tick the tick box of the row of 'Data engineer'.
  - **Expected:** **Approve 1 draft…** shows at the right of the page's heading.
  - **Notes:**

- [ ] `66B7` Select **Approve 1 draft…**, then **Approve** in the dialog.
  - **Expected:** A notification says the drafts were approved.
  - **Notes:**

- [ ] `836E` Select the **Org chart** page in the left-hand menu, and choose **Feature teams** in the teams switch.
  - **Expected:** The chart shows the feature teams.
  - **Notes:**

- [ ] `C961` Select the Feature teams button, then 'Field tools'.
  - **Expected:**
    - The team panel opens, titled 'Field tools'.
    - **Members** lists neither `Fictional joiner` nor 'Data engineer'.
    - **Planned hires** lists 'Data engineer', then "#HIRE-" and a number.
    - Under it, in small grey text: "Filled by Fictional joiner, starts" and the date written down at `623D`.
  - **Notes:**

- [ ] `9E71` Type `Data engineer` in the finder, and select the one planned hire it offers.
  - **Expected:**
    - The chart centres on a card with a grey dashed edge, under the card that names 'Field tools'.
    - It reads 'Data engineer', then 'Software Engineer'.
    - Under them, a grey box reads "Filled by Fictional joiner, starts" and the date written down at `623D`.
    - Where the box takes two lines, "starts" and the date are together on the second.
    - Nothing on the card overlaps the card under it.
  - **Notes:**

- [ ] `3C70` Clear the **Date** box, and type the date written down at `623D`, as digits alone.
  - **Expected:**
    - **Members** lists `Fictional joiner`.
    - The team panel has no **Planned hires** row.
  - **Notes:**

**Afterwards:** Select **Today**.

### HIRE-20: Filling a Planned Hire That Leads a Feature Team Passes the Lead

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from HIRE-19. Step `E540` signs in as another account.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `98AF` Search for `Engineering Manager TBD`.
  - **Expected:** A row's **Name** reads "Engineering Manager, TBD-" and a number, with **State** "Request to hire".
  - **Notes:**

- [ ] `F1D6` Select that row's **State** cell, press Enter, choose **Approved to hire**, and press Enter.
  - **Expected:** A **Fill** button shows in that row's **Name** cell.
  - **Notes:**

- [ ] `0A6E` Select **Fill**.
  - **Expected:**
    - **Feature teams** reads a small square in the team's colour, 'Field tools', then, in grey, "from" and the first day of the month three months after the current one.
    - **Leads** reads the same.
  - **Notes:**

- [ ] `607C` Type `Fictional team lead` in **Name**.
  - **Expected:** **Name** holds `Fictional team lead`.
  - **Notes:**

- [ ] `AA20` Type `EMP-9004` in **ID**.
  - **Expected:** **ID** holds `EMP-9004`.
  - **Notes:**

- [ ] `CAFD` Select the change button beside **Grade**, and choose 'P1'.
  - **Expected:** **Grade** reads 'P1'.
  - **Notes:**

- [ ] `7EF5` Select **Fill** at the foot of the panel.
  - **Expected:** The form closes, and the panel is headed `Fictional team lead`.
  - **Notes:**

- [ ] `A7F5` Select the Publish button.
  - **Expected:** A notification says "Published" followed by the number of changes.
  - **Notes:**

- [ ] `E540` Sign in as the Engineering Director, `engineering.director@fathom.test`, changing account.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `E568` Select the **Drafts** page in the left-hand menu.
  - **Expected:** The **Drafts** page opens, with **To decide** chosen beside the page's title.
  - **Notes:**

- [ ] `F014` Type `Engineering Manager TBD` in the search box.
  - **Expected:** The **What changes** of the row whose **Record** reads "Engineering Manager, TBD-" and a number ends "`Fictional team lead` joins 'Field tools'; `Fictional team lead` leads 'Field tools'".
  - **Notes:**

- [ ] `F929` Tick the tick box of that row.
  - **Expected:** **Approve** followed by a number of drafts shows at the right of the page's heading.
  - **Notes:**

- [ ] `E391` Select that **Approve** button, then **Approve** in the dialog.
  - **Expected:** A notification says the drafts were approved.
  - **Notes:**

- [ ] `825E` Select the **Org chart** page in the left-hand menu, and choose **Feature teams** in the teams switch.
  - **Expected:** The chart shows the feature teams.
  - **Notes:**

- [ ] `ED02` Clear the **Date** box, and type the first day of the month three months after the current one, as digits alone, such as `20270201` on a seed restored on 26 November 2026.
  - **Expected:** The card that names 'Field tools' reads `Fictional team lead`.
  - **Notes:**

**Afterwards:** Select **Today**, then run Restore the Seed Data.
