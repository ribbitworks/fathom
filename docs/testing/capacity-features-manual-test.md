---
title: "Manual Test: Capacity's Features"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/capacity-features*", "apps/web/src/work-rows*", "apps/web/src/team-months*", "apps/web/src/month-grid*", "apps/web/src/capacity-page*", "packages/seed/src/**", "packages/fixtures/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/capacity.md"]
last_updated: "2026-12-15"
---

# Manual Test: Capacity's Features

## Scope

Verifies the **Features** tab of the **Capacity** page:

- How its rows of features and activities by month look, and its count.
- Its feature team headings, with each team's lead and people, in each Draft view.
- Its project and release headings.
- Each month's people and shares, and how far a work falls short of its team size or goes over it.
- The months outside a work's span, and the totals of people.
- Keeping it to the work someone is allocated to.
- Changing a work's month in its cell, with past months read only, and that its rows have no menu.
- Its old address opening it.

The seeded features, activities, feature teams and allocations are listed in [Development Setup](../design/development-setup.md#fictional-data).

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Director:** `engineering.director@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as a page's tabs, the Group by menu, the group heading and the ⋯ menu. This test adds:

- **Span line:** the last line of a month's cell, in red and bold over a faint rule, reading **Short** or **Over** with a number at its right.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### FA-01: The Tab Opens on a Row per Feature and Activity

**Account:** Engineering Director, `engineering.director@fathom.test`; the first test case.

**Preconditions:** Restore the Seed Data has been run. Signed in with this account.

- [ ] `00C3` Select the **Capacity** page in the left-hand menu, then the **Features** tab.
  - **Expected:**
    - Just after the heading, on the same line, the tabs read **People** and **Features**, with **Features** chosen.
    - Above the table, a search box reads "Search", and a **People** button follows it.
    - The table has a **Work** column on the left and a column for each month.
    - The current month is the second month beside the **Work** column, after last month, and its heading is filled, and underlined in red.
  - **Notes:**

- [ ] `032A` Look at the rows in the **Work** column.
  - **Expected:**
    - The features are listed, such as 'Offline Sync' and 'Mobile Approvals'.
    - The activities are listed with their project or release in brackets, such as "General (Crane Control)".
    - Some rows have no one in any month.
  - **Notes:**

- [ ] `05E1` Look at the count at the end of the buttons above the table.
  - **Expected:** It names the current month first, then counts features and activities, such as "Apr 2027: 21 features, 10 activities".
  - **Notes:**

### FA-02: Each Feature Team Heading Names Its Lead and People

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-01.

**Preconditions:** **Capacity** open, with the **Features** tab chosen, the Group by menu's button reading **Group by**, nothing in the search box and no filters.

- [ ] `1123` Open the Group by menu.
  - **Expected:** It offers **None**, **Feature team**, **Project** and **Release**.
  - **Notes:**

- [ ] `11E7` Select **Feature team**.
  - **Expected:**
    - The button reads **Group by: Feature team**.
    - The rows are grouped under the feature teams in order of name.
    - The last group is **No feature team**.
  - **Notes:**

- [ ] `173A` Look at the 'Payments core' group heading.
  - **Expected:**
    - A small teal square comes before 'Payments core'.
    - After the name, its count of features and activities, "3 features, 3 activities".
    - Then "Lead Gilda Effertz · 28 people".
  - **Notes:**

- [ ] `1A99` Look at the 'Platform reliability' group heading.
  - **Expected:**
    - No square comes before its name.
    - After its count, "1 activity", it reads "· 1 person", with no "Lead".
  - **Notes:**

### FA-03: A Month Lists Who Is on the Work, Then Short or Over

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-02.

**Preconditions:** **Capacity** open, with the **Features** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `1C8E` Under the 'Payments core' group, look at the current month's cell in the 'Offline Sync' row.
  - **Expected:**
    - Each person or planned hire allocated is on a line of their own, by name.
    - Each line has a percentage at its right, such as "50%".
  - **Notes:**

- [ ] `2BFA` Under the 'Search and discovery' group, look at the first 'Usage Alerts' row in the current month.
  - **Expected:**
    - After the people, the span line reads **Over**, with a number of people at its right, such as "+13.1".
    - The number has one decimal place, or none when it is whole, such as "+12".
  - **Notes:**

- [ ] `32C7` Point at **Over** in that cell.
  - **Expected:** After a moment, a tip reads "Team size" and a number, then a number and "allocated", such as "Team size 1.1, 14.2 allocated".
  - **Notes:**

- [ ] `4A1E` Find the first 'Usage Alerts' row, and look at its cell in the month after the current one.
  - **Expected:**
    - 'Yara Habel' and the share are in semibold, after a yellow dot.
    - Nobody else in the cell is in semibold.
  - **Notes:**

- [ ] `396A` Under the 'Payments core' group, look at the first 'Release testing' row, 'Release testing (Platform: Harbor 2 LTS)', in the current month.
  - **Expected:**
    - Its span line reads **Short**, with a minus sign and a number of people at its right, such as "−1.3".
    - Pointed at, its tip reads "Team size" and a number, then a smaller number and "allocated".
  - **Notes:**

- [ ] `3C24` Find a row of a done feature or activity, such as 'Audit Export', in a month with people.
  - **Expected:** Its cells list people and their shares, with no span line.
  - **Notes:**

### FA-04: Months Outside a Work's Span Are Shaded

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-03.

**Preconditions:** **Capacity** open, with the **Features** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `3F6A` Scroll along the 'Mobile Approvals' row from the first month to the last.
  - **Expected:**
    - Its months before and after its span are shaded.
    - The months of its span, one quarter, are not.
  - **Notes:**

- [ ] `47E7` Point at a shaded month of the 'Mobile Approvals' row, after the current month.
  - **Expected:**
    - After a moment, a tip reads "Not started: first month" and the first month of its span, before it, or "Ended: last month" and the last one, after it, such as "Ended: last month Mar 2027".
    - The cell has no span line, though it may list people.
  - **Notes:**

### FA-05: Each Group and All Work Total Their People

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-04.

**Preconditions:** **Capacity** open, with the **Features** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `49A4` Scroll down to the end of the 'Payments core' group.
  - **Expected:**
    - The group ends with a row in bold headed **Total, people**.
    - Each of its month cells reads a number to one decimal place, or none when it is whole, such as "2.9" or "6".
  - **Notes:**

- [ ] `4FBE` Scroll the table down.
  - **Expected:**
    - A row headed **All work, people** is at the foot of the table.
    - It stays there as the rows scroll under it, with nothing showing through it.
  - **Notes:**

### FA-06: The Rows Kept to Someone's Work

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-05.

**Preconditions:** **Capacity** open, with the **Features** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `53E0` Select **People**, the button after the search box.
  - **Expected:**
    - A list opens under the button: a box to narrow it, then the people and planned hires allocated, each with a tick box.
    - The list also offers **Nobody allocated** and **Not empty**.
  - **Notes:**

- [ ] `57B3` Tick the first person in the list, and note their name.
  - **Expected:**
    - The table lists only the rows with that person in some month, whichever months are in view.
    - A pill after the buttons reads "Allocated:" and the name noted.
    - The cells still list everyone allocated to the work, not only the person ticked.
    - The count reads how many are shown, such as "Apr 2027: 2 of 21 features".
  - **Notes:**

- [ ] `5A03` Select the **×** on the pill.
  - **Expected:** The table lists every row again, and the pill is gone.
  - **Notes:**

### FA-07: A Work's Month Changed in Its Cell

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-06.

**Preconditions:** **Capacity** open, with the **Features** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `5A2B` Point at a cell in the current month's column that lists people, in a row whose cell in the month before isn't grey.
  - **Expected:** A pencil shows at the cell's right, and only in that cell.
  - **Notes:**

- [ ] `2E96` Point at the same row's cell in the month before.
  - **Expected:**
    - The cell isn't grey, and has no pencil.
    - Its tip reads "Past months can't be changed".
  - **Notes:**

- [ ] `5B94` Select the current month's cell, and press Enter.
  - **Expected:**
    - A panel opens over the cell, titled with the work's name and the month.
    - It lists the month's people, each with their share in a box at the right, then an empty line reading "Add person", dimmed.
    - The first line is shaded grey, and no other line is.
  - **Notes:**

- [ ] `0182` Type the first letters of the name of someone the panel doesn't list.
  - **Expected:** They're listed under **People**, with their month under their name, such as "50% allocated in Dec 2026" or "Not allocated in Dec 2026".
  - **Notes:**

- [ ] `3BCB` Press Enter.
  - **Expected:** The person is added as the panel's last line, at **100%**.
  - **Notes:**

- [ ] `6935` Press Enter.
  - **Expected:**
    - The panel closes.
    - The work's row shows the person from that month on, with a hollow violet dot before their name.
  - **Notes:**

- [ ] `652C` Right-click the row.
  - **Expected:** No menu of Fathom's opens, and the row has no **⋯** button.
  - **Notes:**

### FA-08: The Old Address Opens Features

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-07.

**Preconditions:** **Capacity** open, with the **People** tab chosen.

- [ ] `78BE` In the browser's address bar, replace everything after the host and port with `/capacity?mode=feature-teams`, and press Enter.
  - **Expected:**
    - The page is headed **Capacity**, with **Features** chosen in its tabs.
    - The rows are features and activities.
  - **Notes:**

### FA-09: Work Grouped by Project and by Release

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-08.

**Preconditions:** **Capacity** open, with the **Features** tab chosen, the Group by menu's button reading **Group by**, nothing in the search box and no filters.

- [ ] `9F3A` Select **Project** in the Group by menu.
  - **Expected:**
    - The button reads **Group by: Project**.
    - The headings name each project by its ID, if it has one, then its name, such as **P-2001 Crane Control**.
    - The last group is **No project**.
  - **Notes:**

- [ ] `9C52` Select **Release** in the Group by menu.
  - **Expected:**
    - The button reads **Group by: Release**.
    - The headings name each release after its schedule, such as **Platform: Harbor 1**, with the day it ships.
    - The last group is **No release**.
  - **Notes:**

- [ ] `9E6C` Select **Clear grouping** in the Group by menu.
  - **Expected:** The button reads **Group by**, and the rows are one list.
  - **Notes:**

### FA-10: Feature Team Headings Follow the Draft Menu

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as FA-09.

**Preconditions:** **Capacity** open, with the **Features** tab chosen, **Feature team** chosen in the Group by menu, **Drafts & Live** chosen in the Draft menu, nothing in the search box and no filters.

- [ ] `A4D1` Look at the 'Mobile apps' and 'Search and discovery' group headings.
  - **Expected:**
    - The 'Mobile apps' heading reads "Lead", a yellow dot, then 'Atmananda Ganaka' in semibold.
    - A yellow dot comes before the square of 'Search and discovery'.
  - **Notes:**

- [ ] `A7F3` Point at the yellow dot in the 'Mobile apps' heading.
  - **Expected:** After a moment, a tip reads "Draft: changed from “Sharda Varrier”".
  - **Notes:**

- [ ] `AB26` Select **Drafts applied** in the Draft menu.
  - **Expected:** Both headings keep their names and yellow dots, with 'Atmananda Ganaka' no longer semibold.
  - **Notes:**

- [ ] `AD58` Select **Live only** in the Draft menu.
  - **Expected:**
    - The 'Mobile apps' heading reads "Lead", a green dot, then 'Sharda Varrier'.
    - 'Search and discovery' now reads 'Search', after a green dot.
  - **Notes:**
