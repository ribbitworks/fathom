---
title: "Manual Test: A Table's Timeline"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md"]
last_updated: "2026-12-05"
---

# Manual Test: A Table's Timeline

## Scope

Verifies a table's timeline of dates on People, Accounts and Features: the Table | Timeline switch, Add to timeline and its notification, Add all, the rows' spans and named diamonds, moving among the diamonds by the arrow keys, names and diamonds kept whole at the timeline's ends, today's line on a timeline whose rows are all later, Remove from timeline and the keyboard's undo, the view keeping the rows, and People's date row hidden on the timeline. [Release Timelines and Links](releases-timeline-manual-test.md) verifies the shared timeline's zoom and strip.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as **Engineering Operations Manager**
- **Administrator:** `fathom.administrator@fathom.test`
- **Product Manager:** `product.manager@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Switch:** **Table** and **Timeline**, just after the page's heading, on the same line.
- **Timeline:** what the page shows in place of the table once **Timeline** is chosen: a section with the zoom buttons at its top right, the strip, and a row for each record put on it, named on the left.
- **Bar's menu:** the menu of a row on the timeline, from the **⋯** after its name, shown while the name is pointed at or has focus.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data.

### TL-01: A Person Is Put on People's Timeline From Their Row

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Restore the Seed Data run, then signed in with this account. **People** open from the left-hand menu.

- [ ] `B2BC` Read the page's heading line.
  - **Expected:** **Table** and **Timeline** follow the **People** heading, with **Table** chosen. The date row shows above the table.
  - **Notes:**

- [ ] `3ADE` Select **⋯** at the end of 'Anahi Bins''s row.
  - **Expected:** The menu offers **Show details** and **Copy link**, then, after a line, **Add to timeline**, with **Remove person** last.
  - **Notes:**

- [ ] `C956` Select **Add to timeline**, then open 'Anahi Bins''s row menu again.
  - **Expected:** It no longer offers **Add to timeline**.
  - **Notes:**

### TL-02: The Timeline Shows the Person's Dates

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account TL-01 ended with.

- [ ] `9506` Select **Timeline**.
  - **Expected:**
    - The table and the date row are gone, and the search, **Metrics**, **Group by** and **Views** stay.
    - The timeline has one row, 'Anahi Bins', after a square of its colour, and opens on **All**.
    - Its lane runs from a diamond named **Start** to one named **Reporting since**, in the row's colour.
  - **Notes:**

- [ ] `78BE` Point at the **Start** diamond.
  - **Expected:** Its tip names the column and the day.
  - **Notes:**

- [ ] `ECC0` Press Tab until the **Start** diamond has focus.
  - **Expected:** It has a focus ring, and its tip shows.
  - **Notes:**

### TL-03: A Row Is Taken Off and Put Back

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account TL-02 ended with.

- [ ] `19A6` Point at 'Anahi Bins', select **⋯** after the name, and read the menu.
  - **Expected:** It offers **Show details** and **Copy link**, then, after a line, **Remove from timeline**.
  - **Notes:**

- [ ] `DD66` Select **Remove from timeline**.
  - **Expected:** The row is gone at once, with no notification. A box says "No people on the timeline yet", with a link under it such as **Add all 163 people**.
  - **Notes:**

- [ ] `D500` Press Cmd+Z on a Mac, or Ctrl+Z elsewhere.
  - **Expected:** 'Anahi Bins' is back on the timeline, in the same colour.
  - **Notes:**

### TL-04: Every Person Shown Is Added at Once

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account TL-03 ended with.

- [ ] `D7A8` Type `ana` in the search box, then select **Views**.
  - **Expected:** The menu offers **Add all to the timeline** first.
  - **Notes:**

- [ ] `2F0F` Select **Add all to the timeline**.
  - **Expected:** A row for each person the search shows, 'Anahi Bins' first, each in a colour of its own.
  - **Notes:**

- [ ] `8188` Press Tab until a diamond has focus, then press the Down arrow.
  - **Expected:** Focus moves to the nearest diamond on the next row, with its ring and tip.
  - **Notes:**

- [ ] `E3DF` Press Tab once more.
  - **Expected:** Focus is on the next row's name, after the diamonds.
  - **Notes:**

- [ ] `7F41` Clear the search box.
  - **Expected:** The rows stay, and no one else is added.
  - **Notes:**

- [ ] `87F7` Select **Views**, then **Clear view**.
  - **Expected:** People stays on **Timeline**, empty, saying "No people on the timeline yet".
  - **Notes:**

- [ ] `156B` Select **Table**.
  - **Expected:** The table and the date row are back.
  - **Notes:**

- [ ] `495A` In the date row, type a day a year ago in **Date**, then select **Timeline**.
  - **Expected:** The count names today, not the day typed, and the date row is gone.
  - **Notes:**

- [ ] `1F0F` Select **Table**.
  - **Expected:** The date row is back with the day typed, and the count names it.
  - **Notes:**

### TL-05: Names and Diamonds Stay Whole at the Timeline's Ends

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account TL-04 ended with.

**Preconditions:** **Projects** open from the left-hand menu, on its **Projects** tab.

- [ ] `A9E1` Select **Timeline**, then **Add all 5 projects** under its empty line.
  - **Expected:**
    - The axis starts with a whole month's name, such as 'Oct 2026', at the left.
    - Every date's name and diamond show whole, those at the first and last days included, with none cut at either end.
    - The timeline doesn't scroll sideways on **All**.
  - **Notes:**

- [ ] `1CBF` Read a row with two dates on the same day, such as 'Clinic Booking Rollout''s **Next delivery** and **Last milestone**.
  - **Expected:** One name sits a line above the other, and the short line from the upper name to its diamond passes behind the lower name, never through its letters.
  - **Notes:**

### TL-06: Accounts Has a Timeline Too

**Account:** Administrator, `fathom.administrator@fathom.test`. This test case changes account: sign out, then sign in with this one.

**Preconditions:** Signed in with this account. **Accounts** open from the left-hand menu.

- [ ] `5C01` Read the page's heading line.
  - **Expected:** **Table** and **Timeline** follow the **Accounts** heading.
  - **Notes:**

- [ ] `FEDA` Select **⋯** at the end of any account's row.
  - **Expected:** The menu offers **Add to timeline** after the account's own items, set apart by a line.
  - **Notes:**

- [ ] `0B46` Select **Add to timeline**.
  - **Expected:** A notification says the account was added to the timeline.
  - **Notes:**

- [ ] `3734` Select **Timeline**.
  - **Expected:** The account has a row, with a diamond named **Created**.
  - **Notes:**

### TL-07: Features and Activities Have a Timeline From Needed By

**Account:** Product Manager, `product.manager@fathom.test`. This test case changes account: sign out, then sign in with this one.

**Preconditions:** Signed in with this account. **Features** open from the left-hand menu.

- [ ] `87B6` Read the page's heading line.
  - **Expected:** **Table**, **Board** and **Timeline** follow the **Features** heading.
  - **Notes:**

- [ ] `1100` Read **Offline Sync**'s **Needed by**, then select **⋯** at the end of its row, then **Add to timeline**.
  - **Expected:** A notification says **Offline Sync** was added to the timeline.
  - **Notes:**

- [ ] `6227` Select **Timeline**.
  - **Expected:**
    - **Offline Sync** has a row, with one diamond named **Needed by**.
    - The diamond sits on the last day of the **Needed by** month read in step `1100`.
    - The timeline reaches today, with today's red line, though the **Needed by** month is later.
    - **Today** shows after the strip.
  - **Notes:**

- [ ] `BDBA` Open the row's menu, and select **Remove from timeline**.
  - **Expected:** The timeline is empty, offering **Add all**.
  - **Notes:**

- [ ] `4DB0` Open **Activities** from the left-hand menu, and read the page's heading line.
  - **Expected:** **Table** and **Timeline** follow the **Activities** heading.
  - **Notes:**
