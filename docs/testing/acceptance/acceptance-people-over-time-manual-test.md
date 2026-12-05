---
title: "Manual Test: Acceptance, People Over Time"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-private-pages-manual-test.md", "docs/help/people.md"]
last_updated: "2026-12-04"
---

# Manual Test: Acceptance, People Over Time

## Scope

Verifies that a person's changes are kept from the day they take effect:

- The Engineering Director makes `Dara Finch` an Engineering Manager, ticks her **Has reports**, and approves both.
- Her timeline shows what changed today and what it changed from, and People on an earlier day shows her as she was.

## Test Environment

What [Private Pages](acceptance-private-pages-manual-test.md) left, run straight after it: Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide.

## Test Accounts

[The Team's Accounts](acceptance-team-accounts-manual-test.md) made this:

- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`

## Common Procedures

This test uses [Publish](../manual-test-basics.md#publish). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as the details button and the side panel. This test adds:

- **Date row:** the row above the **People** table holding the **Date** box, the left arrow, a timeline of months, the right arrow and **Today**.
- **Six months ago:** the first day of the month six months before the current one, such as `20260601` in a run in December 2026.

## Test Cases

Run the test cases in order, in about 15 minutes, straight after [Private Pages](acceptance-private-pages-manual-test.md). Check each step whose expected result you see, and write anything else under its notes.

### TIME-01: Dara Finch Becomes an Engineering Manager

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as MINE-05 in [Private Pages](acceptance-private-pages-manual-test.md); the first test case.

**Preconditions:** [Private Pages](acceptance-private-pages-manual-test.md) run just before.

- [ ] `4D2D` Select the **People** page in the left-hand menu.
  - **Expected:** `Dara Finch` reads "Software Engineer" in **Position**, and her **Has reports** box is clear.
  - **Notes:**

- [ ] `3BB9` Select the **Position** cell of `Dara Finch`, press Enter, type `Engineering M`, and choose **Engineering Manager**.
  - **Expected:**
    - The cell reads "Engineering Manager", with a hollow yellow dot before it.
    - A Live row under it reads "Software Engineer".
  - **Notes:**

- [ ] `01B6` Click once in the **Has reports** cell of `Dara Finch`, above its Live row.
  - **Expected:**
    - Her box is checked, with a hollow yellow dot before it.
    - The Live row's box is still clear.
  - **Notes:**

- [ ] `4560` Run Publish.
  - **Expected:** The Publish button is gone.
  - **Notes:**

- [ ] `77E0` Select the **Drafts** page in the left-hand menu.
  - **Expected:** One row is shown, whose **Record** reads `Dara Finch`, and whose **What changes** reads "Position from Software Engineer to Engineering Manager; Has reports from No to Yes".
  - **Notes:**

- [ ] `90F1` Tick that row's tick box.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `D5E9` Select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 1 draft?" opens.
  - **Notes:**

- [ ] `8D66` Select **Approve** in the dialog.
  - **Expected:** A notification says "Approved 1 draft."
  - **Notes:**

### TIME-02: Her Timeline Shows What Changed

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as TIME-01.

**Preconditions:** TIME-01 done.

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

### TIME-03: An Earlier Day Shows Her as She Was

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as TIME-02.

**Preconditions:** TIME-02 done. **People** page open, with the details of `Dara Finch` beside the table.

- [ ] `DAED` Clear the **Date** box in the date row, type the date of six months ago, and press Enter.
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

**Afterwards:** Run [Reading the Plan](acceptance-reading-the-plan-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
