---
title: "Manual Test: Capacity"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**", "packages/fixtures/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/capacity.md"]
last_updated: "2026-12-17"
---

# Manual Test: Capacity

## Scope

Verifies the Capacity page's tabs, switching between them, and its link to the planning settings, which have their own [Planning Settings](planning-settings-manual-test.md) test:

- People, the table of allocations by month:
  - Its over- and under-allocated months, planned hires, and the capacity totals of each group and of everyone.
  - Grouping by what each is allocated to: each feature's and activity's heading with its hours, its Allocated row, and no load marks on its rows.
  - The page left out of the menu for a role that sees no tab, and open to a Feature Lead.
  - The count of people and planned hires, in the month the grid was moved to.
  - The rows kept to those over or under from the Views menu, and the rows kept to what someone is allocated to in any month.
  - Work allocated outside someone's employment, and the rows kept to it.
  - Allocating someone from a row's menu, changing a month's allocations in its cell, with past months read only, and changing or ending an allocation from its details.
  - Submitting those changes, then approving and rejecting them from a row's menu and the Draft menu.
  - A private change over a waiting allocation draft, under each Draft view.
- Features, which has its own [Capacity's Features](capacity-features-manual-test.md) test.

The seeded allocations are listed in [Development Setup](../design/development-setup.md#fictional-data).

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Director:** `engineering.director@fathom.test`.
- **Engineering Manager:** `engineering.manager@fathom.test`.
- **Feature Lead:** `feature.lead@fathom.test`.
- **Team Member:** `team.member@fathom.test`.

## Common Procedures

[Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database), from Manual Test Basics.

## Terms

As [Manual Test Basics](manual-test-basics.md#terms) sets out, such as a page's tabs, and:

- **Total row:** in **People**, a row in bold at the end of each group, headed **Total, person-months** in the **Person** column, and one at the foot of the table, headed **Organization, person-months**.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### CAP-01: The Settings Read Only

Moved to [Planning Settings](planning-settings-manual-test.md#pset-01-the-settings-read-only).

### CAP-02: A Change Drafted, Undone and Submitted

Moved to [Planning Settings](planning-settings-manual-test.md#pset-02-a-change-drafted-undone-and-submitted).

### CAP-03: A Value Refused

Proved by automated tests in `apps/web/src/planning-settings-page.test.tsx`.

### CAP-05: The Change in the Change History

Moved to [Planning Settings](planning-settings-manual-test.md#pset-08-the-change-in-the-change-history).

### CAP-06: Each Tab for a Role That Sees Them All

**Account:** Engineering Manager, `engineering.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account.

- [ ] `D8F5` Select the **Capacity** page in the left-hand menu, then the **People** tab.
  - **Expected:**
    - Just after the heading, on the same line, the tabs read **People** and **Features**.
    - **People** is chosen in the tabs.
    - At the right of the heading, on the same line, are an Export button, a downward arrow, and a **Planning settings** link, with no outline.
    - Above the table, in order: a search box, **Allocations**, the Draft menu's button reading **Drafts & Live**, **Group by**, **Views** and the count, such as "Dec 2026: 135 people, 3 planned hires", then, at the right end, **Metrics**.
    - Under the buttons, the strip of quarters, with **‹** before it, and **›** and **Today** after it.
    - The current month is the second month beside the **Person** column, after last month, and its heading is filled blue and underlined in red.
  - **Notes:**

- [ ] `F7F1` Select **Planning settings** at the right of the heading.
  - **Expected:**
    - The page is headed **Planning settings**.
    - The planning settings show under **Working time** and **Forecasts**.
    - No row has a change button.
  - **Notes:**

- [ ] `6E10` Select the **Capacity** page in the left-hand menu.
  - **Expected:** The page is headed **Capacity**, with **People** chosen in the tabs.
  - **Notes:**

### CAP-07: People Shows Each Feature With Its Percentage

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-06.

**Preconditions:** **Capacity** open, with the **People** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `8FAB` Scroll down to the 'Payments core' group.
  - **Expected:** Under the 'Payments core' group, cells list features and any activities, each on a line of its own with its percentage at the right, such as "50%".
  - **Notes:**

- [ ] `61EC` Under the 'Mobile apps' group, look at the current month's cell in the 'Branson O'Keefe' row.
  - **Expected:**
    - It lists 'Barcode Scanning' and 'Signature Capture', each after a small coloured square.
    - The two percentages add up to 100%.
    - No line follows the two features.
  - **Notes:**

### CAP-08: Over- and Under-Allocated Months Stand Out

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-07.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box, no filters, and neither **Over** nor **Under** ticked in the **Views** menu.

- [ ] `CBFE` In the current month's column, find a cell whose last line reads "Over", such as that of 'Silje Holm-Schrøder', and one whose last line reads "Under", such as that of 'Lorenza Thiel'.
  - **Expected:**
    - "Over" is red and bold, with how far over a whole month at the right, such as "+25%".
    - "Under" is red and bold, with how far under a whole month at the right, such as "−50%".
  - **Notes:**

- [ ] `5A0E` Hold the pointer over "Over".
  - **Expected:** After a moment, a tooltip shows "Total" and the month's percentages added up, such as "Total 125%".
  - **Notes:**

### CAP-09: Planned Hires Have Rows of Their Own

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-08.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `B36D` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `4CD5` Search for `Payments tester`, and note the month of the date in its **Start** column.
  - **Expected:**
    - One row is listed for 'Payments tester'.
    - Its **Start** holds a date, followed by a small grey **Expected** box.
  - **Notes:**

- [ ] `7C51` Select the **Capacity** page in the left-hand menu, then the **People** tab.
  - **Expected:**
    - **People** is chosen in the tabs.
    - The Group by menu's button reads **Group by**, naming no grouping.
  - **Notes:**

- [ ] `B241` Select **Feature team** in the Group by menu.
  - **Expected:** **Group by: Feature team** shows.
  - **Notes:**

- [ ] `AD30` Search for `Payments tester`.
  - **Expected:** 'Payments tester' is listed under 'Payments core', and again under **No feature team** for the months after its allocation ends, each row with its own **Total, person-months** row.
  - **Notes:**

- [ ] `1F82` Look along the row under 'Payments core' from its first month to the right.
  - **Expected:**
    - The cells before the month noted in step `4CD5` are shaded.
    - For six months from that month, cells list 'Mobile Approvals' with "100%".
    - The cells after those six months are empty.
  - **Notes:**

- [ ] `D9A6` Search for `TBD`.
  - **Expected:**
    - Two planned hires with no name and a temporary ID are listed by their position and ID, "SDET, TBD-5" and "Engineering Manager, TBD-3", in grey italics.
    - Both are under **No feature team**, and under no other group.
    - Their cells read "Not allocated" from the current month on.
  - **Notes:**

**Afterwards:** Empty the search box.

### CAP-10: Each Group and Everyone Total Their Capacity

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-09.

**Preconditions:** **Capacity** open, with the **People** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `565B` Scroll down to the end of the 'Payments core' group.
  - **Expected:**
    - The group ends with a total row.
    - Each of its month cells reads two numbers, such as "4.25 of 5".
    - Under them is a percentage, such as "85%", in bold.
  - **Notes:**

- [ ] `7D6D` Scroll the table down.
  - **Expected:**
    - A total row headed **Organization, person-months** is at the foot of the table.
    - It stays there as the rows scroll under it.
    - Nothing shows through it.
  - **Notes:**

- [ ] `F4F7` Select **Clear grouping** in the Group by menu.
  - **Expected:**
    - No group ends with a total row.
    - The **Organization, person-months** row is still at the foot.
  - **Notes:**

### CAP-11: The Totals Count Only the Rows Shown

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-10.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `8DC9` Select **Metrics**.
  - **Expected:** The Metrics panel opens beside the table, and gives a number of people and a number of planned hires, such as "141 people and 10 planned hires with drafts".
  - **Notes:**

- [ ] `68AE` Search for `Payments tester`.
  - **Expected:**
    - One row is listed, named 'Payments tester'.
    - The count reads "0 of" and the number of people, such as "Dec 2026: 0 of 135 people".
    - In the **Organization, person-months** row, the cells before the month its allocations start are empty.
    - For six months from that month, each reads "1 of 1" and "100%".
    - After those six months, each reads "0 of 1" and "0%".
  - **Notes:**

- [ ] `9D78` Hold the pointer over the cell of the **Organization, person-months** row in the month the allocations of 'Payments tester' start.
  - **Expected:** After a moment, a tooltip reads "1 of 1 person-month allocated: 100%".
  - **Notes:**

**Afterwards:** Empty the search box, and select **Metrics** to close its panel.

### CAP-12: Someone Who Left a Team Has a Row for Each Part

Proved by automated tests in `apps/web/src/allocation-months.test.tsx`.

### CAP-13: Someone Has a Row Under Each Manager They Reported To

Proved by automated tests in `apps/web/src/allocation-months.test.tsx` and `apps/server/src/data/team-months.test.ts`.

### CAP-14: A Team Member Has Capacity

**Account:** Team Member, `team.member@fathom.test`, changed from CAP-11.

**Preconditions:** Signed in with this account.

- [ ] `3C47` Look at the **People** section of the left-hand menu.
  - **Expected:** It shows **People**, **Org chart** and **Capacity**.
  - **Notes:**

### CAP-15: A Draft Approved, Then Followed on Features

Moved to [Planning Settings](planning-settings-manual-test.md#pset-09-a-draft-approved-then-followed-on-features).

### CAP-16: The Count Follows the Month Gone To

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from CAP-14.

**Preconditions:** Signed in with this account. Select the **Capacity** page in the left-hand menu, then the **People** tab, with no grouping, nothing in the search box and no filters, then select **Today**.

- [ ] `C4E1` Look at the count at the end of the buttons above the table, and note it.
  - **Expected:** It names the current month first, then counts people and planned hires, such as "Dec 2026: 135 people, 3 planned hires".
  - **Notes:**

- [ ] `9F25` Select the first quarter in the strip of quarters.
  - **Expected:**
    - The table scrolls to the start of that quarter.
    - The count starts with the quarter's first month, such as "Oct 2025:".
    - It counts no planned hires.
  - **Notes:**

- [ ] `6E3A` Select **Today**.
  - **Expected:** The count is the one noted in step `C4E1`.
  - **Notes:**

### CAP-17: People Kept to Those Over or Under

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-16.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `B4E7` Open the **Views** menu.
  - **Expected:**
    - After a line, with no heading, **Over**, **Under** and **Warnings** are each followed by a number in brackets, such as "Over (9)".
    - They come before **Hidden**, if the menu has it, not under it.
    - None is ticked.
  - **Notes:**

- [ ] `D19A` Select **Over**.
  - **Expected:**
    - **Over** is ticked.
    - The table lists only rows with a cell reading "Over" in the current month or a later one, such as 'Blaise Gislason'.
  - **Notes:**

- [ ] `5C0F` Select **Under**.
  - **Expected:**
    - **Over** and **Under** are both ticked.
    - The table also lists rows with a cell reading "Under" or "Not allocated" from the current month on.
  - **Notes:**

- [ ] `7A62` Select **Under**.
  - **Expected:**
    - Only **Over** is ticked.
    - The table lists only rows with a cell reading "Over" in the current month or a later one.
  - **Notes:**

- [ ] `8A97` Select **Over**.
  - **Expected:** Neither is ticked, and every row is listed again.
  - **Notes:**

### CAP-18: People Kept to What Someone Is Allocated To in Any Month

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-17.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `CDAC` Select **Allocations**, the button after the search box.
  - **Expected:** A list opens under the button: a box to narrow it, then, under **Allocated to**, everything someone is allocated to, each with a tick box, then **Not allocated** and **Not empty**.
  - **Notes:**

- [ ] `9315` Tick the first item in the list, and note its name.
  - **Expected:**
    - The table lists only rows allocated to it in some month, whichever months are in view.
    - A pill after the buttons reads "Allocated to:" and its name.
    - The count reads how many are shown, such as "Dec 2026: 1 of 135 people".
    - A row's cells show everything it's allocated to, not only the one ticked.
  - **Notes:**

- [ ] `F73E` Untick the item noted in step `9315`.
  - **Expected:** The table lists every row again, and the pill is gone.
  - **Notes:**

### CAP-19: People Grouped by What Each Is Allocated To

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-18.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `144C` Select **Group by**, and choose **Allocated to**.
  - **Expected:**
    - Each feature or activity someone is allocated to is a heading, after its feature team's colour square, with its count of people.
    - An activity's heading names its project or release in brackets, such as "General (Crane Control)".
    - After the count, a heading of a feature with an estimate reads "· Effort" and its estimate in hours, "· Allocated" and its hours, and "· Remaining" and its hours, or "None" for a done or cancelled feature.
    - A heading of a feature with no estimate reads "· Allocated" and its hours alone.
    - The last heading is **Not allocated**.
  - **Notes:**

- [ ] `8E98` Find a heading whose Remaining has a minus sign.
  - **Expected:**
    - Its Remaining reads in red, such as "−6 h".
    - The heading's other figures, up to its Team size, are grey.
  - **Notes:**

- [ ] `8AF4` Point at the hours after "Allocated" in the 'Mobile Approvals' heading.
  - **Expected:**
    - The tip names the Target cycle's first and last months, such as "Jan 2027 to Mar 2027".
    - The tip then reads "its Target cycle" and the cycle's name.
  - **Notes:**

- [ ] `7F65` Look at the rest of the 'Mobile Approvals' heading.
  - **Expected:**
    - After Remaining, it reads "· Team size 1.7".
    - Then it reads "· Allocated 1.1 people".
    - Then "Short −0.6" reads in red.
  - **Notes:**

- [ ] `7B16` Point at "Short" in the 'Mobile Approvals' heading.
  - **Expected:** The tip reads "Team size 1.7, 1.1 allocated".
  - **Notes:**

- [ ] `8AE5` Find the 'Usage Alerts' and 'Audit Export' headings.
  - **Expected:**
    - The 'Usage Alerts' heading ends with "Over" and a number, such as "+11.6", in red.
    - The 'Audit Export' heading, of done work, ends with "Team size 0.8 · Allocated 0.3 people".
    - The 'Audit Export' heading has no "Short" or "Over".
  - **Notes:**

- [ ] `1172` Look at the rows under a heading.
  - **Expected:**
    - Each row's months show that heading's feature alone, with its percentage.
    - No month reads "Over", "Under" or "Not allocated".
    - The group ends with a row named **Allocated**, reading the feature's hours each month, such as "48 h".
  - **Notes:**

- [ ] `48C3` Scroll the table sideways, keeping a long heading in view.
  - **Expected:** The heading reads whole; the frozen **Person** column's edge doesn't cross it.
  - **Notes:**

- [ ] `982E` Make the browser window about 760 pixels wide.
  - **Expected:**
    - The 'Audit Export' heading shows its name and count on one line.
    - On the line under them, its facts read whole, from "Effort 316 h" to "Allocated 0.3 people".
    - Nothing in a heading is cut off at the table's right edge.
  - **Notes:**

- [ ] `A9B6` Make the browser window at least 1,440 pixels wide.
  - **Expected:** Each heading's facts follow its count on one line, after a "·".
  - **Notes:**

- [ ] `DBC0` Select **Clear grouping** in the Group by menu.
  - **Expected:**
    - The table is one list again, each row showing all of a person's features.
    - The total rows read "Total, person-months" and "Organization, person-months" again.
  - **Notes:**

### CAP-20: New Allocation From a Row's Menu

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-19.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `C715` Search for `Atmananda`, point at the 'Atmananda Ganaka' row, and select its **⋯**.
  - **Expected:** The menu, headed "Atmananda Ganaka", offers **New allocation**.
  - **Notes:**

- [ ] `D6A5` Select **New allocation**.
  - **Expected:**
    - **New allocation** opens beside the table, with **Cancel** and **Add** at its foot.
    - **Person** reads "Atmananda Ganaka".
    - The cursor is in **Work**.
    - **Percentage** has **100%** chosen of 10%, 25%, 50%, 75%, 90% and 100%.
    - **From** reads the current month, such as "2026-12", and **To (optional)** is empty.
  - **Notes:**

- [ ] `DF63` Open **Work**.
  - **Expected:**
    - **Features** heads the features, then **Activities** the activities.
    - Each feature has its feature team in grey under its name, where it has one; each activity its release or project, then its feature team.
  - **Notes:**

- [ ] `2BE5` Close the list, then select **Add**.
  - **Expected:**
    - "Work needed" shows in red under **Work**.
    - The form stays open.
  - **Notes:**

- [ ] `7FF4` Choose 'Mobile Approvals' in **Work**, choose **50%**, and select **Add**.
  - **Expected:**
    - The form closes.
    - The 'Atmananda Ganaka' row shows 'Mobile Approvals' at "50%" from the current month on, each after a hollow violet dot.
    - Under it, each of those months reads **Under**, with "−50%" at its right.
    - A light green Live row sits under it, reading "Not allocated".
  - **Notes:**

**Afterwards:** Empty the search box.

### CAP-21: A Month's Allocations Changed in Its Cell

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-20.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters. 'Alene Legros' is the second row.

- [ ] `73ED` Point at the lower right of the 'Alene Legros' cell in the month before the current one.
  - **Expected:**
    - The cell isn't grey.
    - Its tip reads "Past months can't be changed."
  - **Notes:**

- [ ] `6FAE` Double-click the 'Alene Legros' cell two months after the current one.
  - **Expected:**
    - A panel opens over the cell, titled "Alene Legros," and the month, such as "Alene Legros, Feb 2027".
    - It lists 'Depot rollout' and 'Usage Alerts', each with "50%" in a box at the right, then an empty line reading "Add work", dimmed.
    - 'Depot rollout', the first line, is shaded grey, and its box is outlined in blue. No other line is.
  - **Notes:**

- [ ] `2788` Press the Down arrow, then type `7`.
  - **Expected:**
    - The 'Usage Alerts' line is shaded grey, and 'Depot rollout' no longer is.
    - Its share reads "75%".
  - **Notes:**

- [ ] `58A8` Press the Down arrow, and type `Sig`.
  - **Expected:** 'Signature Capture' is listed under **Features**, with "Mobile apps" under its name.
  - **Notes:**

- [ ] `31D6` Press Tab, then type `2`.
  - **Expected:** 'Signature Capture' is added as the last line, at "25%".
  - **Notes:**

- [ ] `6ADC` Press Enter.
  - **Expected:**
    - The panel closes, and focus moves to the same month in the 'Alvena Sanford' row, the next person's.
    - From that month on, the 'Alene Legros' row lists 'Signature Capture' at "25%" and 'Usage Alerts' at "75%", each after a hollow violet dot, in semibold.
    - That month and the next read **Over**, with "+50%" at the right.
    - A light green Live row under it keeps 'Usage Alerts' at "50%", after a green dot.
  - **Notes:**

- [ ] `320A` Select **Over** in the 'Alene Legros' cell of the month after, then press Enter.
  - **Expected:** The panel opens on that month, listing 'Depot rollout', 'Signature Capture' and 'Usage Alerts', with the first line shaded grey.
  - **Notes:**

- [ ] `8C61` Press Delete.
  - **Expected:** 'Depot rollout' is struck through, reading **Ends** in place of its share.
  - **Notes:**

- [ ] `6195` Press Esc.
  - **Expected:** The panel closes, and the row is as it was.
  - **Notes:**

### CAP-22: An Allocation Changed and Ended From Its Details

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-21.

**Preconditions:** **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `DDE2` Search for `Ascension`, and select 'Offline Sync' in the current month's cell of the 'Ascension Renard' row.
  - **Expected:**
    - The allocation's details open beside the table, titled "Ascension Renard: Offline Sync".
    - **Details** reads **Person** "Ascension Renard", **Work** "Offline Sync" and **Feature team** "Payments core".
    - **Months** reads "From" the allocation's first month and "100%", such as "From Dec 2025, 100%".
    - **Change** and **End** sit under it.
  - **Notes:**

- [ ] `4DEC` Reload the page.
  - **Expected:** The allocation's details open again beside the table.
  - **Notes:**

- [ ] `71D6` Select **Change**.
  - **Expected:**
    - **Change allocation** opens under the details, with "Ascension Renard: Offline Sync" under its own title, and **Cancel** and **Save** at its foot.
    - The cursor is in **From**, which reads the current month.
    - **Percentage** reads **100%**, and **To (optional)** is empty.
  - **Notes:**

- [ ] `DE7D` Choose **50%** and select **Save**.
  - **Expected:**
    - **Change allocation** closes; the details stay open, their title after a hollow violet dot.
    - The row shows 'Offline Sync' at "50%" from the current month on, after a hollow violet dot, and a light green Live row under it.
    - **Months** lists the run from its first month to last month at "100%", then, after a hollow violet dot, "From" the current month and "50%".
    - A grey line under them reads "Live:" and the run as it was, such as "Live: From Dec 2025, 100%", after a green dot.
  - **Notes:**

- [ ] `3326` Select **End**.
  - **Expected:** **End allocation** opens under the details, with **Last month** reading the current month, and **Cancel** and **End** at its foot.
  - **Notes:**

- [ ] `5E21` Select **End** in the form.
  - **Expected:**
    - **End allocation** closes.
    - The row shows 'Offline Sync' up to the current month, and struck through after it.
  - **Notes:**

**Afterwards:** Close the details, and empty the search box.

### CAP-23: Work Allocated Outside Employment

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from CAP-22.

**Preconditions:** Signed in with this account. **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `05C9` Search for `REQ-2042`, then select the **⋯** of the 'SDET, REQ-2042' row, then **New allocation**.
  - **Expected:**
    - Under **Person**, "SDET, REQ-2042", a grey line reads "Expected" and the month the hire is expected, such as "Expected Feb 2027".
    - **From** reads that month, such as "2027-02".
  - **Notes:**

- [ ] `1F1C` Select **Cancel**, and empty the search box.
  - **Expected:** **New allocation** closes, and every row is listed.
  - **Notes:**

- [ ] `1984` Open the **Views** menu, choose **Warnings**.
  - **Expected:** The item is ticked, and the menu stays open.
  - **Notes:**

- [ ] `4E61` Press Esc.
  - **Expected:**
    - Only 'Chatura Abbott', '선예빈' and '제윤진' are listed.
  - **Notes:**

- [ ] `05F4` Point at 'Usage Alerts' in the first shaded month of the '제윤진' row.
  - **Expected:**
    - The line is grey, with a red box after the name reading **Left** in full.
    - The tip ends "Left: last month" and the person's last month, such as "Left: last month Jan 2027".
  - **Notes:**

- [ ] `9C3B` Point at the line with a red box in the 'Chatura Abbott' row, in Nov 2026.
  - **Expected:**
    - The work's name and the red **Not started** box after it are both cut short, such as "O…" and "Not…".
    - The percentage sits level with the name.
    - The tip starts with the work's whole name, 'Offline Sync'.
  - **Notes:**

**Afterwards:** Open the **Views** menu, choose **Warnings** again to clear it, then press Esc.

### CAP-24: Allocation Drafts Submitted, Approved and Rejected

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from CAP-23.

**Preconditions:** Signed in with this account. CAP-20 to CAP-22 have been run, so this account has private changes to the allocations of 'Atmananda Ganaka', 'Alene Legros' and 'Ascension Renard'.

- [ ] `A6D0` Select the **Private** button in the top bar.
  - **Expected:** The **Drafts** page opens on **Private**, listing those changes, among them "Alene Legros on Signature Capture" and "Ascension Renard on Offline Sync".
  - **Notes:**

- [ ] `B19E` Tick the box in the heading of the table.
  - **Expected:** **Submit**, followed by the number of changes, such as **Submit 6 changes…**, shows at the right of the page's heading.
  - **Notes:**

- [ ] `D2F0` Select that **Submit** button.
  - **Expected:**
    - A notification says "Submitted" followed by a number of changes.
    - The **Private** button still reads **Private (2)**, for this account's changes over others' waiting drafts, such as "Yara Habel on Usage Alerts".
  - **Notes:**

- [ ] `3E85` Sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** Fathom opens on the Overview, with "Acting as Engineering Director".
  - **Notes:**

- [ ] `6B1D` Select the **Capacity** page in the left-hand menu, then the **People** tab, and search for `Ascension`.
  - **Expected:** The 'Ascension Renard' row shows 'Offline Sync' at "50%" in the current month after a yellow dot, over a light green Live row.
  - **Notes:**

- [ ] `0E5B` Select the **⋯** of the 'Ascension Renard' row.
  - **Expected:**
    - Under "Waiting for approval", the menu names the draft, such as "Offline Sync 50% in Dec 2026; 0% from Jan 2027, by Engineering Manager".
    - It offers **Approve Offline Sync's draft…** and **Reject Offline Sync's draft…**.
  - **Notes:**

- [ ] `C3A8` Select **Approve Offline Sync's draft…**.
  - **Expected:** A dialog titled "Approve 1 draft?" names "Ascension Renard on Offline Sync".
  - **Notes:**

- [ ] `A41C` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 1 draft."
    - The draft's dot and the Live row go from the row.
  - **Notes:**

- [ ] `9AD4` Search for `Alene`, then select the **⋯** of the 'Alene Legros' row, then **Reject draft…**.
  - **Expected:** A dialog titled "Reject 2 drafts?" names "Alene Legros on Signature Capture" and "Alene Legros on Usage Alerts", with a required **Reason**.
  - **Notes:**

- [ ] `E07B` Type `Needs the lead's agreement` in **Reason**, and select **Reject**.
  - **Expected:**
    - A notification says "Rejected 2 drafts."
    - The dots of 'Signature Capture' and 'Usage Alerts' are red, in a ring.
  - **Notes:**

- [ ] `F93B` Empty the search box, and open the Draft menu.
  - **Expected:** Under **Waiting drafts**, it offers **Approve 2 drafts…** and **Reject 2 drafts…**, for the drafts of 'Atmananda Ganaka' and 'Yara Habel'.
  - **Notes:**

**Afterwards:** Close the Draft menu.

### CAP-25: A Private Change Over a Waiting Allocation Draft

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from CAP-24. The seed data gives this account a private change to 'Yara Habel' on 'Usage Alerts', over the Engineering Director's waiting draft of it.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. **Capacity** open, with the **People** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `1E36` Type `Yara Habel` in the search box.
  - **Expected:**
    - Three rows name 'Yara Habel'.
    - First row: 'Usage Alerts', cut short, at "75%" after a yellow dot in the month after the current one, then at "50%" after a hollow violet dot in each of the two months after that.
    - Second row, faint yellow: 'Usage Alerts', cut short, at "75%" after a yellow dot in each of those three months.
    - Third row, light green: 'Usage Alerts', cut short, at "100%" after a green dot in each of those three months.
    - The top bar shows **Private (2)**.
  - **Notes:**

- [ ] `2324` Open the Draft menu and select **Drafts applied**.
  - **Expected:**
    - One row names 'Yara Habel'.
    - 'Usage Alerts', cut short, reads "75%" after a yellow dot in the month after the current one, then "50%" after a hollow violet dot in each of the two months after that.
  - **Notes:**

- [ ] `8917` Open the Draft menu and select **Live only**.
  - **Expected:**
    - One row names 'Yara Habel'.
    - 'Usage Alerts' reads "100%" after a green dot in each of those three months.
  - **Notes:**

**Afterwards:** Open the Draft menu and select **Drafts & Live**, then clear the search box.

### CAP-26: A Feature Lead Has Capacity

**Account:** Feature Lead, `feature.lead@fathom.test`, changed from CAP-25.

**Preconditions:** Signed in with this account.

- [ ] `BB31` Select the **Capacity** page in the **People** section of the left-hand menu.
  - **Expected:**
    - The page opens with **People** chosen in its tabs, and **Features** beside it.
    - There is a row for each person and a column for each month.
  - **Notes:**
