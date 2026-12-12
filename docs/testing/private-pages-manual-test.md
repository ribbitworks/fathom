---
title: "Manual Test: Private Pages"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/mine-section.tsx", "apps/web/src/sidebar-group.tsx", "apps/web/src/new-page-dialog.tsx", "apps/web/src/private-page.tsx", "apps/web/src/private-table.ts", "apps/web/src/private-row-panel.tsx", "apps/web/src/private-row-actions.ts", "apps/web/src/private-columns.ts"]
dependencies: ["docs/standards/testing.md", "docs/design/pages/mine.md", "docs/help/private-pages.md"]
last_updated: "2026-12-12"
---

# Manual Test: Private Pages

## Scope

Verifies how a person's own pages under **Mine** look and work:

- **Mine** in the left-hand menu, open and collapsed, with the violet ring before each page, and folding it, kept after a reload.
- Making a page with **New page**, in two steps, from the keyboard.
- Typing rows in a page's table like a spreadsheet, undoing a change, and removing a row with **Undo**.
- That another account doesn't see **Mine**.
- That a row's link, copied from its menu, opens its details for its maker.
- Removing a column, asking first and offering **Undo** after.
- Adding a column with **New column**.
- Renaming a page from its **⋯**, and removing it, asking first and offering **Undo** after.
- Saving a view of a page, which the page opens on.
- Moving pages under **Mine**, by dragging, from the keyboard and from a page's **⋯**, with **Undo**.
- Calculated columns on a page, working out from its own columns.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with:

- A second browser, or a private window, for signing in as a second account while the first stays signed in.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Feature Lead:** `feature.lead@fathom.test`
- **Engineering Manager:** `engineering.manager@fathom.test`
- **Team Member:** `team.member@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Violet ring:** the small hollow violet circle before a private page's name.
- **Main window:** the browser window the test starts in.
- **Second window:** the second browser or private window.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Recording Results](manual-test-basics.md#recording-results) sets out.

### PRIV-01: Mine Comes After People in the Left-Hand Menu

**Account:** Feature Lead, `feature.lead@fathom.test`, the first account of this test.

**Preconditions:** Restore the Seed Data has just run, and the left-hand menu is not collapsed.

- [ ] `07FD` Sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:**
    - The left-hand menu has a section headed **Mine**, before **History**.
    - Under **Mine**, the only item is **New page**, after a **+**.
  - **Notes:**

- [ ] `F7AB` Select the **Mine** heading.
  - **Expected:**
    - **New page** is gone from under **Mine**.
    - The chevron after **Mine** points right.
  - **Notes:**

- [ ] `3F26` Reload the page.
  - **Expected:** **Mine** is still folded, with nothing under it.
  - **Notes:**

- [ ] `717C` Select the **Mine** heading.
  - **Expected:** **New page** shows under **Mine** again, and the chevron points down.
  - **Notes:**

### PRIV-02: New Page Makes a Page in Two Steps, from the Keyboard

**Account:** Feature Lead, `feature.lead@fathom.test`, as PRIV-01 ends.

**Preconditions:** Any page open.

- [ ] `0A68` Under **Mine**, select **New page**.
  - **Expected:**
    - A dialog titled **New page** opens.
    - The **Name** box has focus.
  - **Notes:**

- [ ] `149E` Press Enter.
  - **Expected:**
    - "Name needed" shows in red under **Name**.
    - The **Name** box keeps focus.
  - **Notes:**

- [ ] `181B` Type `Follow-ups` and press Enter.
  - **Expected:**
    - A table with the headings **Name** and **Type**.
    - Its first row reads `Name` and **Text**, with no **×** at its end.
    - Under it, an empty row with **Text**, whose name box has focus.
  - **Notes:**

- [ ] `5D3B` Type `Due`.
  - **Expected:**
    - The row reads `Due` and **Text**, with a **×** at its end.
    - A new empty row shows under it.
  - **Notes:**

- [ ] `E71C` Press Tab, and choose **Date** in the row's **Type** list.
  - **Expected:** The row reads `Due` and **Date**.
  - **Notes:**

- [ ] `93F6` Select the empty row's name box, and type `Done`.
  - **Expected:** The row reads `Done` and **Text**, with a **×** at its end.
  - **Notes:**

- [ ] `C0A8` Press Tab, and choose **Checkbox** in the row's **Type** list.
  - **Expected:** The row reads `Done` and **Checkbox**.
  - **Notes:**

- [ ] `2449` Select the **Type** of the first row, `Name`.
  - **Expected:** It offers only **Text**, **Number** and **Date**.
  - **Notes:**

- [ ] `2CDF` Choose **Text**, then select **Back**.
  - **Expected:** The **Name** box reads `Follow-ups`.
  - **Notes:**

- [ ] `3226` Select **Next**.
  - **Expected:** The three rows `Name`, `Due` and `Done` are as they were, with the empty row under them.
  - **Notes:**

- [ ] `3DBA` Select **Add page**.
  - **Expected:**
    - The dialog closes.
    - The page's heading reads **Follow-ups**, after a violet ring.
    - The top bar reads "Mine / Follow-ups".
    - Under **Mine** in the left-hand menu, **Follow-ups** shows after a violet ring, marked as the current page, then **New page**.
    - A table with the columns **Name**, **Due** and **Done**, and an empty row.
    - Above it, **Search**, **Metrics** and **Views**, and no **Drafts & Live** menu.
  - **Notes:**

- [ ] `3E4D` Point at the violet ring before the heading.
  - **Expected:** A tip reads "Private. Nobody else sees this page."
  - **Notes:**

### PRIV-03: Rows Are Typed Like a Spreadsheet and Saved at Once

**Account:** Feature Lead, `feature.lead@fathom.test`, as PRIV-02 ends.

**Preconditions:** The **Follow-ups** page open, as PRIV-02 ends.

- [ ] `3EBD` Select the empty row's **Name** cell, type `Check offline conflicts`, and press Enter.
  - **Expected:**
    - A row reads 'Check offline conflicts', with no dot, tint or **Live** row.
    - A new empty row shows under it, its **Name** cell selected.
  - **Notes:**

- [ ] `425F` Type `Ask about bulk edits` and press Enter.
  - **Expected:** A second row reads 'Ask about bulk edits', under the first.
  - **Notes:**

- [ ] `4A1E` Type `Review the export`, and press Tab.
  - **Expected:**
    - The **Due** cell of the row being typed in is selected.
    - A hollow violet dot shows before 'Review the export', with no tint on the row.
  - **Notes:**

- [ ] `4B57` Point at the hollow violet dot before 'Review the export'.
  - **Expected:** A tip reads "New, not saved yet".
  - **Notes:**

- [ ] `4C93` Select the **Search** box above the table.
  - **Expected:**
    - A third row reads 'Review the export', with no dot.
    - A new empty row shows under it.
  - **Notes:**

- [ ] `4D2C` Select the **Due** cell of 'Check offline conflicts', type `2026-12-04`, and press Enter.
  - **Expected:** The cell reads "Dec 4, 2026".
  - **Notes:**

- [ ] `58B8` Select the **Done** cell of 'Check offline conflicts'.
  - **Expected:** The **Done** box of 'Check offline conflicts' is ticked.
  - **Notes:**

- [ ] `5C19` Press Cmd+Z on a Mac, or Ctrl+Z elsewhere.
  - **Expected:** The **Done** box of 'Check offline conflicts' is unticked again.
  - **Notes:**

- [ ] `683F` Reload the page.
  - **Expected:**
    - 'Check offline conflicts' with "Dec 4, 2026" and **Done** unticked, then 'Ask about bulk edits', then 'Review the export', in that order.
    - The count above the table reads "3 rows".
  - **Notes:**

### PRIV-04: A Row Is Removed at Once, with Undo

**Account:** Feature Lead, `feature.lead@fathom.test`, as PRIV-03 ends.

**Preconditions:** The **Follow-ups** page open, as PRIV-03 ends.

- [ ] `6E7E` Point at the row of 'Ask about bulk edits', and select the **⋯** over its **Name** cell.
  - **Expected:** A menu opens with **Show details**, **Copy link**, **Add to timeline** and **Remove row**.
  - **Notes:**

- [ ] `7784` Select **Remove row**.
  - **Expected:**
    - The row is gone from the table.
    - A notification reads "Removed Ask about bulk edits.", with **Undo**.
  - **Notes:**

- [ ] `7C81` Select **Undo** in the notification.
  - **Expected:** 'Ask about bulk edits' is back, after 'Check offline conflicts'.
  - **Notes:**

### PRIV-05: Mine in the Collapsed Menu

**Account:** Feature Lead, `feature.lead@fathom.test`, as PRIV-04 ends.

**Preconditions:** The **Follow-ups** page open, as PRIV-04 ends.

- [ ] `7382` Select the **Mine** heading.
  - **Expected:** Under **Mine**, only **Follow-ups** shows, marked as the current page, with no **New page**.
  - **Notes:**

- [ ] `8283` Select **Collapse sidebar** at the top of the left-hand menu.
  - **Expected:**
    - Under the line where **Mine** was, a violet ring then "F" stands for **Follow-ups**, marked as the current page.
    - No **+** for **New page** is under it, since **Mine** is folded, as in the open menu.
  - **Notes:**

- [ ] `8758` Point at the "F".
  - **Expected:** A tip reads "Follow-ups".
  - **Notes:**

- [ ] `8A56` Select **Expand sidebar**.
  - **Expected:** **Mine** is still folded, showing only **Follow-ups**.
  - **Notes:**

- [ ] `4B9E` Select **Help pages** under **Help**.
  - **Expected:** **Mine** is still folded, showing **Follow-ups**, no longer marked as the current page.
  - **Notes:**

- [ ] `E2D7` Select **Follow-ups** under **Mine**.
  - **Expected:** **Follow-ups** opens, marked as the current page.
  - **Notes:**

- [ ] `5519` Select the **Mine** heading.
  - **Expected:** **Mine** lists **Follow-ups**, after its violet ring, then **New page**.
  - **Notes:**

- [ ] `7C41` Select **Collapse sidebar**.
  - **Expected:** Under the line where **Mine** was, the "F" for **Follow-ups**, then a **+** for **New page**.
  - **Notes:**

- [ ] `DACE` Select **Expand sidebar**.
  - **Expected:** **Mine** lists **Follow-ups**, then **New page**.
  - **Notes:**

### PRIV-06: Nobody Else Sees Mine

**Account:** Team Member, `team.member@fathom.test`, in the second window, changed from PRIV-05. The Feature Lead stays signed in in the main window.

**Preconditions:** The **Follow-ups** page open in the main window, as PRIV-05 ends.

- [ ] `A4E4` In the second window, sign in as the Team Member, `team.member@fathom.test`.
  - **Expected:** The left-hand menu has no **Mine** section, and starts with **Plan**.
  - **Notes:**

### PRIV-07: A Row's Link Opens Its Details for Its Maker

**Account:** Feature Lead, `feature.lead@fathom.test`, in the main window, the same as PRIV-06's main window.

**Preconditions:** The **Follow-ups** page open in the main window, as PRIV-06 leaves it.

- [ ] `A40A` In the main window, select the **⋯** over the **Name** cell of 'Check offline conflicts', then **Copy link**.
  - **Expected:** A notification reads "Link copied."
  - **Notes:**

- [ ] `B32A` In the main window, paste the link into the address bar, and press Enter.
  - **Expected:**
    - The **Follow-ups** page opens, with its three rows.
    - Beside the table, a side panel headed 'Check offline conflicts', with a key starting "#ROW-" under it.
    - Under **Details**, in order: **Name**, **Due** and **Done**.
  - **Notes:**

- [ ] `E2B6` Press Esc.
  - **Expected:** The side panel closes.
  - **Notes:**

### PRIV-08: Removing a Column Asks First, Then Offers Undo

**Account:** Feature Lead, `feature.lead@fathom.test`, in the main window, as PRIV-07 ends.

**Preconditions:** The **Follow-ups** page open in the main window, as PRIV-07 leaves it.

- [ ] `C5DF` Select the **Due** heading.
  - **Expected:** The menu ends with **Remove column…**, in red.
  - **Notes:**

- [ ] `E707` Select **Remove column…**.
  - **Expected:**
    - A dialog asks "Remove the Due column?", with **Cancel** and **Remove** in red.
    - **Cancel** has focus.
  - **Notes:**

- [ ] `4C35` Press Esc.
  - **Expected:**
    - The dialog closes, and **Due** is still in the table.
    - The **Due** heading has focus.
  - **Notes:**

- [ ] `7A35` Press Enter.
  - **Expected:** The **Due** heading's menu opens.
  - **Notes:**

- [ ] `D642` Select **Remove column…**.
  - **Expected:** The dialog asks "Remove the Due column?" again.
  - **Notes:**

- [ ] `1B00` Select **Remove**.
  - **Expected:**
    - **Due** is gone from the table.
    - A notification reads "Removed the Due column.", with **Undo**.
  - **Notes:**

- [ ] `EE7A` Press Cmd+Z on a Mac, or Ctrl+Z elsewhere.
  - **Expected:** **Due** is back, with "Dec 4, 2026" in the row of 'Check offline conflicts'.
  - **Notes:**

- [ ] `1A56` Select the **Name** heading.
  - **Expected:** The menu offers no **Remove column…**.
  - **Notes:**

### PRIV-09: A Page Is Renamed from Its ⋯

**Account:** Feature Lead, `feature.lead@fathom.test`, in the main window, as PRIV-08 ends.

**Preconditions:** The **Follow-ups** page open in the main window, as PRIV-08 leaves it, and no other page under **Mine**.

- [ ] `6F37` Select the **⋯** at the right of the page's heading, after **New column**.
  - **Expected:**
    - A menu opens with **Rename page…**, **Copy link** and **Copy key**, a line, **Move to top**, **Move up**, **Move down** and **Move to bottom**, all greyed out, another line, then **Remove page…** in red.
    - The heading is still one line.
  - **Notes:**

- [ ] `7B30` Select **Copy key**.
  - **Expected:** A notification reads "Key copied."
  - **Notes:**

- [ ] `C62E` Paste into the **Search** box above the table.
  - **Expected:** The box reads the page's key: "#PAGE-", then four letters and digits.
  - **Notes:**

- [ ] `4EB1` Clear the **Search** box, then select the **⋯** and **Rename page…**.
  - **Expected:**
    - A dialog titled **Rename page** opens.
    - Its **Name** box reads "Follow-ups" and has focus.
  - **Notes:**

- [ ] `ACC9` Type `Open questions` in place of the name, and press Enter.
  - **Expected:**
    - The dialog closes, and the **⋯** has focus.
    - The heading, the top bar and **Mine** in the left-hand menu read "Open questions".
  - **Notes:**

- [ ] `DC01` Press Cmd+Z on a Mac, or Ctrl+Z elsewhere.
  - **Expected:** The heading, the top bar and **Mine** read "Follow-ups" again.
  - **Notes:**

### PRIV-10: Removing a Page Asks First, Then Offers Undo

**Account:** Feature Lead, `feature.lead@fathom.test`, in the main window, as PRIV-09 ends.

**Preconditions:** The **Follow-ups** page open in the main window, as PRIV-09 leaves it, and no other page under **Mine**.

- [ ] `92F7` Select the **⋯**, then **Remove page…**.
  - **Expected:** A dialog asks "Remove the Follow-ups page?", with **Cancel** and **Remove** in red.
  - **Notes:**

- [ ] `1E51` Select **Remove**.
  - **Expected:**
    - The **Overview** opens, with focus on its heading.
    - **Mine** lists only **New page**.
    - A notification reads "Removed the Follow-ups page.", with **Undo**.
  - **Notes:**

- [ ] `4C50` Select **Undo** in the notification.
  - **Expected:**
    - The **Follow-ups** page opens, with its three rows.
    - **Mine** lists **Follow-ups** again.
  - **Notes:**

### PRIV-11: A View Is Saved for Its Maker Alone

**Account:** Feature Lead, `feature.lead@fathom.test`, in the main window, as PRIV-10 ends.

**Preconditions:** The **Follow-ups** page open in the main window, as PRIV-10 leaves it.

- [ ] `A5CD` Type `bulk` in the **Search** box above the table.
  - **Expected:** The table lists only 'Ask about bulk edits'.
  - **Notes:**

- [ ] `4D3C` Select **Views**, then **Save view…**.
  - **Expected:**
    - A dialog titled **Save view** opens.
    - It has no **Share with everyone who sees this page** box.
  - **Notes:**

- [ ] `CA26` Type `Bulk asks`, and press Enter.
  - **Expected:** The **Views** button reads "Bulk asks".
  - **Notes:**

- [ ] `18B8` Select **Overview** in the left-hand menu, then **Follow-ups**.
  - **Expected:**
    - The **Search** box reads "bulk".
    - The **Views** button reads "Bulk asks".
  - **Notes:**

### PRIV-12: A Column Is Added at Once

**Account:** Feature Lead, `feature.lead@fathom.test`, in the main window, as PRIV-11 ends.

**Preconditions:** The **Follow-ups** page open in the main window, as PRIV-11 leaves it.

- [ ] `D93A` Select **New column**, at the right of the page's heading.
  - **Expected:** A dialog titled **New column** opens, with focus in **Name**.
  - **Notes:**

- [ ] `38E6` Type `Length`.
  - **Expected:** The **Name** box reads `Length`.
  - **Notes:**

- [ ] `B7F4` Choose **Duration** in **Type**.
  - **Expected:** **Unit** shows under **Type**.
  - **Notes:**

- [ ] `60CD` Select **Add column**.
  - **Expected:**
    - The dialog closes, and **New column** has focus.
    - **Length** is the last column of the table, with no dot.
  - **Notes:**

### PRIV-13: Pages Are Moved Under Mine

**Account:** Feature Lead, `feature.lead@fathom.test`, in the main window, as PRIV-12 ends.

**Preconditions:** The **Follow-ups** page open in the main window, as PRIV-12 leaves it, the left-hand menu not collapsed, on a computer with a mouse or trackpad.

- [ ] `9C24` Under **Mine**, select **New page**, type `Contacts`, press Enter, then select **Add page**.
  - **Expected:**
    - The **Contacts** page opens.
    - **Mine** lists **Follow-ups**, then **Contacts**.
  - **Notes:**

- [ ] `B65E` Point at **Contacts** under **Mine**.
  - **Expected:** A grip of dots shows at the row's right end.
  - **Notes:**

- [ ] `1F8D` Drag **Contacts** by its grip above **Follow-ups**, and drop it.
  - **Expected:** **Mine** lists **Contacts**, then **Follow-ups**.
  - **Notes:**

- [ ] `A61C` Reload the page.
  - **Expected:** **Mine** still lists **Contacts**, then **Follow-ups**.
  - **Notes:**

- [ ] `5E02` Press Tab until **Contacts** under **Mine** has focus, then press Alt and the down arrow (Option and the down arrow on a Mac).
  - **Expected:**
    - **Mine** lists **Follow-ups**, then **Contacts**.
    - **Contacts** keeps focus.
  - **Notes:**

- [ ] `74D6` Press Cmd+Z on a Mac, or Ctrl+Z elsewhere.
  - **Expected:** **Mine** lists **Contacts**, then **Follow-ups**, again.
  - **Notes:**

- [ ] `E9A3` Select the **⋯** at the right of the page's heading.
  - **Expected:**
    - The menu offers **Move to top** and **Move up**, both greyed out, then **Move down** and **Move to bottom**, before **Remove page…**.
    - No keys show beside the moves.
  - **Notes:**

- [ ] `4D86` Select **Move to bottom**.
  - **Expected:**
    - **Mine** lists **Follow-ups**, then **Contacts**.
    - The **⋯** has focus.
  - **Notes:**

### PRIV-14: Calculated Columns Work Out From the Page's Own Columns

**Account:** Engineering Manager, `engineering.manager@fathom.test`, in the main window, changed from PRIV-13.

**Preconditions:** The seed data as Restore the Seed Data leaves it, which gives the Engineering Manager a **Follow-ups** page.

- [ ] `C41E` In the main window, sign out, then sign in as the Engineering Manager, `engineering.manager@fathom.test`, and select **Follow-ups** under **Mine**.
  - **Expected:**
    - The table's columns are **Item**, **Raised**, **Chase by** and **Open for**.
    - It has 3 rows: 'Confirm the lab move date', 'Review the on-call rota' and 'Agree the hiring panel'.
    - Each row's **Chase by** is the tenth working day counting from its **Raised**, such as Dec 22, 2026 for Dec 9, 2026.
    - Each row's **Open for** counts the days from its **Raised** to today, both included, such as 4 d for a day raised 3 days ago.
  - **Notes:**

- [ ] `7A30` Select the **Chase by** cell of 'Confirm the lab move date', and press Enter.
  - **Expected:**
    - No editor opens.
    - The cell stays selected.
  - **Notes:**

- [ ] `5D96` Select the **Raised** cell of 'Confirm the lab move date', type the day a week before the one it shows, such as `2026-12-02` for Dec 9, 2026, and press Enter.
  - **Expected:**
    - **Chase by** moves a week earlier, such as to Dec 15, 2026.
    - **Open for** grows by 7 days.
  - **Notes:**

- [ ] `0D7B` Select the **Raised** column's heading, then **Remove column…**.
  - **Expected:**
    - **Remove column…** is turned off, with "Chase by works out from Raised." under it.
    - The menu stays open.
    - **Raised** is still on the page, with its values.
  - **Notes:**

- [ ] `B2E8` Select **New column**, open **Type**, and choose **Calculated date**.
  - **Expected:**
    - **Type** offers **Calculated date** and **Calculated duration**, after **Files**.
    - **Start** and **Add** show under **Type**.
  - **Notes:**

- [ ] `9F04` Open **Start**.
  - **Expected:** **Start** offers **Raised**, then **A fixed date** and **Today**.
  - **Notes:**

- [ ] `E6C1` Choose **Raised**, choose **A fixed duration** in **Add**, type `5` in **Duration**, choose **Working days** beside it, type `Remind` in **Name**, then select **Add column**.
  - **Expected:**
    - **Remind** is the last column of the table.
    - Each row's **Remind** is the fifth working day counting from its **Raised**.
  - **Notes:**

- [ ] `4B9A` Select **New column**, type `Estimate` in **Name**, choose **Effort** in **Type**, then select **Add column**. Type `64` in the **Estimate** cell of 'Confirm the lab move date', and press Enter.
  - **Expected:**
    - **Estimate** is the last column of the table.
    - The cell shows 64 h.
  - **Notes:**

- [ ] `D27E` Select **New column**, open **Type**, and choose **Calculated end date**.
  - **Expected:**
    - **Type** offers **Calculated team size** and **Calculated end date**, after **Calculated duration**.
    - **Start**, **Effort** and **Team size** show under **Type**.
  - **Notes:**

- [ ] `8C51` Choose **Raised** in **Start** and **Estimate** in **Effort**, choose **A fixed number** in **Team size** and type `2` under **People**, type `Done by` in **Name**, then select **Add column**.
  - **Expected:**
    - **Done by** is the last column of the table.
    - 'Confirm the lab move date' shows the fifth working day counting from its **Raised**, such as Dec 8, 2026 for Dec 2, 2026.
    - The other rows' **Done by** is empty.
    - Pointing at the day shows a tip such as "Dec 2, 2026 + Effort ÷ (2 × 6.4 h a working day)".
  - **Notes:**
