---
title: "Manual Test: Releases"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md"]
last_updated: "2026-12-13"
---

# Manual Test: Releases

## Scope

Verifies the Releases page's **Releases** tab: its table and a release's details, its activities, making a release, changing a release's name, ship day and colour as drafts, rejecting a release's draft and submitting it again, and a private change to a release whose draft is waiting. [Schedules](release-schedules-manual-test.md) verifies the **Schedules** tab, [Cycles](release-cycles-manual-test.md) the **Cycles** tab, and [Release Timelines and Links](releases-timeline-manual-test.md) the timeline and the links between the tabs.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Product Manager:** `product.manager@fathom.test`
- **Project Manager:** `project.manager@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data), [Submit](manual-test-basics.md#submit) and [Discard the Private Changes](manual-test-basics.md#discard-the-private-changes).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Private button and the change button. This test adds:

- **Tabs:** the tabs **Releases**, **Cycles** and **Schedules** just after the **Releases** heading, on the same line. The page opens on **Releases**, or on the tab it last showed.
- **Releases table:** the table on the **Releases** tab, under the timeline, with a row for each release. Its columns are **Release**, **Schedule**, **Ships on**, **Cycles**, **Features**, **Activities** and **Status**. Releases that have shipped show only once **Show shipped** is chosen in the **Views** menu.
- **A release's details:** the side panel for the selected release, headed with its name and, under it, its key. Its **Details** rows are **Release**, **Schedule**, **Ships on**, **Cycles**, **Features**, **Activities**, **Status**, **Colour** and **Note**.
- **Pencil:** the change button at the right of a row of **Details**, for **Release**, **Ships on**, **Cycles** and **Colour**.
- **A release's ⋯ menu:** the ⋯ menu of a release's row. The **⋯** at the top of the release's side panel opens the same menu.
- **Timeline:** the section headed **Timeline** above the table, with the zoom buttons **All**, **Year**, **6 months**, **Quarter**, **Month**, **Week** and **Days** at its top right.
  - It has a row for each schedule the table lists, named on the left, with each release as a strip of its colour and a diamond on the day it ships, over the schedule's cycles, which are drawn faint.
- **Seeded dates in this test:** 'Lantern 3' is the 'Field Apps' release two cycles after the current one. The examples after "such as" are as the seed data is when added on 17 November 2026.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

To run the test again, start again from Restore the Seed Data.

### Part 1: The Releases Tab With the Seed Data

#### REL-37: The Releases Tab Shows Each Release

**Account:** Product Manager, `product.manager@fathom.test`; the first test case.

**Preconditions:** Restore the Seed Data run, then signed in with this account.

- [ ] `F2C3` Select the **Releases** page in the left-hand menu.
  - **Expected:**
    - **Releases** is the tab chosen.
    - At the top right, the Export button, an arrow pointing down onto a line, is just before **New release**.
    - The table's columns are, in order: **Release**, **Schedule**, **Ships on**, **Cycles**, **Features**, **Activities** and **Status**.
    - The rows show as one list, with no headings.
  - **Notes:**

- [ ] `E4CC` Select **Group by** above the table, then **Schedule**.
  - **Expected:**
    - The button reads **Group by: Schedule**.
    - The rows are under the headings 'Platform', 'Patches' and 'Field Apps'.
  - **Notes:**

- [ ] `C42A` Read the rows under 'Field Apps'.
  - **Expected:**
    - 'Lantern 2' and 'Lantern 3' are listed, in that order.
    - The **Ships on** day of 'Lantern 2' is later than the last day of its last cycle.
  - **Notes:**

- [ ] `9E90` Read the row for 'Harbor 3', under 'Platform'.
  - **Expected:**
    - **Ships on** is a day, and **Cycles** names its first and last cycles, such as "27.2 to 28.1".
    - **Ships on** and **Cycles** each have a yellow dot before them.
    - **Status** is blank.
  - **Notes:**

- [ ] `6E0B` Read the light green **Live** row under the row for 'Harbor 3'.
  - **Expected:** Its **Ships on** and **Cycles** show an earlier day and earlier cycles than the row above.
  - **Notes:**

**Afterwards:** Open the **Views** menu above the table and select **Clear view**.

#### REL-38: A Release's Details Show Its Note

**Account:** Product Manager, `product.manager@fathom.test`, the account REL-37 ended with.

**Preconditions:** **Releases** page selected again in the left-hand menu, so the **Releases** tab shows with no filter, in one list, and shipped releases hidden.

- [ ] `EC21` Select the details button at the right of the first cell of the row for 'Harbor 2 LTS'.
  - **Expected:**
    - The side panel opens, headed 'Harbor 2 LTS'.
    - Under **Details**, the rows are, in order: **Release**, **Schedule**, **Ships on**, **Cycles**, **Features**, **Activities**, **Status**, **Colour** and **Note**.
    - **Status** reads "Not shipped", and **Schedule** reads 'Platform'.
    - **Note** shows the release's whole note.
  - **Notes:**

#### REL-39: A Release Is Added to a Schedule Chosen

**Account:** Product Manager, `product.manager@fathom.test`, the account REL-38 ended with.

**Preconditions:** **Releases** page open on the **Releases** tab.

- [ ] `6B37` Select **New release**.
  - **Expected:** A dialog opens whose first field is **Schedule**.
  - **Notes:**

- [ ] `35C5` Choose 'Platform' in **Schedule**.
  - **Expected:** **First cycle** and **Last cycle** offer Platform's cycles.
  - **Notes:**

- [ ] `864E` Type `Fictional Harbor` in **Name**.
  - **Expected:** The name is in the field.
  - **Notes:**

- [ ] `3D01` Choose the cycle of the quarter after this quarter in **First cycle**, such as '27.1'.
  - **Expected:**
    - **First cycle** and **Last cycle** both read that cycle.
    - The dialog shows no problem.
  - **Notes:**

- [ ] `EA8F` Select **Make release**.
  - **Expected:**
    - The dialog closes, and a notification says "Drafted the new release."
    - `Fictional Harbor` is listed, its **Schedule** reading 'Platform', with a hollow violet dot in its slot.
    - Its details are open beside the table.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

#### REL-40: A Role That Can't Change Releases Sees No Pencils

Covered by [REL-35](release-schedules-manual-test.md#rel-35-a-role-that-cant-change-schedules-sees-no-pencils), which checks that a role that can't change a record sees no pencils in its details.

#### REL-50: A Release's Activities

**Account:** Product Manager, `product.manager@fathom.test`, the account REL-39 ended with.

**Preconditions:** Run after REL-39. **Releases** page open, **Releases** tab chosen, with no side panel open.

- [ ] `8F80` Look at the **Activities** cell of the row for 'Harbor 2 LTS'.
  - **Expected:** The cell reads 'Release testing'.
  - **Notes:**

- [ ] `7B18` Select the details button at the right of the first cell of the row for 'Harbor 2 LTS'.
  - **Expected:**
    - The side panel lists 'Release testing' under **Activities**, after **Features**.
    - **Activities**, the row's name, is a link, and **Add activity** is under the list.
  - **Notes:**

- [ ] `1C5F` Select 'Release testing' under **Activities**.
  - **Expected:**
    - The **Activities** page opens.
    - The side panel of 'Release testing' is beside the table, its **Release** 'Platform: Harbor 2 LTS'.
  - **Notes:**

- [ ] `EEC1` Select the browser's back button.
  - **Expected:** The details of 'Harbor 2 LTS' show on **Releases**.
  - **Notes:**

- [ ] `81B5` Select **Activities**, the row's name.
  - **Expected:**
    - The **Activities** page opens.
    - The table shows only 'Release testing'.
  - **Notes:**

- [ ] `F5EC` Select the browser's back button.
  - **Expected:** The details of 'Harbor 2 LTS' show on **Releases**.
  - **Notes:**

- [ ] `054A` Select **Add activity**.
  - **Expected:**
    - A second panel, headed **New activity**, opens under the details of 'Harbor 2 LTS', on **Releases**.
    - **Release** reads 'Platform: Harbor 2 LTS'.
    - **Project** reads **None**.
  - **Notes:**

- [ ] `FEB0` Type `Fictional Sign-off` in **Name**.
  - **Expected:** The name is in the field.
  - **Notes:**

- [ ] `D559` Select **Add**.
  - **Expected:**
    - The **New activity** panel closes, and focus is on **Add activity**.
    - `Fictional Sign-off` is listed under **Activities** in the details of 'Harbor 2 LTS'.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

### Part 2: Changing a Release

#### REL-12: A Release Is Changed by a Draft

**Account:** Product Manager, `product.manager@fathom.test`, the account REL-50 ended with.

**Preconditions:** Run after REL-50. **Releases** page selected again in the left-hand menu.

- [ ] `285E` Select the details button at the right of the first cell of the row for 'Lantern 3'.
  - **Expected:**
    - The side panel opens, headed 'Lantern 3'.
    - Under the name, its key reads "#RELEASE-" and a number.
  - **Notes:**

- [ ] `3F25` Select the pencil at the right of the **Release** row.
  - **Expected:**
    - A dialog titled "Rename Lantern 3" opens.
    - Its one field, **Name**, holds 'Lantern 3'.
  - **Notes:**

- [ ] `3CA7` Replace the name with `Lantern Three`.
  - **Expected:** The **Name** box holds `Lantern Three`.
  - **Notes:**

- [ ] `43E8` Select **Save**.
  - **Expected:**
    - The dialog closes, and a notification says "Drafted the change to the release."
    - The side panel's heading shows a hollow violet dot before `Lantern Three`.
    - In the table, the row's **Release** shows a hollow violet dot before `Lantern Three`.
  - **Notes:**

- [ ] `3E52` Run Submit.
  - **Expected:** The dot before `Lantern Three`, in the table and the panel's heading, is now solid yellow.
  - **Notes:**

#### REL-13: A Rejected Draft Says Why It Was Rejected

**Account:** Project Manager, `project.manager@fathom.test`, changed from REL-12.

**Preconditions:** Run after REL-12. Signed in with this account. **Releases** page open from the left-hand menu.

- [ ] `E857` Select the **⋯** at the right of the first cell of the row for `Lantern Three`, then **Reject draft…**.
  - **Expected:**
    - A dialog titled "Reject 1 draft?" opens.
    - It has a **Reason** box.
  - **Notes:**

- [ ] `EC7D` Type `Keep the old name` in **Reason**.
  - **Expected:** The **Reason** box holds `Keep the old name`.
  - **Notes:**

- [ ] `784C` Select **Reject**.
  - **Expected:**
    - A notification says "Rejected 1 draft."
    - In the table, `Lantern Three` has no dot.
  - **Notes:**

#### REL-14: A Rejected Draft Goes Back to Its Maker to Submit Again

**Account:** Product Manager, `product.manager@fathom.test`, changed from REL-13.

**Preconditions:** Run after REL-13. Signed in with this account. **Releases** page open from the left-hand menu.

- [ ] `331A` Select the **⋯** at the right of the first cell of the row for `Lantern Three`.
  - **Expected:**
    - Its draft section is headed by a red dot in a ring and "Rejected".
    - Under the heading, it reads "Reason: Keep the old name".
    - It offers **Submit for approval…** and **Discard private change**.
  - **Notes:**

- [ ] `6DE5` Select **Submit for approval…**.
  - **Expected:**
    - A notice reads "Submitted 1 change."
    - In the table, a yellow dot is before `Lantern Three` again.
  - **Notes:**

#### REL-17: A Release Ships on a Day of Its Own

**Account:** Product Manager, `product.manager@fathom.test`, the account REL-14 ended with.

**Preconditions:** Run after REL-14. **Releases** page open, with no side panel open.

- [ ] `1179` Select the details button at the right of the first cell of the row for `Lantern Three`.
  - **Expected:** The side panel opens, headed by a yellow dot and `Lantern Three`.
  - **Notes:**

- [ ] `DC88` Select the pencil at the right of the **Ships on** row.
  - **Expected:**
    - A dialog titled "Change when Lantern Three ships" opens, with only a **Ships on** field, which is empty.
    - The field shows, in grey, the last day of the release's cycle, then "(end of", the cycle's name and ")", such as "Dec 31, 2027 (end of FA27.2)".
  - **Notes:**

- [ ] `DED5` Type the day a month after that one in **Ships on**, as its digits, such as `20280131`.
  - **Expected:**
    - **Ships on** shows that day, such as `2028-01-31`.
    - The line under it starts "Ships".
  - **Notes:**

- [ ] `C5B2` Select **Save**.
  - **Expected:**
    - The dialog closes, and a notification says "Drafted the change to the release."
    - **Ships on** in the side panel reads the day typed, such as "Jan 31, 2028", after a hollow violet dot.
  - **Notes:**

- [ ] `9792` Select **All** at the top right of the timeline.
  - **Expected:** In the row for 'Field Apps', a dashed line runs from the right end of the strip of `Lantern Three` to its diamond, on the day typed.
  - **Notes:**

- [ ] `5D17` Select the **⋯** at the right of the first cell of the row for `Lantern Three`, then **Discard private change**.
  - **Expected:**
    - The row reads 'Lantern 3', with no dot.
    - Its **Ships on** is the last day of its cycle again, such as "Dec 31, 2027".
    - On the timeline, its diamond is under the right end of its strip, with no dashed line.
  - **Notes:**

#### REL-22: A Release's Colour Is Chosen in Its Dialog

**Account:** Product Manager, `product.manager@fathom.test`, the account REL-17 ended with.

**Preconditions:** Run after REL-17. **Releases** page open, with the details of 'Lantern 3' open beside the table.

- [ ] `962F` Select the pencil at the right of the **Colour** row.
  - **Expected:**
    - A dialog titled "Change the colour of Lantern 3" opens.
    - Its one field, **Colour**, reads "Lime", with a lime square before it.
  - **Notes:**

- [ ] `2CB3` Open **Colour**.
  - **Expected:**
    - The list offers "Sea (default)", then "Indigo", "Violet", "Grape", "Pink", "Red", "Orange", "Yellow", "Lime", "Green" and "Teal".
    - Each has a square of its colour.
  - **Notes:**

- [ ] `50B5` Select **Teal**.
  - **Expected:** **Colour** reads "Teal", with a teal square before it.
  - **Notes:**

- [ ] `CE70` Select **Save**.
  - **Expected:**
    - The dialog closes, and a notification says "Drafted the change to the release."
    - In the side panel, **Colour** reads "Teal", after a hollow violet dot.
    - In the table, the square before 'Lantern 3' is teal.
    - On the timeline, the strip of 'Lantern 3' is teal.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

#### REL-51: A Column Is Added to Releases and Filled In

**Account:** Product Manager, `product.manager@fathom.test`, the account REL-22 ended with.

**Preconditions:** Run after REL-22. **Releases** page open on the **Releases** tab, with no side panel open.

- [ ] `4FEE` Select **New column**, at the right of the page's heading.
  - **Expected:** A dialog titled "New column" opens, with the cursor in **Name**.
  - **Notes:**

- [ ] `91AB` Type `Theme` and select **Add column**.
  - **Expected:**
    - The dialog closes.
    - The table's last column is headed **Theme**, after a hollow violet dot.
  - **Notes:**

- [ ] `BD86` Select the details button at the right of the first cell of the row for 'Lantern 3'.
  - **Expected:** The side panel ends in a section headed **Columns**, with one row, **Theme**, reading "None".
  - **Notes:**

- [ ] `4EA9` Select the pencil at the right of the **Theme** row, type `Quieter alerts` and press Enter.
  - **Expected:**
    - The row reads "Quieter alerts", after a hollow violet dot.
    - In the table, the **Theme** cell of 'Lantern 3' reads the same.
  - **Notes:**

- [ ] `BE82` Select **New release**.
  - **Expected:** The dialog ends in a section headed **Columns**, with one field, **Theme**.
  - **Notes:**

**Afterwards:** Close the dialog, then run Discard the Private Changes.

#### REL-27: A Release's Note Is Written Beside Its Details

Covered by [PROJECT-07](project-manager-workflows-manual-test.md#project-07-a-release-is-made-with-a-note) in Project Manager Workflows, which writes a release's note from **Add note…** in its row's ⋯ menu.

#### REL-52: A Private Change Keeps the Waiting Draft in View

**Account:** Product Manager, `product.manager@fathom.test`, the account REL-51 ended with.

**Preconditions:** Run after REL-51. **Releases** page selected again in the left-hand menu, on the **Releases** tab.

- [ ] `135A` Select the details button at the right of the first cell of the row for 'Harbor 3'.
  - **Expected:** The side panel opens, headed 'Harbor 3'.
  - **Notes:**

- [ ] `C461` Select the pencil at the right of the **Release** row.
  - **Expected:** A dialog titled "Rename Harbor 3" opens.
  - **Notes:**

- [ ] `9037` Replace the name with `Harbor Three`.
  - **Expected:** The **Name** box holds `Harbor Three`.
  - **Notes:**

- [ ] `CA46` Select **Save**.
  - **Expected:**
    - The dialog closes, and a notification says "Drafted the change to the release."
    - In the table, the first row for the release reads `Harbor Three`, after a hollow violet dot. Its **Ships on** is a day, such as "Jun 30, 2028", after a yellow dot.
    - Under it, a faint yellow row reads 'Harbor 3', with no dot before the name, and the same **Ships on**, after a yellow dot.
    - Under that, a light green row reads 'Harbor 3', after a green dot, with an earlier **Ships on**, such as "Dec 31, 2027".
  - **Notes:**

- [ ] `7FB0` Select the **People** page in the left-hand menu, then the **Releases** page, then the **Releases** tab.
  - **Expected:** The same three rows show, in the same order, with the same names and days.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.
