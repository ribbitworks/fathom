---
title: "Manual Test: Acceptance, Private Pages"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-added-columns-manual-test.md", "docs/help/private-pages.md", "docs/help/saved-views.md"]
last_updated: "2026-12-04"
---

# Manual Test: Acceptance, Private Pages

## Scope

Verifies a private page as a team member keeps one:

- The Product Manager makes a private page whose rows name people, changes a row in its details, brings back a row removed from it, saves a view of it, and adds a column.
- The Engineering Director doesn't see the page.

## Test Environment

What [Added Columns](acceptance-added-columns-manual-test.md) left, run straight after it: Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md) made these:

- **Product Manager:** `priya.lund@fathom.test`, shown in Fathom as `Priya Lund`, with the password `fictional priya password`
- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`

## Common Procedures

This test uses [Start Again](../manual-test-basics.md#start-again), which removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as the details button, the side panel, the change button, the ⋯ menu and the Views menu.

## Test Cases

Run the test cases in the order they are listed, in about 20 minutes, straight after [Added Columns](acceptance-added-columns-manual-test.md). Check each step whose expected result you see, and write anything else under its notes.

### MINE-01: A Private Page Names People

**Account:** Product Manager, `priya.lund@fathom.test`, changed from ADDED-14 in [Added Columns](acceptance-added-columns-manual-test.md); the first test case. The first step signs in as this account.

**Preconditions:** [Added Columns](acceptance-added-columns-manual-test.md) run just before.

- [ ] `F00E` Sign out from the account menu, and sign in as the Product Manager, `priya.lund@fathom.test`, with the password `fictional priya password`.
  - **Expected:** The top bar's right end shows `Priya Lund`.
  - **Notes:**

- [ ] `A5E7` Under **Mine** in the left-hand menu, select **New page**.
  - **Expected:**
    - A dialog titled "New page" opens.
    - The cursor is in **Name**.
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

### MINE-02: A Row Is Changed in Its Details

**Account:** Product Manager, `priya.lund@fathom.test`, the same as MINE-01.

**Preconditions:** MINE-01 done, with `Fictional follow-ups` open.

- [ ] `65B3` Select the details button at the right of the **Name** cell of `Ask about the lamps`.
  - **Expected:**
    - Beside the table, a side panel is headed `Ask about the lamps`, with a key starting "#ROW-" under it.
    - Under **Details**, in order: **Name**, reading `Ask about the lamps`, and **Who**, reading `Cleo Marsh`.
  - **Notes:**

- [ ] `C9F3` Select the change button of **Who** in the side panel.
  - **Expected:** A list of people opens under **Who**.
  - **Notes:**

- [ ] `DEC4` Type `Dara`, and press Enter.
  - **Expected:**
    - In the side panel, **Who** reads `Dara Finch`.
    - In the table, the **Who** cell of `Ask about the lamps` reads `Dara Finch`.
  - **Notes:**

- [ ] `F31D` Select the **×** at the top right of the side panel.
  - **Expected:** The side panel closes.
  - **Notes:**

### MINE-03: A Removed Row Is Brought Back

**Account:** Product Manager, `priya.lund@fathom.test`, the same as MINE-02.

**Preconditions:** MINE-02 done.

- [ ] `0C48` Select **Remove row** in the ⋯ menu of `Ask about the lamps`.
  - **Expected:**
    - The row is gone.
    - A notification says "Removed Ask about the lamps.", with **Undo**.
  - **Notes:**

- [ ] `0BAA` Select **Undo** in the notification.
  - **Expected:** The row is back, with `Dara Finch` in its **Who** cell.
  - **Notes:**

### MINE-04: A View of the Page Is Saved

**Account:** Product Manager, `priya.lund@fathom.test`, the same as MINE-03.

**Preconditions:** MINE-03 done, with `Fictional follow-ups` open.

- [ ] `9BB3` Open the Views menu, then select **Key** under **Hidden**.
  - **Expected:**
    - The table's second column is headed **Key**.
    - It reads a key starting "#ROW-" for `Ask about the lamps`.
  - **Notes:**

- [ ] `0CFC` Open the Views menu, then select **Save view…**.
  - **Expected:**
    - A dialog titled "Save view" opens, with the cursor in **Name**.
    - Under **Includes**, it reads **Shown** and **Key**.
  - **Notes:**

- [ ] `EB7C` Type `With keys`, and press Enter.
  - **Expected:** The Views menu's button reads **With keys**.
  - **Notes:**

- [ ] `0B8F` Select **Overview** in the left-hand menu, then `Fictional follow-ups` under **Mine**.
  - **Expected:**
    - The Views menu's button reads **With keys**.
    - The table's second column is headed **Key**.
  - **Notes:**

### MINE-06: A Column Is Added to the Page

**Account:** Product Manager, `priya.lund@fathom.test`, the same as MINE-04.

**Preconditions:** MINE-04 done, with `Fictional follow-ups` open.

- [ ] `9E6D` Select **New column**, at the right of the page's heading.
  - **Expected:**
    - A dialog titled "New column" opens.
    - The cursor is in **Name**.
  - **Notes:**

- [ ] `C6F8` Type `Due`.
  - **Expected:** **Name** reads `Due`.
  - **Notes:**

- [ ] `E8EF` Choose **Date** in **Type**.
  - **Expected:** **Type** reads **Date**.
  - **Notes:**

- [ ] `BAEF` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - The table's last column is headed **Due**, with no dot.
    - **Table** and **Timeline** show just after the page's title.
  - **Notes:**

### MINE-05: Nobody Else Sees the Page

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from MINE-06. The first step signs in as this account.

**Preconditions:** MINE-06 done.

- [ ] `B792` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:**
    - The top bar's right end shows `Odile Brandt`.
    - Under **Mine** in the left-hand menu, only **New page** shows.
  - **Notes:**

**Afterwards:** Run [People Over Time](acceptance-people-over-time-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
