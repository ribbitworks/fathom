---
title: "Manual Test: A Table's Timeline"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md"]
last_updated: "2026-12-19"
---

# Manual Test: A Table's Timeline

## Scope

Verifies a table's timeline on People, Projects and Features: the Table | Timeline switch, Add to timeline and its notification, Add all, the rows' lines, named diamonds and cycles' bands, moving among the diamonds by the arrow keys, names and diamonds kept whole at the timeline's ends, today's line on a timeline whose rows are all later, and Remove from timeline and the keyboard's undo. [Release Timelines and Links](releases-timeline-manual-test.md) verifies the shared timeline's zoom and strip.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as **Engineering Operations Manager**
- **Product Manager:** `product.manager@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses. This test adds:

- **Switch:** **Table** and **Timeline**, just after the page's heading, on the same line, or after the tabs on **Projects**.
- **Timeline:** what the page shows in place of the table once **Timeline** is chosen: a section with the zoom buttons at its top right, the strip, and a row for each record put on it, named on the left.
- **Bar's menu:** the menu of a row on the timeline, from a right-click anywhere on the row.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### TL-01: A Person Is Put on People's Timeline From Their Row

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Restore the Seed Data run, then signed in with this account. **People** open from the left-hand menu.

- [ ] `B2BC` Read the page's heading line.
  - **Expected:**
    - **Table** and **Timeline** follow the **People** heading, with **Table** chosen.
    - The date row shows above the table.
  - **Notes:**

- [ ] `3ADE` Select **⋯** at the end of 'Anahi Bins''s row.
  - **Expected:** The menu offers **Show details** and **Copy link**, then, after a line, **Add to timeline**, with **Remove person** last.
  - **Notes:**

- [ ] `C956` Select **Add to timeline**.
  - **Expected:** A notification says "Added Anahi Bins to the timeline.", with **Undo**.
  - **Notes:**

- [ ] `E041` Select **⋯** at the end of 'Anahi Bins''s row again.
  - **Expected:** The menu no longer offers **Add to timeline**.
  - **Notes:**

### TL-02: The Timeline Shows the Person's Dates

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account TL-01 ended with.

**Preconditions:** Run after TL-01. **People** open, on **Table**, with 'Anahi Bins' on the timeline.

- [ ] `9506` Select **Timeline**.
  - **Expected:**
    - The table and the date row are gone, and the search, **Group by**, **Views** and **Metrics** stay.
    - The timeline has one row, 'Anahi Bins', after a square of its colour.
    - **All** is chosen at the top right of the timeline.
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

**Preconditions:** Run after TL-02. **People** open, on **Timeline**.

- [ ] `4E5E` Right-click the row of 'Anahi Bins' on the timeline, over its line, to the right of the name.
  - **Expected:** It offers **Show details** and **Copy link**, then, after a line, **Remove from timeline**.
  - **Notes:**

- [ ] `DD66` Select **Remove from timeline**.
  - **Expected:**
    - The row is gone at once, with no notification.
    - The timeline reads "No people on the timeline yet", with a link under it such as **Add all 163 people**.
  - **Notes:**

- [ ] `D500` Press Cmd+Z on a Mac, or Ctrl+Z elsewhere.
  - **Expected:** 'Anahi Bins' is back on the timeline, in the same colour.
  - **Notes:**

### TL-04: Every Person Shown Is Added at Once

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account TL-03 ended with.

**Preconditions:** Run after TL-03. **People** open, on **Timeline**.

- [ ] `D7A8` Search for `ana`.
  - **Expected:** The timeline still shows 'Anahi Bins'.
  - **Notes:**

- [ ] `7164` Select **Views**.
  - **Expected:**
    - The saved view 'Next reorganization' is first.
    - **Add all** follows it.
  - **Notes:**

- [ ] `2F0F` Select **Add all**.
  - **Expected:** A row for each person the search shows, 'Anahi Bins' first, each in a colour of its own.
  - **Notes:**

- [ ] `8188` Press Tab until a diamond has focus, then press the Down arrow.
  - **Expected:** Focus moves to the nearest diamond on the next row, with its ring and tip.
  - **Notes:**

- [ ] `E3DF` Press Tab once more.
  - **Expected:** Focus is on the next row's name, after the diamonds.
  - **Notes:**

### TL-05: Names and Diamonds Stay Whole at the Timeline's Ends

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the account TL-04 ended with.

**Preconditions:** **Projects** open from the left-hand menu, on its **Projects** tab, with the search box cleared.

- [ ] `A9E1` Select **Timeline**.
  - **Expected:** The timeline reads "No projects on the timeline yet", with **Add all 5 projects** under it.
  - **Notes:**

- [ ] `7460` Select **Add all 5 projects**.
  - **Expected:**
    - The axis starts with a whole month's name, such as "Oct 2026", at the left.
    - Every date's name and diamond show whole, those at the first and last days included, with none cut at either end.
    - The timeline doesn't scroll sideways on **All**.
  - **Notes:**

- [ ] `1CBF` Read a row with two dates on the same day, such as the **Next delivery** and **Last milestone** of 'Clinic Booking'.
  - **Expected:**
    - The two dates share one diamond, with one name straight above the other.
    - No short line runs from the upper name down through the lower.
  - **Notes:**

### TL-06: Accounts Has a Timeline Too

Proved by automated tests in `apps/web/src/timeline-pages.test.tsx` and `apps/web/src/grid-timeline.test.tsx`.

### TL-07: Features Show Their Cycles, Release and Needed By

**Account:** Product Manager, `product.manager@fathom.test`, changed from TL-05.

**Preconditions:** Signed in with this account. **Features** open from the left-hand menu.

- [ ] `87B6` Read the page's heading line.
  - **Expected:** **Table**, **Board** and **Timeline** follow the **Features** heading.
  - **Notes:**

- [ ] `1100` Note the **Start cycle**, **Target cycle**, **Release** and **Needed by** of 'Offline Sync', then select **Add to timeline** in the **⋯** menu at the end of its row.
  - **Expected:** A notification says "Added Offline Sync to the timeline."
  - **Notes:**

- [ ] `6227` Select **Timeline**.
  - **Expected:**
    - 'Offline Sync' has a row, with one unbroken line.
    - Behind the line, a faint grey band named **Start cycle** and one named **Target cycle** follow each other, with a small gap between them.
    - A diamond named **Release** sits on the day the release ships.
    - A diamond named **Needed by** sits on the last day of the **Needed by** month read in step `1100`.
    - The timeline reaches today, with today's red line, though the **Needed by** month is later.
    - **Today** shows after the strip.
  - **Notes:**

- [ ] `BDBA` Select **Remove from timeline** in the bar's menu of 'Offline Sync'.
  - **Expected:** The timeline reads "No features on the timeline yet", with a link under it starting **Add all**.
  - **Notes:**

### TL-08: A Narrow Timeline Still Names Its Years

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from TL-07.

**Preconditions:** Signed in with this account, in a window at least 1,440 pixels wide. **People** open from the left-hand menu, on **Timeline**, with the search box cleared.

- [ ] `70E3` Select **Views**, then **Add all**.
  - **Expected:** A row for each person.
  - **Notes:**

- [ ] `2854` Select **All** at the top right of the timeline.
  - **Expected:** The axis's top row names each year, such as "2027", and its second row half years, such as "Jan" and "Jul".
  - **Notes:**

- [ ] `C13C` Narrow the window to about 820 pixels wide.
  - **Expected:** The axis's top row names every second year, such as "2016" and "2018", over unnamed lines.
  - **Notes:**
