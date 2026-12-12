---
title: "Manual Test: Private Changes"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-12"
---

# Manual Test: Private Changes

## Scope

Verifies:

- That changes are private, seen only by the person who made them, until they're submitted.
- That the top bar's **Private** opens them on the **Drafts** page, where they are submitted or discarded all at once.
- That submitting leaves the changes the role in use can't make.
- That one record's change is submitted from its row's menu and discarded from the menu in its details.
- That Submit waits while someone else's draft of the same value waits, and goes once that draft is approved or rejected.

[Drafts](drafts-manual-test.md) verifies drafts on the People and Lists pages, and [Drafts Page](drafts-page-manual-test.md) submitting and discarding chosen changes on the Drafts page.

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
  - **Expected:**
    - It shows **Private (11)**, after a hollow violet dot.
  - **Notes:**

- [ ] `3DBD` Select **Private (11)**.
  - **Expected:**
    - The **Drafts** page opens, with **Private** chosen beside its title.
    - The table has 11 rows, among them three whose **State** reads **Private**: 'Laptop in Equipment', 'Equipment' and 'Mariana Metz'.
    - The top bar still shows **Private (11)**.
  - **Notes:**

- [ ] `DA47` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `D8C1` Type `Mariana Metz` in the search box above the table.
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

- [ ] `40D2` Type `Mariana Metz` in the search box.
  - **Expected:**
    - Her **Site** has no dot before it.
    - Her **Site** cell is not yellow.
    - The top bar shows no **Private** button.
  - **Notes:**

### DRAFT-17: Changing a Submitted Draft Keeps Others Seeing It as Submitted

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from DRAFT-15. Step `A1FC` signs in as another account.

**Preconditions:** Signed in with this account. **People** page open.

- [ ] `49A5` Clear the search box, and type `E10002` in it.
  - **Expected:** The table shows the row whose **ID** is `E10002`.
  - **Notes:**

- [ ] `84D8` Select that person's **ID** cell, type `E20002`, and press Enter.
  - **Expected:**
    - The cell reads `E20002`.
    - A hollow violet dot is before it.
    - The cell is semibold, not yellow.
    - The top bar shows **Private (12)**.
  - **Notes:**

- [ ] `A1FC` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `47E4` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `4E79` Clear the search box, and type `E10002` in it.
  - **Expected:**
    - The row still reads `E10002`.
    - No dot before `E10002`.
  - **Notes:**

### DRAFT-18: Submitting Shows the Changes to Everyone

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from DRAFT-17. Step `A2AB` signs in as another account.

**Preconditions:** DRAFT-17 done. Signed in with this account. **People** page open.

- [ ] `E65D` Select **Private (12)** in the top bar.
  - **Expected:** The **Drafts** page opens, with **Private** chosen beside its title.
  - **Notes:**

- [ ] `A4EF` Tick the box in the heading of the table.
  - **Expected:** At the right of the page's heading: **Discard 12 changes…** and **Submit 12 changes…**.
  - **Notes:**

- [ ] `718F` Select **Submit 12 changes…**.
  - **Expected:**
    - A notice reads "Submitted 12 changes."
    - **Private** is gone from the top bar.
  - **Notes:**

- [ ] `5DB8` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `FA4F` Clear the search box, and type `Mariana Metz` in it.
  - **Expected:** A yellow dot before her new **Site**.
  - **Notes:**

- [ ] `A2AB` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `54CE` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `450E` Clear the search box, and type `Mariana Metz` in it.
  - **Expected:**
    - A yellow dot before her new **Site**
    - The **Site** cell yellow
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-19: Discarding Every Private Change at Once

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from DRAFT-18.

**Preconditions:** Signed in with this account. **People** page open.

- [ ] `C839` Select **Private (11)** in the top bar.
  - **Expected:** The **Drafts** page opens, with **Private** chosen beside its title.
  - **Notes:**

- [ ] `A2F1` Tick the box in the heading of the table.
  - **Expected:** At the right of the page's heading: **Discard 11 changes…** and **Submit 11 changes…**.
  - **Notes:**

- [ ] `711C` Select **Discard 11 changes…**.
  - **Expected:**
    - A dialog titled "Discard 11 changes?" opens.
    - It reads "The chosen changes are discarded. This cannot be undone."
  - **Notes:**

- [ ] `AB77` Select **Discard**.
  - **Expected:**
    - A notice reads "Discarded 11 changes."
    - **Private** is gone from the top bar.
  - **Notes:**

### DRAFT-32: Submitting Leaves Changes the Role in Use Can't Make

**Account:** Feature Lead, `feature.lead@fathom.test`, changed from DRAFT-19.

**Preconditions:** Signed in with this account. **Projects** page open from the left-hand menu, on the **Projects** tab.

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
    - A notice reads "Nothing was submitted. 1 change needs another role."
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
    - A notice reads "Submitted 1 change."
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
  - **Expected:** The menu's items are, in order:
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
    - A notice reads "Submitted 1 change.", with no **Undo**.
    - A yellow dot before her new **Site**.
    - The top bar shows **Private (10)**.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-34: Discarding a Change From a Record's Details

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-33.

**Preconditions:** DRAFT-33's Afterwards done. Signed in with this account. **People** page open.

- [ ] `05E2` Clear the search box above the table, and type `Mariana Metz` in it.
  - **Expected:** A hollow violet dot before her new **Site**.
  - **Notes:**

- [ ] `10DC` Select the details button in her row.
  - **Expected:**
    - A side panel opens, headed 'Mariana Metz'.
    - A **⋯** button is just before the **×** at its top right.
  - **Notes:**

- [ ] `830B` Select that **⋯** button.
  - **Expected:** The menu's items are, in order:
    - **Copy link**
    - **Submit for approval…**
    - **Discard private change**
    - **Remove person**
  - **Notes:**

- [ ] `53E2` Select **Discard private change**.
  - **Expected:**
    - The side panel stays open.
    - Her **Site** has no mark before it, in the table and in the side panel.
    - The top bar shows **Private (10)**.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-35: Submit Waits for Another's Draft

**Account:** Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`. The seed data gives this account a private change to Viktoria Holmberg's **Position**, and the Workforce Administrator a submitted one to the same value since.

**Preconditions:** DRAFT-34's Afterwards done. Signed in with this account. **People** page open.

- [ ] `A11B` Select **Views**, then **Show departed**. Clear the search box above the table, and type `Viktoria Holmberg` in it.
  - **Expected:**
    - Her **Position** is after a hollow violet dot, and is semibold, with no yellow.
    - Under her row is a faint yellow row: her name, then another position after a yellow dot.
    - Under that is the light green Live row, with a third position after a green dot.
    - The top bar shows **Private (3)**.
  - **Notes:**

- [ ] `DE98` Point at the violet ring before her **Position**.
  - **Expected:** A tip says what the change is, and ends "Engineering Operations Manager's draft is waiting."
  - **Notes:**

- [ ] `A2CB` Select the **⋯** at the end of her first row.
  - **Expected:**
    - **Submit for approval…** is greyed out.
    - Under it, in small grey text: "Engineering Operations Manager's draft is waiting."
    - **Discard private change** is not greyed out.
  - **Notes:**

- [ ] `8C96` Press Escape.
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

- [ ] `E2E4` Tick the box before 'Viktoria Holmberg'.
  - **Expected:**
    - At the right of the page's heading, **Submit 1 change…** is greyed out.
    - Above the table, in grey text: "Engineering Operations Manager's draft is waiting."
  - **Notes:**

- [ ] `4BC7` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows, with `Viktoria Holmberg` in the search box.
  - **Notes:**

- [ ] `2C64` Clear the search box above the table, and type `Viktoria Holmberg` in it.
  - **Expected:**
    - Her **Position** is still after a hollow violet dot, and is semibold.
    - Under her row is the faint yellow row, with the other position after a yellow dot.
  - **Notes:**

### DRAFT-36: Submitting Once the Other Draft Is Approved Asks Which to Keep

**Account:** Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`, the same as DRAFT-35. Step `C538` signs in as another account, and step `4C0A` back.

**Preconditions:** DRAFT-35 done. Signed in with this account. Write down the position after the violet ring and the one after the yellow dot in DRAFT-35 `A11B`.

- [ ] `C538` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `26B3` Select the **Drafts** page in the left-hand menu, then **To decide** beside the page's title.
  - **Expected:** **To decide** is chosen.
  - **Notes:**

- [ ] `A19C` Search for `Viktoria Holmberg`.
  - **Expected:** Two rows are shown, whose **Record** reads 'Viktoria Holmberg' and 'Simone Jean'.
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
    - On the left, the position after the violet ring, with "Private" under it.
    - On the right, the position after the yellow dot, with "Live" under it.
    - **Submit 1 change** is greyed out.
  - **Notes:**

- [ ] `B613` Select **Cancel**.
  - **Expected:** The dialog closes, and the top bar still shows **Private (1)**.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-37: Rejecting the Other Draft Frees the Value

**Account:** Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`, the same as DRAFT-36. Step `C903` signs in as another account, and step `973C` back.

**Preconditions:** DRAFT-36's Afterwards done. Signed in with this account.

- [ ] `C903` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `A048` Select the **Drafts** page in the left-hand menu, then **To decide** beside the page's title.
  - **Expected:** **To decide** is chosen.
  - **Notes:**

- [ ] `E793` Search for `Viktoria Holmberg`.
  - **Expected:** Two rows are shown, whose **Record** reads 'Viktoria Holmberg' and 'Simone Jean'.
  - **Notes:**

- [ ] `8BDE` Tick the box before 'Viktoria Holmberg'.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `D77D` Select **Reject…**.
  - **Expected:** A dialog titled "Reject 1 draft?" opens, with a **Reason** box.
  - **Notes:**

- [ ] `20A8` Type `Fictional reason: Keep her position until the review.` in **Reason**.
  - **Expected:** **Reason** reads `Fictional reason: Keep her position until the review.`
  - **Notes:**

- [ ] `986E` Select **Reject**.
  - **Expected:**
    - A notification says "Rejected 1 draft."
    - The row leaves **To decide**.
  - **Notes:**

- [ ] `973C` Sign out, and sign in as the Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`.
  - **Expected:** The top bar shows **Private (3)**.
  - **Notes:**

- [ ] `F035` Select **Private (3)** in the top bar.
  - **Expected:** The **Drafts** page opens, with **Private** chosen beside its title.
  - **Notes:**

- [ ] `B78A` Tick the box in the heading of the table.
  - **Expected:** At the right of the page's heading, **Submit 3 changes…** is not greyed out, with no line above the table.
  - **Notes:**

- [ ] `25B5` Select **Submit 3 changes…**.
  - **Expected:**
    - A notification reads "Submitted 3 changes."
    - **Private** is gone from the top bar.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.
