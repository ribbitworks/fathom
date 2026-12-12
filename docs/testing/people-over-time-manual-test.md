---
title: "Manual Test: People Over Time"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/people-page.tsx", "apps/web/src/people-actions.ts", "apps/web/src/people-grid.tsx", "apps/web/src/person-panel.tsx", "apps/web/src/date-control.tsx", "apps/server/src/data/people.ts", "apps/server/src/data/people-reads.ts", "apps/server/src/data/people-table-reads.ts", "apps/server/src/data/person-fields.ts", "packages/seed/src/**", "packages/fixtures/src/**", "apps/web/src/person-timeline.tsx", "apps/web/src/record-timeline.tsx", "apps/server/src/data/person-timeline.ts", "apps/web/src/coming-manager.tsx", "apps/web/src/draft-details.tsx", "apps/server/src/data/planned-lines.ts", "apps/server/src/data/timeline-drafts.ts", "apps/web/src/coming-values.tsx", "apps/web/src/column-dialog.tsx"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/org-chart-manual-test.md"]
last_updated: "2026-12-12"
---

# Manual Test: People Over Time

## Scope

Verifies reading the **People** page on another date: the date row above its table, who is listed on an earlier and a later date, planned hires on later dates, a person's details beside the table on that date, changing a manager from an earlier date in the table, a role that sees no other dates, a person's timeline: its preview, its panel, a day chosen from it, closing it, and a leaver's details and timeline on a day after they left; and a change of manager planned for a later date: drafted, shown in grey in the details on today, approved, read on its date, seen only by roles that see future reorganizations, and taken back; a manager's timeline listing their reports joining and leaving; a change of Position planned for a later date; and a column that changes over time: offered in New column, its coming value and timeline, and a change to it planned for a later date.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Manager:** `engineering.manager@fathom.test`
- **Engineering Director:** `engineering.director@fathom.test`
- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks and the Draft menu. This test adds:

- **Date row:** the row under the search box, above the table, holding a **Date** box, a left arrow, a timeline, a right arrow and **Today**.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### PEOPLE-TIME-01: People Opens on Today, With the Date Row

**Account:** Engineering Manager, `engineering.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `5CE0` Read the top of the page.
  - **Expected:**
    - The date row is under the search box and the buttons beside it, above the table.
    - The **Date** box holds today's date, such as `2026-11-14`.
    - **Today** is greyed out.
  - **Notes:**

### PEOPLE-TIME-02: An Earlier Date Lists Those Employed Then, and No Planned Hires

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as PEOPLE-TIME-01.

**Preconditions:** **People** page open, showing today.

- [ ] `E0A4` In the date row, select the left arrow once.
  - **Expected:**
    - The **Date** box shows the first day of last month, such as `2026-10-01`.
    - The table shows without a loading spinner taking its place.
  - **Notes:**

- [ ] `E8A0` Type `E10001` in the search box.
  - **Expected:** One row shows, 'Viktoria Holmberg', whose **State** reads **Hired**.
  - **Notes:**

- [ ] `CF7F` Clear the search box, and type `Chatura`.
  - **Expected:** No row shows.
  - **Notes:**

- [ ] `282A` Clear the search box, and type `TBD`.
  - **Expected:** No row shows.
  - **Notes:**

- [ ] `B17C` Clear the search box.
  - **Expected:** Every row shown has the state **Hired** or **Left**.
  - **Notes:**

### PEOPLE-TIME-03: A Later Date Lists Every Planned Hire Not Yet Filled

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as PEOPLE-TIME-02.

**Preconditions:** **People** page open, showing the first day of last month.

- [ ] `F799` Select **Today** in the date row.
  - **Expected:** The **Date** box shows today's date.
  - **Notes:**

- [ ] `3B6E` Type `선예빈` in the search box.
  - **Expected:** One row shows, '선예빈', whose **End** holds a date still to come.
  - **Notes:**

- [ ] `4931` Clear the search box, and type `TBD`.
  - **Expected:** The planned hires with temporary IDs show, each starting **TBD-**.
  - **Notes:**

- [ ] `28E7` In the date row, select the right arrow three times.
  - **Expected:**
    - The **Date** box shows the first day of the month three months from now.
    - The same planned hires show as on today, whatever month each is expected.
  - **Notes:**

- [ ] `7DC5` Clear the search box, and type `Chatura`.
  - **Expected:** One row shows, 'Chatura Abbott', who has started by then.
  - **Notes:**

- [ ] `9D41` Clear the search box, and type `선예빈`.
  - **Expected:** No row shows.
  - **Notes:**

### PEOPLE-TIME-04: A Person's Details Follow the Date Shown

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as PEOPLE-TIME-03.

**Preconditions:** **People** page open, showing today.

- [ ] `4566` Select **Views**, then **Show departed**, and type `E10001` in the search box.
  - **Expected:** One row shows, 'Viktoria Holmberg', whose **State** reads **Left**.
  - **Notes:**

- [ ] `DB5B` Select the details button in her row.
  - **Expected:**
    - Her details open beside the table.
    - A red **Left** box follows her position under her name.
  - **Notes:**

- [ ] `255C` In the date row, select the left arrow once.
  - **Expected:**
    - Her details stay open, without the panel shrinking and growing back.
    - The red **Left** box is gone from her details.
    - Her **End** under **Details** reads her end date.
  - **Notes:**

- [ ] `9EFB` Select **Today** in the date row.
  - **Expected:** The red **Left** box is back in her details.
  - **Notes:**

- [ ] `84CB` In the date row, select the right arrow once.
  - **Expected:**
    - The table shows no row for her.
    - Her details stay open, with the red **Left** box.
    - Her **End** under **Details** reads her end date, before the day shown.
  - **Notes:**

- [ ] `0C0B` Select the **×** at the top right of the details.
  - **Expected:** The details close.
  - **Notes:**

**Afterwards:** Open the **Views** menu above the table, and select **Clear view**.

### PEOPLE-TIME-05: A Manager Is Changed From an Earlier Date in the Table

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from PEOPLE-TIME-04.

**Preconditions:** Restore the Seed Data has been run. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `44FA` In the date row, select the left arrow once.
  - **Expected:**
    - The **Date** box shows the first day of last month.
    - No **New person** or **New column** button is at the top right.
  - **Notes:**

- [ ] `C0C2` Type `Candice` in the search box.
  - **Expected:** One row shows, 'Candice Swift', whose **Reports to** reads 'Lorenza Thiel'.
  - **Notes:**

- [ ] `0B36` Double-click her **Name** cell.
  - **Expected:** Nothing opens to type in.
  - **Notes:**

- [ ] `94A2` Select her **Reports to** cell, press Enter, and choose 'Max Munk'.
  - **Expected:**
    - Her **Reports to** reads 'Max Munk'.
    - A hollow violet dot is before it.
    - Her **Reporting since** reads the first day of last month, such as "Oct 1, 2026".
  - **Notes:**

- [ ] `C079` Select **Today** in the date row.
  - **Expected:**
    - Her **Reports to** reads 'Max Munk', after a hollow violet dot.
    - Her **Reporting since** still reads the first day of last month.
  - **Notes:**

- [ ] `6C1C` In the date row, select the left arrow twice.
  - **Expected:** Her **Reports to** reads 'Lorenza Thiel', with no dot.
  - **Notes:**

- [ ] `3D6B` Type `2024-06-01` in the **Date** box, and press Enter.
  - **Expected:** The **Date** box shows "2024-06-01".
  - **Notes:**

- [ ] `A97E` Clear the search box, type `Ariel`, and point at the **Reports to** cell of 'Ariel Vincent'.
  - **Expected:** A tip reads "Changes to manager cannot be made before May 6, 2025."
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### PEOPLE-TIME-06: A Role That Sees No Other Dates Has No Date Row

**Account:** Feature Lead, `feature.lead@fathom.test`, changed from PEOPLE-TIME-05.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `BAB8` Read the top of the page.
  - **Expected:**
    - There is no date row.
    - Nothing says why it is missing.
    - The table starts right under the search box's row.
  - **Notes:**

### PEOPLE-TIME-07: A Person's Timeline

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from PEOPLE-TIME-06.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `3C7E` Search for `Carmine Labadie`.
  - **Expected:** One row shows, 'Carmine Labadie'.
  - **Notes:**

- [ ] `D9D4` Select the details button of 'Carmine Labadie'.
  - **Expected:** The details open beside the table.
  - **Notes:**

- [ ] `1EA4` Scroll to the end of the details.
  - **Expected:** A **Timeline** section lists the latest change, then **Show timeline**.
  - **Notes:**

- [ ] `6160` Select **Show timeline**.
  - **Expected:**
    - The timeline opens under the details, with the cursor on its title.
    - The details take at most half the column, and the timeline takes the rest.
    - A thin red line, with no word on it, runs across it, with room above and below.
    - The days are listed newest first, each change on its own line, such as **Reports to** and a name.
  - **Notes:**

- [ ] `4EC1` Select the date of the last day listed.
  - **Expected:**
    - The date row shows that day.
    - The day's row is marked, grey with a coloured bar at its left.
  - **Notes:**

- [ ] `FE5C` Select **Today** in the date row.
  - **Expected:** No row is marked.
  - **Notes:**

- [ ] `EAA2` Select the timeline's **×**.
  - **Expected:**
    - The timeline closes, and the details stay open.
    - The cursor is back on **Show timeline**.
  - **Notes:**

- [ ] `CC3B` In the date row, select the left arrow once.
  - **Expected:** The **Date** box shows the first day of last month.
  - **Notes:**

- [ ] `0055` Clear the search box, and type `E10001`.
  - **Expected:** One row shows, 'Viktoria Holmberg'.
  - **Notes:**

- [ ] `51A7` Select the details button of 'Viktoria Holmberg'.
  - **Expected:** The details open beside the table.
  - **Notes:**

- [ ] `FB7C` Select **Show timeline** at the end of the details.
  - **Expected:** The timeline opens under the details, its latest day reading **End**.
  - **Notes:**

- [ ] `D63A` In the date row, select the right arrow twice.
  - **Expected:**
    - The **Date** box shows the first day of next month.
    - Her details stay open, with the red **Left** box.
    - The timeline stays open beside them, its latest day still reading **End**.
  - **Notes:**

- [ ] `B7D5` Select the timeline's **×**.
  - **Expected:**
    - The timeline closes; her details stay open.
    - The cursor is on **Show timeline** at the end of the details.
  - **Notes:**

- [ ] `7FEA` Select **Today** in the date row.
  - **Expected:** The **Date** box shows today.
  - **Notes:**

- [ ] `F812` Clear the search box, and type `Simone Jean`.
  - **Expected:** One row shows, 'Simone Jean'.
  - **Notes:**

- [ ] `77CA` Select the details button of 'Simone Jean', then **Show timeline** at the end of the details.
  - **Expected:**
    - The timeline opens under the details.
    - Its day one year after the start reads "**Position** Software Engineer changed from Test Engineer", then "**Grade** P3 changed from P2".
    - The earliest day reads **Start**, then "**Position** Test Engineer", **Reports to** and 'Viktoria Holmberg', "**Grade** P2", then "**Site** Corran Quay".
  - **Notes:**

### PEOPLE-TIME-08: A Change of Manager Planned for a Later Date

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from PEOPLE-TIME-07.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `F7A0` Type `Candice` in the search box.
  - **Expected:**
    - One row shows, 'Candice Swift', whose **Reports to** reads 'Lorenza Thiel'.
    - Note the date **Reporting since** reads.
  - **Notes:**

- [ ] `8F50` In the date row, select the right arrow three times.
  - **Expected:** The **Date** box shows the first day of the month three months from now.
  - **Notes:**

- [ ] `9B23` Select the **Reports to** cell of 'Candice Swift', press Enter, and choose 'Max Munk'.
  - **Expected:**
    - **Reports to** reads 'Max Munk', after a hollow violet dot.
    - **Reporting since** reads the date shown, such as "Mar 1, 2027".
  - **Notes:**

- [ ] `693B` Select **Today** in the date row.
  - **Expected:**
    - **Reports to** reads 'Lorenza Thiel' alone, with no dot.
    - **Reporting since** reads the date noted in `F7A0`.
    - **Next change**, after **End**, reads the date chosen, after a hollow violet dot.
  - **Notes:**

- [ ] `98EB` Point at the dot before the **Next change** of 'Candice Swift'.
  - **Expected:** Its tip names the change: "Reports to Max Munk changed from Lorenza Thiel on" the date chosen.
  - **Notes:**

- [ ] `FDED` Select the details button of 'Candice Swift'.
  - **Expected:**
    - In the details, **Reports to** reads 'Lorenza Thiel', with no dot.
    - Then, in grey, 'Max Munk from' the date chosen.
    - **Next change** reads the date chosen, after a hollow violet dot.
  - **Notes:**

- [ ] `5E21` Select **Show timeline** at the end of the details.
  - **Expected:** Above the red line, on the date chosen: a hollow violet dot, then "**Reports to** Max Munk changed from Lorenza Thiel".
  - **Notes:**

- [ ] `B7D4` Select **Drafts & Live** above the table, then **Live only**.
  - **Expected:** The timeline has no day above the red line.
  - **Notes:**

- [ ] `C38A` Select **Live only** above the table, then **Drafts & Live**.
  - **Expected:** The day chosen is back above the red line, after a hollow violet dot.
  - **Notes:**

- [ ] `9A40` Open **Drafts** from the left-hand menu, then **Private**.
  - **Expected:** The row of 'Candice Swift' reads, under **What changes**, "**Reports to** from Lorenza Thiel to Max Munk on" the date chosen.
  - **Notes:**

- [ ] `FA7C` Tick the box in the heading of the table.
  - **Expected:** At the right of the page's heading: **Discard 4 changes…** and **Submit 4 changes…**.
  - **Notes:**

- [ ] `825D` Select **Submit 4 changes…**.
  - **Expected:**
    - The Private button is gone.
    - **Private** lists nothing.
  - **Notes:**

### PEOPLE-TIME-09: A Planned Change Approved, Then Read on Its Date

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from PEOPLE-TIME-08.

**Preconditions:** PEOPLE-TIME-08 has been run. Signed in with this account. **Drafts** page open from the left-hand menu, showing **To decide**.

- [ ] `9E9C` Type `Candice` in the search box.
  - **Expected:** One row shows, 'Candice Swift', whose **What changes** reads "**Reports to** from Lorenza Thiel to Max Munk on" the date chosen.
  - **Notes:**

- [ ] `FBE8` Select the row's **⋯** button, then **Approve draft…**, then **Approve**.
  - **Expected:** The row is no longer listed.
  - **Notes:**

- [ ] `9FAE` Open **People** from the left-hand menu.
  - **Expected:** The **People** page shows today.
  - **Notes:**

- [ ] `5CC7` Type `Candice` in the search box.
  - **Expected:**
    - **Reports to** of 'Candice Swift' reads 'Lorenza Thiel' alone, with no dot.
    - **Next change** reads the date chosen, with no dot.
  - **Notes:**

- [ ] `130E` Select the details button of 'Candice Swift'.
  - **Expected:**
    - In the details, **Reports to** reads 'Lorenza Thiel', then in grey 'Max Munk from' the date chosen, with no dot.
    - **Next change**, after **End**, reads the date chosen, as the **Timeline** section's next day does.
  - **Notes:**

- [ ] `AF7F` Close the details.
  - **Expected:** The table shows 'Candice Swift' alone.
  - **Notes:**

- [ ] `2AD6` Select the date in the **Next change** cell of 'Candice Swift'.
  - **Expected:**
    - The **Date** box shows the date chosen.
    - The **Reports to** cell of 'Candice Swift' reads 'Max Munk', with no dot.
    - **Reporting since** reads the date shown.
    - **Next change** is empty.
  - **Notes:**

- [ ] `EAF0` Use the browser's Back.
  - **Expected:** The **Date** box shows today.
  - **Notes:**

- [ ] `2EC0` Select the row's **⋯** button of 'Candice Swift', then **Open Next change**.
  - **Expected:** The **Date** box shows the date chosen.
  - **Notes:**

- [ ] `1060` Use the browser's Back.
  - **Expected:** The **Date** box shows today.
  - **Notes:**

- [ ] `CE5D` Open **Org chart** from the left-hand menu, and select the right arrow in the date row three times.
  - **Expected:** The **Date** box shows the date chosen.
  - **Notes:**

- [ ] `9B3E` Type `Candice` in **Find a person or team**, and choose 'Candice Swift'.
  - **Expected:** The card of 'Candice Swift' is under 'Max Munk'.
  - **Notes:**

### PEOPLE-TIME-10: Who Sees a Planned Change, and Taking It Back

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from PEOPLE-TIME-09.

**Preconditions:** PEOPLE-TIME-09 has been run. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `08F4` Type `Candice` in the search box.
  - **Expected:** **Reports to** of 'Candice Swift' reads 'Lorenza Thiel' alone.
  - **Notes:**

- [ ] `414F` Select the details button of 'Candice Swift'.
  - **Expected:** In the details, **Reports to** reads 'Lorenza Thiel', then in grey 'Max Munk from' the date chosen.
  - **Notes:**

- [ ] `B149` Sign out, sign in as the Feature Lead, `feature.lead@fathom.test`, open **People**, and type `Candice` in the search box.
  - **Expected:**
    - One row shows, 'Candice Swift'.
    - There is no **Next change** column.
  - **Notes:**

- [ ] `462B` Select the details button of 'Candice Swift'.
  - **Expected:** In the details, **Reports to** reads 'Lorenza Thiel', with no grey text after it.
  - **Notes:**

- [ ] `B6E2` Sign out, sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`, and open **People**.
  - **Expected:** The **People** page shows today.
  - **Notes:**

- [ ] `DD76` In the date row, select the right arrow three times, and type `Candice` in the search box.
  - **Expected:** **Reports to** of 'Candice Swift' reads 'Max Munk'.
  - **Notes:**

- [ ] `54D0` Select the **Reports to** cell of 'Candice Swift', press Enter, and choose 'Lorenza Thiel'.
  - **Expected:** **Reports to** reads 'Lorenza Thiel', after a hollow violet dot.
  - **Notes:**

- [ ] `E46F` Select **Today** in the date row, then the details button of 'Candice Swift', then **Show timeline** at the end of the details.
  - **Expected:** Above the red line, on the date chosen: a hollow violet dot, then "**Reports to** Max Munk changed from Lorenza Thiel", struck through.
  - **Notes:**

- [ ] `7CE6` Open **Drafts** from the left-hand menu, then **Private**.
  - **Expected:** The row of 'Candice Swift' reads, under **What changes**, "**Reports to** from Max Munk to Lorenza Thiel on" the date chosen.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### PEOPLE-TIME-11: A Manager's Timeline Lists Their Reports Joining and Leaving

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from PEOPLE-TIME-10.

**Preconditions:** Restore the Seed Data has been run. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `4A5F` Type `Van Wiza` in the search box, and select the details button of 'Van Wiza'.
  - **Expected:** The details of 'Van Wiza' open beside the table.
  - **Notes:**

- [ ] `0A13` Select **Show timeline** at the end of the details.
  - **Expected:**
    - Above the red line, on the first day of next quarter: "**Direct reports** Lilian Lang removed".
    - Below the line, days reading "**Direct reports**", a name, then added, such as "**Direct reports** Lilian Lang added".
  - **Notes:**

- [ ] `23FA` Clear the search box, type `Silje`, and open the timeline of 'Silje Holm-Schrøder' the same way.
  - **Expected:** Above the red line, on the first day of next quarter: "**Direct reports** Lilian Lang added".
  - **Notes:**

### PEOPLE-TIME-12: A Change of Position Planned for a Later Date

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from PEOPLE-TIME-11.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `294A` Type `Candice` in the search box.
  - **Expected:** One row shows, 'Candice Swift'. Note what its **Position** reads.
  - **Notes:**

- [ ] `6CDF` In the date row, select the right arrow three times.
  - **Expected:** The **Date** box shows the first day of the month three months from now.
  - **Notes:**

- [ ] `09DB` Select the **Position** cell of 'Candice Swift', press Enter, and choose another position, such as 'Test Engineer'.
  - **Expected:** **Position** reads the position chosen, after a hollow violet dot.
  - **Notes:**

- [ ] `E955` Select **Today** in the date row.
  - **Expected:** **Position** reads the position noted in `294A` alone, after a hollow violet dot.
  - **Notes:**

- [ ] `A288` Select the details button of 'Candice Swift'.
  - **Expected:** In the details, **Position**:
    - Reads the position noted in `294A`, after a hollow violet dot.
    - Then, in grey, the position chosen and "from" the date chosen.
  - **Notes:**

- [ ] `26A5` Open **Drafts** from the left-hand menu, then **Private**.
  - **Expected:** The row of 'Candice Swift' reads, under **What changes**, "**Position** from" the position noted "to" the position chosen "on" the date chosen.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### PEOPLE-TIME-13: Changes Over Time in New Column

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as PEOPLE-TIME-12.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `C41E` Select **New column**.
  - **Expected:**
    - The **New column** dialog opens, its **Type** **Text**.
    - **Changes over time** is ticked, above **Required**.
  - **Notes:**

- [ ] `A9F2` Select **Cancel**.
  - **Expected:** The dialog closes, and no column is added.
  - **Notes:**

### PEOPLE-TIME-14: A Column's Coming Value and Timeline

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as PEOPLE-TIME-13.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `3E68` Type `Lilian` in the search box.
  - **Expected:** One row shows, 'Lilian Lang', whose **Site** reads 'Kestrel Bay'.
  - **Notes:**

- [ ] `B0D3` Select the details button of 'Lilian Lang'.
  - **Expected:** In the details, **Site**:
    - Reads 'Kestrel Bay'.
    - Then, in grey, 'Ashgrove from' a day three months from today.
  - **Notes:**

- [ ] `62FA` Select **Show timeline** at the end of the details.
  - **Expected:**
    - The timeline opens under the details.
    - Its latest day, three months from today, reads "**Site** Ashgrove changed from Kestrel Bay".
    - A day a year and a half after the start reads "**Site** Kestrel Bay changed from Northmere Labs".
    - The earliest day reads **Start**, and lists "**Site** Northmere Labs".
  - **Notes:**

### PEOPLE-TIME-15: A Column's Change Planned for a Later Date

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as PEOPLE-TIME-14.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `E1C4` Type `Simone Jean` in the search box.
  - **Expected:** One row shows, 'Simone Jean', whose **Site** reads 'Corran Quay'.
  - **Notes:**

- [ ] `7C25` In the date row, select the right arrow three times.
  - **Expected:** The **Date** box shows the first day of the month three months from now.
  - **Notes:**

- [ ] `D8A4` Select the **Site** cell of 'Simone Jean', press Enter, and choose 'Ashgrove'.
  - **Expected:** **Site** reads 'Ashgrove', after a hollow violet dot.
  - **Notes:**

- [ ] `40BE` Select **Today** in the date row.
  - **Expected:**
    - **Site** reads 'Corran Quay' alone, with no mark.
    - **Next change** reads the date chosen, after a hollow violet dot.
  - **Notes:**

- [ ] `F37C` Select the details button of 'Simone Jean'.
  - **Expected:** In the details, **Site**:
    - Reads 'Corran Quay', with no mark.
    - Then, in grey, 'Ashgrove from' the date chosen.
    - **Next change** reads the date chosen, after a hollow violet dot.
  - **Notes:**

- [ ] `19E6` Open **Drafts** from the left-hand menu, then **Private**.
  - **Expected:** The row of 'Simone Jean' reads, under **What changes**, "**Site** from Corran Quay to Ashgrove on" the date chosen.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.
