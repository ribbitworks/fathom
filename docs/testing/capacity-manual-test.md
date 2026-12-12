---
title: "Manual Test: Capacity"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**", "packages/fixtures/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/capacity.md"]
last_updated: "2026-12-12"
---

# Manual Test: Capacity

## Scope

Verifies the Capacity page's tabs, switching between them, and its link to the planning settings, which have their own [Planning Settings](planning-settings-manual-test.md) test:

- Allocations, the table of allocations by month:
  - Its over- and under-allocated months, planned hires, and the capacity totals of each group and of everyone.
  - Rows for someone who changed team.
  - Grouping by what each is allocated to: each feature's and activity's heading with its hours, its Allocated row, and no load marks on its rows.
  - The page left out of the menu for a role that sees no tab.
  - The count of people and planned hires, the same on Feature teams and Allocations, in the month the grid was moved to.
  - The rows kept to those over or under from the Views menu, and the rows kept to what someone is allocated to in any month.
  - Work allocated outside someone's employment, and the rows kept to it.
  - Allocating someone from a row's menu or a month's cell, and changing or ending an allocation from its details.
  - Approving and rejecting allocation drafts from a row's menu and the Draft menu.
- Feature teams, which has its own [Capacity's Feature Teams](capacity-feature-teams-manual-test.md) test.

The seeded allocations are listed in [Development Setup](../design/development-setup.md#fictional-data).

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Director:** `engineering.director@fathom.test`.
- **Engineering Manager:** `engineering.manager@fathom.test`.
- **Team Member:** `team.member@fathom.test`.

## Common Procedures

[Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database), from Manual Test Basics.

## Terms

As [Manual Test Basics](manual-test-basics.md#terms) sets out, such as a page's tabs, and:

- **Total row:** in **Allocations**, a row in bold at the end of each group, headed **Total, person-months** in the **Person** column, and one at the foot of the table, headed **Organization, person-months**.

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

- [ ] `D8F5` Select the **Capacity** page in the left-hand menu, then the **Allocations** tab.
  - **Expected:**
    - Just after the heading, on the same line, the tabs read **Feature teams** and **Allocations**.
    - **Allocations** is chosen in the tabs.
    - At the right of the heading, on the same line, is a **Planning settings** link, with no outline.
    - Above the table, in order: a search box, **Allocations**, the Draft menu's button reading **Drafts & Live**, **Metrics**, **Group by** and **Views**.
    - Under the buttons, the strip of quarters, with **‹** before it, and **›** and **Today** after it.
    - The current month is the second month beside the **Person** column, after last month, and its heading is underlined in red.
  - **Notes:**

- [ ] `F7F1` Select **Planning settings** at the right of the heading.
  - **Expected:**
    - The page is headed **Planning settings**.
    - The planning settings show under **Working time** and **Forecasts**.
    - No row has a change button.
  - **Notes:**

- [ ] `6E10` Press the browser's Back button.
  - **Expected:** The page is headed **Capacity**, with **Allocations** chosen in the tabs.
  - **Notes:**

### CAP-07: Allocations Shows Each Feature With Its Percentage

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-06.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `8FAB` Scroll down to the 'Payments core' group.
  - **Expected:** Under the 'Payments core' group, cells list features and any activities, each on a line of its own with its percentage at the right, such as "50%".
  - **Notes:**

- [ ] `61EC` Under the 'Payments core' group, find the first cell in the current month's column that lists two features and no "Over" or "Under".
  - **Expected:**
    - Each feature's name follows a small square in its feature team's colour.
    - The two percentages add up to 100%.
    - No line follows the two features.
  - **Notes:**

### CAP-08: Over- and Under-Allocated Months Stand Out

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-07.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box, no filters, and neither **Over** nor **Under** ticked in the **Views** menu.

- [ ] `CBFE` In the current month's column, find a cell whose last line reads "Over", such as that of 'Silje Holm-Schrøder', and one whose last line reads "Under", such as that of 'Lorenza Thiel'.
  - **Expected:**
    - "Over" is red and bold, with how far over a whole month at the right, such as "+25%".
    - "Under" is red and bold, with how far under a whole month at the right, such as "−50%".
  - **Notes:**

- [ ] `5A0E` Hold the pointer over "Over".
  - **Expected:** After a moment, a tooltip shows "Total" and the month's percentages added up, such as "Total 150%".
  - **Notes:**

### CAP-09: Planned Hires Have Rows of Their Own

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-08.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `B36D` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `4CD5` Search for `Payments tester`, and note the month of the date in the **Start** column of the Live row.
  - **Expected:**
    - Two rows are listed for 'Payments tester': a Draft row, faintly red, with an empty **Start**, and a Live row under it.
    - The Live row's **Start** holds a date, followed by a small grey **Expected** box.
  - **Notes:**

- [ ] `7C51` Select the **Capacity** page in the left-hand menu, then the **Allocations** tab.
  - **Expected:**
    - **Allocations** is chosen in the tabs.
    - The Group by menu's button reads **Group by**, naming no grouping.
  - **Notes:**

- [ ] `B241` Select **Feature team** in the Group by menu.
  - **Expected:** **Group by: Feature team** shows.
  - **Notes:**

- [ ] `AD30` Search for `Payments tester`.
  - **Expected:** One row is listed, named 'Payments tester'.
  - **Notes:**

- [ ] `1F82` Look along the row from its first month to the right.
  - **Expected:**
    - The cells before the month noted in step `4CD5` are empty.
    - For six months from that month, cells list a feature with "100%".
    - The cells after those six months list no feature.
  - **Notes:**

- [ ] `D9A6` Search for `TBD`.
  - **Expected:**
    - Planned hires with no name and a temporary ID are listed by their position and ID, such as "SDET, TBD-" and a number, in grey.
    - They are under **No feature team**.
    - "Engineering Manager, TBD-" and a number is also under **Field tools**, with cells from the month three months after the current one on.
  - **Notes:**

- [ ] `1623` Select the **Feature teams** tab.
  - **Expected:** The cells show feature teams, each name after a small square in its team's colour.
  - **Notes:**

- [ ] `EB18` Search for `Payments tester`.
  - **Expected:**
    - One row is listed, named 'Payments tester'.
    - Its cells name no feature team.
    - The cells before the month noted in step `4CD5` are shaded.
  - **Notes:**

**Afterwards:** Empty the search box.

### CAP-10: Each Group and Everyone Total Their Capacity

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-09.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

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

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `8DC9` Select **Metrics**.
  - **Expected:** The Metrics panel gives a number of people and a number of planned hires, such as "141 people and 10 planned hires".
  - **Notes:**

- [ ] `68AE` Search for `Payments tester`.
  - **Expected:**
    - One row is listed, named 'Payments tester'.
    - In the **Organization, person-months** row, the cells before the month its allocations start are empty.
    - For six months from that month, each reads "1 of 1" and "100%".
    - After those six months, each reads "0 of 1" and "0%".
  - **Notes:**

- [ ] `9D78` Hold the pointer over the cell of the **Organization, person-months** row in the month the allocations of 'Payments tester' start.
  - **Expected:** After a moment, a tooltip reads "1 of 1 person-month allocated: 100%".
  - **Notes:**

**Afterwards:** Empty the search box.

### CAP-12: Someone Who Left a Team Has a Row for Each Part

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-11.

**Preconditions:** Signed in with this account.

- [ ] `C806` Select the **Capacity** page in the left-hand menu, then the **Feature teams** tab.
  - **Expected:**
    - The cells show feature teams, each name after a small square in its team's colour.
    - **Group by** shows, naming no grouping.
  - **Notes:**

- [ ] `0FFA` Select **Feature team** in the Group by menu.
  - **Expected:** **Group by: Feature team** shows.
  - **Notes:**

- [ ] `A582` Under the 'Mobile apps' group, find the person whose 'Mobile apps' labels stop before the current month, and note their name and the last month with the label.
  - **Expected:** One person under 'Mobile apps' has no 'Mobile apps' label in the current month.
  - **Notes:**

- [ ] `5122` Select the **Allocations** tab.
  - **Expected:** The cells list features, each with its percentage.
  - **Notes:**

- [ ] `243D` Select **Feature team** in the Group by menu.
  - **Expected:** **Group by: Feature team** shows.
  - **Notes:**

- [ ] `F18D` Search for the name noted in step `A582`.
  - **Expected:**
    - The person has a row under 'Mobile apps' and a row under another group, or **No feature team**.
    - Each of those rows is followed by a total row.
    - The total row under 'Mobile apps' has figures only in the months the person was on 'Mobile apps', up to the month noted.
    - The other total row has figures only in the months before and after those.
    - Each figure reads "0 of 1" and "0%".
  - **Notes:**

### CAP-13: Someone Has a Row Under Each Manager They Reported To

Proved by automated tests in `apps/web/src/allocation-months.test.tsx` and `apps/server/src/data/team-months.test.ts`.

### CAP-14: A Role That Sees No Tab Has No Capacity Page

**Account:** Team Member, `team.member@fathom.test`, changed from CAP-12.

**Preconditions:** Signed in with this account.

- [ ] `3C47` Look at the **People** section of the left-hand menu.
  - **Expected:**
    - It shows **People** and **Org chart**.
    - There is no **Capacity**.
  - **Notes:**

### CAP-15: A Draft Approved, Then Followed on Features

Moved to [Planning Settings](planning-settings-manual-test.md#pset-09-a-draft-approved-then-followed-on-features).

### CAP-16: Both Grids Count the Same People, in the Month Gone To

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from CAP-14.

**Preconditions:** Signed in with this account. Select the **Capacity** page in the left-hand menu, then the **Feature teams** tab, with no grouping, nothing in the search box and no filters.

- [ ] `C4E1` Look at the count at the end of the buttons above the table, and note it.
  - **Expected:** It names the current month first, then counts people and planned hires, such as "Nov 2026: 40 people, 3 planned hires".
  - **Notes:**

- [ ] `0B7D` Select the **Allocations** tab.
  - **Expected:** The count at the end of the buttons is the one noted in step `C4E1`.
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

### CAP-17: Allocations Kept to Those Over or Under

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-16.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `B4E7` Open the **Views** menu.
  - **Expected:**
    - At its foot, after a line, **Over** and **Under** are each followed by a number in brackets, such as "Over (4)".
    - Neither is ticked.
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

### CAP-18: Allocations Kept to What Someone Is Allocated To in Any Month

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-17.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `CDAC` Select **Allocations**, the button after the search box.
  - **Expected:** A list opens under the button: a box to narrow it, then everything someone is allocated to, each with a tick box, then **Not allocated** and **Not empty**.
  - **Notes:**

- [ ] `9315` Tick the first item in the list, and note its name.
  - **Expected:**
    - The table lists only rows allocated to it in some month, whichever months are in view.
    - A pill after the buttons reads "Allocated to:" and its name.
    - A row's cells show everything it's allocated to, not only the one ticked.
  - **Notes:**

- [ ] `F73E` Untick the item noted in step `9315`.
  - **Expected:** The table lists every row again, and the pill is gone.
  - **Notes:**

### CAP-19: Allocations Grouped by What Each Is Allocated To

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-18.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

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
    - The 'Usage Alerts' heading ends with "Over +5", in red.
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

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `C715` Point at a person's row, and select its **⋯**.
  - **Expected:** The menu, headed with the person's name, offers **New allocation**.
  - **Notes:**

- [ ] `D6A5` Select **New allocation**.
  - **Expected:**
    - **New allocation** opens beside the table, with **Cancel** and **Add** at its foot.
    - **Person** reads the person's name.
    - The cursor is in **Work**.
    - **Percentage** has **100%** chosen of 10%, 25%, 50%, 75%, 90% and 100%.
    - **From** reads the current month, such as "2026-12", and **To (optional)** is empty.
  - **Notes:**

- [ ] `DF63` Open **Work**.
  - **Expected:**
    - **Features** heads the features, then **Activities** the activities.
    - Each feature has its feature team in grey under its name; each activity its release or project, then its feature team.
  - **Notes:**

- [ ] `2BE5` Close the list, then select **Add**.
  - **Expected:**
    - "Work needed" shows in red under **Work**.
    - The form stays open.
  - **Notes:**

- [ ] `7FF4` Choose a feature in **Work**, choose **50%**, and select **Add**.
  - **Expected:**
    - The form closes.
    - The person's row shows the feature at 50% from the current month on, each with a hollow violet dot before it.
    - A light green Live row sits under it.
  - **Notes:**

### CAP-21: New Allocation From a Month's Cell

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-20.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `D067` Point at a person's cell two months ahead.
  - **Expected:**
    - A pencil shows at the cell's right, and only in that cell.
    - The cell's values move left to make room for it; none is covered.
  - **Notes:**

- [ ] `501C` Select the pencil.
  - **Expected:** **New allocation** opens beside the table, with **From** reading that month.
  - **Notes:**

- [ ] `B40E` Select **Cancel**, then press Enter.
  - **Expected:** **New allocation** opens again from the same month.
  - **Notes:**

### CAP-22: An Allocation Changed and Ended From Its Details

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as CAP-21.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `DDE2` Select a feature's name in the current month of a person allocated to one feature at 100%, from before the current month, with no draft.
  - **Expected:**
    - The allocation's details open beside the table, titled "Person: Feature" with the person's and the feature's names.
    - **Details** reads **Person**, **Work** and **Feature team**.
    - **Months** lists the run with its first month, its last month and its percentage, as in "Mar 2026 to Mar 2027, 100%", or "From" its first month where it has no end.
    - **Change** and **End** sit under the list.
  - **Notes:**

- [ ] `4DEC` Reload the page.
  - **Expected:** The allocation's details open again beside the table.
  - **Notes:**

- [ ] `71D6` Select **Change**.
  - **Expected:**
    - **Change allocation** opens under the details, with the details' title under its own, and **Cancel** and **Save** at its foot.
    - The cursor is in **From**, which reads the current month.
    - **Percentage** and **To (optional)** read the run's.
  - **Notes:**

- [ ] `DE7D` Choose **50%** and select **Save**.
  - **Expected:**
    - **Change allocation** closes; the details stay open.
    - The row shows the feature at 50% from the current month, with a hollow violet dot before it, and a light green Live row under it.
    - **Months** lists the run before the current month at its first percentage, then the current month on at 50%.
    - A grey line under them starts "Live:", with the run as it was.
  - **Notes:**

- [ ] `3326` Select **End**, then **End** in the form.
  - **Expected:**
    - **End allocation** closes.
    - The row shows the feature up to the current month and none after it.
  - **Notes:**

### CAP-23: Work Allocated Outside Employment

**Account:** Engineering Director, `engineering.director@fathom.test`.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters, and the seed data as `pnpm db:reseed` adds it, which allocates someone leaving within the next two months to 'Usage Alerts' past their last month.

- [ ] `05C9` Select a planned hire's row's **⋯** where its months up to one after the current month are shaded, then **New allocation**.
  - **Expected:** Under **Person**, a grey line reads **Expected** and the month the hire is expected, such as **Expected Apr 2027**.
  - **Notes:**

- [ ] `1F1C` Select **Cancel**.
  - **Expected:** **New allocation** closes.
  - **Notes:**

- [ ] `1984` Open the **Views** menu, and choose **Warnings**.
  - **Expected:**
    - **Warnings** sits with **Over** and **Under**, with the count of rows it keeps.
    - Only rows with work allocated outside employment show, among them the person on 'Usage Alerts'.
  - **Notes:**

- [ ] `05F4` Point at 'Usage Alerts' in that person's first shaded month.
  - **Expected:**
    - The line is grey, with a red **Left** box after the name.
    - The tip names the month, such as **Left: last month Jan 2027**.
  - **Notes:**

### CAP-24: Allocation Drafts Approved and Rejected

**Account:** Engineering Director, `engineering.director@fathom.test`.

**Preconditions:** **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters, and drafts waiting for three people's allocations, one each, made by the Engineering Manager through each allocation's details and **Change**.

- [ ] `76C2` Select the **⋯** of a row with an allocation drafted, then **Approve**, naming its work, and **Approve** in the dialog.
  - **Expected:**
    - A notification says the draft was approved.
    - The draft's dot goes from the row.
  - **Notes:**

- [ ] `5717` Select the **⋯** of another row with an allocation drafted, then **Reject**, naming its work, enter a reason, and select **Reject** in the dialog.
  - **Expected:**
    - A notification says the draft was rejected.
    - The draft's dot is red, in a ring.
  - **Notes:**

- [ ] `4312` Open the **Draft** menu.
  - **Expected:** **Approve** and **Reject** offer the one allocation draft still waiting.
  - **Notes:**

### CAP-25: A Private Change Over a Waiting Allocation Draft

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from CAP-24. The seed data gives this account a private change to 'Yara Habel' on 'Usage Alerts', over the Engineering Director's waiting draft of it.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. **Capacity** open, with the **Allocations** tab chosen, no grouping, nothing in the search box and no filters.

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
