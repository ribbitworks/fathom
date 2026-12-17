---
title: "Manual Test: Private Changes"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-16"
---

# Manual Test: Private Changes

## Scope

Verifies:

- That changes are private, seen only by the person who made them, until they're submitted.
- That the top bar's **Private** opens them on the **Drafts** page, where submitting them all shows them to everyone.
- That submitting leaves the changes the role in use can't make.
- That one record's change is submitted from its row's menu.
- That Submit waits while someone else's draft of the same value waits, and asks which value to keep once that draft is approved.

[Drafts](drafts-manual-test.md) verifies drafts on the People and Lists pages, and [Drafts Page](drafts-page-manual-test.md) the Drafts page's tabs, and submitting and discarding chosen changes there.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Second Workforce Administrator:** `engineering.operations.manager.2@fathom.test`, shown in Fathom as "Second Engineering Operations Manager"
- **Engineering Director:** `engineering.director@fathom.test`
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms this test uses.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Recording Results](manual-test-basics.md#recording-results) sets out.

### DRAFT-15: Private Changes Are Seen Only by the Person Who Made Them

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case. Step `8F00` signs in as another account.

**Preconditions:** Run Restore the Seed Data first. Signed in with this account. **People** page open.

- [ ] `AC61` Look at the top bar, beside the account's name.
  - **Expected:** It shows **Private (11)**, after a hollow violet dot.
  - **Notes:**

- [ ] `D8C1` Search for `Mariana Metz`.
  - **Expected:** In her row:
    - Nothing in the slot
    - A hollow violet dot before the new **Site**
    - The **Site** cell semibold, not yellow
  - **Notes:**

- [ ] `8F00` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `D858` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `40D2` Search for `Mariana Metz`.
  - **Expected:**
    - Her **Site** has no dot before it.
    - Her **Site** cell is not yellow.
    - The top bar shows no **Private** button.
  - **Notes:**

### DRAFT-17: Changing a Submitted Draft Keeps Others Seeing It as Submitted

Covered by [DRAFT-15](#draft-15-private-changes-are-seen-only-by-the-person-who-made-them), for a private change others don't see, and [DRAFT-35](#draft-35-submit-waits-for-anothers-draft), for a private change over a submitted draft.

### DRAFT-18: Submitting Shows the Changes to Everyone

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from DRAFT-15. Step `A2AB` signs in as another account.

**Preconditions:** DRAFT-15 done. Signed in with this account. **People** page open.

- [ ] `E65D` Select **Private (11)** in the top bar.
  - **Expected:** The **Drafts** page opens, with **Private** chosen beside its title.
  - **Notes:**

- [ ] `A4EF` Tick the box in the heading of the table.
  - **Expected:** At the right of the page's heading: **Discard 11 changes…** and **Submit 11 changes…**.
  - **Notes:**

- [ ] `718F` Select **Submit 11 changes…**.
  - **Expected:**
    - A notification reads "Submitted 11 changes."
    - **Private** is gone from the top bar.
  - **Notes:**

- [ ] `A2AB` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `54CE` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `450E` Search for `Mariana Metz`.
  - **Expected:**
    - A yellow dot before her new **Site**
    - The **Site** cell yellow
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-19: Discarding Every Private Change at Once

Covered by [DRAFT-31](drafts-page-manual-test.md#draft-31-changes-that-depend-on-each-other-are-submitted-together-and-a-change-is-discarded) in Drafts Page, and proved for several changes by automated tests in `apps/web/src/drafts-page-publishing.test.tsx`.

### DRAFT-32: Submitting Leaves Changes the Role in Use Can't Make

**Account:** Feature Lead, `feature.lead@fathom.test`, changed from DRAFT-18.

**Preconditions:** DRAFT-18's Afterwards done. Signed in with this account. **Projects** page open from the left-hand menu, on the **Projects** tab.

- [ ] `C7A2` Choose **Engineering Manager** in the role menu.
  - **Expected:** The top bar's right end still reads "Feature Lead", the account's name.
  - **Notes:**

- [ ] `5E9B` In the row 'Crane Control', double-click the **Name** cell, clear it, type `Crane Control Two` and press Enter.
  - **Expected:**
    - The cell shows `Crane Control Two`.
    - The top bar shows **Private (1)**.
  - **Notes:**

- [ ] `0B4D` Choose **Feature Lead** in the role menu.
  - **Expected:** The top bar still shows **Private (1)**.
  - **Notes:**

- [ ] `2AB6` Select **Private (1)** in the top bar.
  - **Expected:** The **Drafts** page opens, with **Private** chosen beside its title.
  - **Notes:**

- [ ] `125E` Tick the box in the heading of the table.
  - **Expected:** At the right of the page's heading: **Discard 1 change…** and **Submit 1 change…**.
  - **Notes:**

- [ ] `E61F` Select **Submit 1 change…**.
  - **Expected:**
    - A notification reads "Nothing was submitted. 1 change needs another role."
    - The top bar still shows **Private (1)**.
  - **Notes:**

- [ ] `9A30` Choose **Engineering Manager** in the role menu.
  - **Expected:** The top bar's right end still reads "Feature Lead", the account's name.
  - **Notes:**

- [ ] `2CCA` Tick the box in the heading of the table.
  - **Expected:** At the right of the page's heading: **Discard 1 change…** and **Submit 1 change…**.
  - **Notes:**

- [ ] `D85C` Select **Submit 1 change…**.
  - **Expected:**
    - A notification reads "Submitted 1 change."
    - **Private** is gone from the top bar.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-33: Submitting One Change From Its Row

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from DRAFT-32.

**Preconditions:** DRAFT-32's Afterwards done. Signed in with this account. **People** page open.

- [ ] `3D15` Clear the search box above the table, and type `Mariana Metz` in it.
  - **Expected:** A hollow violet dot before her new **Site**.
  - **Notes:**

- [ ] `5B9B` Select the **⋯** button at the end of her row.
  - **Expected:** The menu reads, in order:
    - "Nobody else sees these changes until they're submitted."
    - "Draft: changed"
    - "Site from Corran Quay to Kestrel Bay, by Engineering Operations Manager"
    - **Show details**
    - **Copy link**
    - **Add to timeline**
    - **Submit for approval…**
    - **Discard private change**
    - **Remove person**
  - **Notes:**

- [ ] `A85B` Select **Submit for approval…**.
  - **Expected:**
    - No dialog opens.
    - A notification reads "Submitted 1 change.", with no **Undo**.
    - A yellow dot before her new **Site**.
    - The top bar shows **Private (10)**.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-34: Discarding a Change From a Record's Details

Proved by automated tests in `apps/web/e2e/draft-actions.test.ts`, which discard a change from the menu in its record's details.

### DRAFT-35: Submit Waits for Another's Draft

**Account:** Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`, changed from DRAFT-33.

**Preconditions:** DRAFT-33's Afterwards done. Signed in with this account. **People** page open.

- [ ] `A11B` Select **Views**, then **Show departed**.
  - **Expected:** The item is ticked, and the menu stays open.
  - **Notes:**

- [ ] `057C` Press Esc.
  - **Expected:** People who have left are listed in the table too.
  - **Notes:**

- [ ] `9E3D` Search for `Viktoria Holmberg`.
  - **Expected:**
    - In her first row, her **Position** is after a hollow violet dot, and is semibold, with no yellow.
    - Under her row is a faint yellow row: her name, then another position after a yellow dot.
    - Under that is the light green Live row, with a third position after a green dot.
    - The top bar shows **Private (3)**.
  - **Notes:**

- [ ] `DE98` Point at the hollow violet dot before her **Position**.
  - **Expected:** A tip says what the change is, and ends "Engineering Operations Manager's draft is waiting."
  - **Notes:**

- [ ] `A2CB` Select the **⋯** at the end of her first row.
  - **Expected:**
    - **Submit for approval…** is greyed out.
    - Under it, in small grey text: "Engineering Operations Manager's draft is waiting."
    - **Discard private change** is not greyed out.
  - **Notes:**

- [ ] `8C96` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `2C5F` Select **Private (3)** in the top bar.
  - **Expected:**
    - The **Drafts** page opens, with **Private** chosen beside its title.
    - The row of 'Viktoria Holmberg' has a yellow dot in **Reason**, then words beginning "Engineering Operations Manager's".
  - **Notes:**

- [ ] `AED4` Point at that **Reason**.
  - **Expected:** A tip reads "Engineering Operations Manager's draft is waiting. Submitted", then a day.
  - **Notes:**

- [ ] `C66D` Tick the box in the heading of the table.
  - **Expected:**
    - At the right of the page's heading, **Submit 2 changes…** is not greyed out.
    - Above the table, in grey text: "1 waits for Engineering Operations Manager's draft."
  - **Notes:**

- [ ] `E858` Select **Submit 2 changes…**.
  - **Expected:**
    - A notification reads "Submitted 2 changes. 1 waits for Engineering Operations Manager's draft."
    - The top bar shows **Private (1)**.
  - **Notes:**

### DRAFT-36: Submitting Once the Other Draft Is Approved Asks Which to Keep

**Account:** Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`, the same as DRAFT-35. Step `C538` signs in as another account, and step `4C0A` back.

**Preconditions:** DRAFT-35 done. Signed in with this account. Write down the position after the hollow violet dot and the one after the yellow dot in DRAFT-35 `9E3D`.

- [ ] `C538` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `26B3` Select the **Drafts** page in the left-hand menu, then **To decide** beside the page's title.
  - **Expected:** **To decide** is chosen.
  - **Notes:**

- [ ] `A19C` Search for `Viktoria Holmberg`.
  - **Expected:**
    - Two rows are shown, whose **Record** reads 'Viktoria Holmberg' and 'Simone Jean'.
    - In the row of 'Viktoria Holmberg', **What changes** names the position written down after the yellow dot, not the one after the hollow violet dot.
  - **Notes:**

- [ ] `1FB6` Tick the box before 'Viktoria Holmberg'.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `C7E7` Select **Approve 1 draft…**.
  - **Expected:** A dialog titled "Approve 1 draft?" opens.
  - **Notes:**

- [ ] `B57D` Select **Approve**.
  - **Expected:**
    - A notification says "Approved 1 draft."
    - The row leaves **To decide**.
  - **Notes:**

- [ ] `4C0A` Sign out, and sign in as the Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`.
  - **Expected:** The top bar shows **Private (1)**.
  - **Notes:**

- [ ] `179B` Select **Private (1)** in the top bar.
  - **Expected:** The **Drafts** page opens, with **Private** chosen beside its title.
  - **Notes:**

- [ ] `66C0` Tick the box before 'Viktoria Holmberg'.
  - **Expected:** At the right of the page's heading, **Submit 1 change…** is not greyed out, with no line above the table.
  - **Notes:**

- [ ] `DD93` Select **Submit 1 change…**.
  - **Expected:**
    - A dialog titled "Submit 1 change?" opens.
    - Its first line reads "Someone else also changed Viktoria Holmberg's Position."
    - On the left, the position after the hollow violet dot, with "Private" under it.
    - On the right, the position after the yellow dot, with "Live" under it.
    - **Submit 1 change** is greyed out.
  - **Notes:**

- [ ] `B613` Select **Cancel**.
  - **Expected:** The dialog closes, and the top bar still shows **Private (1)**.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-37: Rejecting the Other Draft Frees the Value

Proved by automated tests in `apps/server/src/submit-lock.test.ts`, which free the value once the other draft is rejected. No test case tries by hand that, after another account rejects that draft, the second account's **Submit 3 changes…** is no longer greyed out and submits all three.
