---
title: "Manual Test: People Over Time"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/people-page.tsx", "apps/web/src/people-actions.ts", "apps/web/src/people-grid.tsx", "apps/web/src/person-panel.tsx", "apps/web/src/date-control.tsx", "apps/server/src/data/people.ts", "apps/server/src/data/people-reads.ts", "apps/server/src/data/people-table-reads.ts", "apps/server/src/data/person-fields.ts", "packages/seed/src/**", "packages/fixtures/src/**", "apps/web/src/person-timeline.tsx", "apps/web/src/record-timeline.tsx", "apps/server/src/data/person-timeline.ts", "apps/web/src/coming-manager.tsx", "apps/web/src/draft-details.tsx", "apps/server/src/data/planned-lines.ts", "apps/server/src/data/timeline-drafts.ts", "apps/web/src/coming-values.tsx", "apps/web/src/column-dialog.tsx"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/org-chart-manual-test.md"]
last_updated: "2026-12-16"
---

# Manual Test: People Over Time

## Scope

Verifies the **People** page on another date:

- The date row, and who is listed on an earlier and a later date, planned hires included.
- A person's details beside the table as the date changes, for someone who has left.
- A person's timeline: opening it, choosing a day from it, and closing it.
- A change of manager planned for a later date: drafted, shown on today, approved and read on its date, and unseen by a role that sees no other dates.
- A manager's timeline listing their reports joining and leaving, and a column's coming value and timeline.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Manager:** `engineering.manager@fathom.test`
- **Engineering Director:** `engineering.director@fathom.test`
- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data) and [Submit](manual-test-basics.md#submit).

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

- [ ] `282A` Search for `TBD`.
  - **Expected:** No row shows.
  - **Notes:**

### PEOPLE-TIME-03: A Later Date Lists Every Planned Hire Not Yet Filled

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as PEOPLE-TIME-02.

**Preconditions:** **People** page open, showing the first day of last month.

- [ ] `F799` Select **Today** in the date row.
  - **Expected:** The **Date** box shows today's date.
  - **Notes:**

- [ ] `4931` Search for `TBD`.
  - **Expected:** The planned hires with temporary IDs show, each starting **TBD-**.
  - **Notes:**

- [ ] `28E7` In the date row, select the right arrow three times.
  - **Expected:**
    - The **Date** box shows the first day of the month three months from now.
    - The same planned hires show as on today, whatever month each is expected.
  - **Notes:**

- [ ] `7DC5` Search for `Chatura`.
  - **Expected:** One row shows, 'Chatura Abbott', who has started by then.
  - **Notes:**

### PEOPLE-TIME-04: A Person's Details Follow the Date Shown

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as PEOPLE-TIME-03.

**Preconditions:** **People** page open, showing today.

- [ ] `1B31` Search for `E10001`.
  - **Expected:** No row shows.
  - **Notes:**

- [ ] `6382` Select **Views**, then **Show departed**.
  - **Expected:** The item is ticked, and the menu stays open.
  - **Notes:**

- [ ] `489C` Press Esc.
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

- [ ] `84CB` In the date row, select the right arrow once.
  - **Expected:**
    - The table shows no row for her.
    - Her details stay open, with the red **Left** box.
    - Her **End** under **Details** reads her end date, before the day shown.
  - **Notes:**

**Afterwards:** Open the **Views** menu above the table, and select **Clear view**.

### PEOPLE-TIME-05: A Manager Is Changed From an Earlier Date in the Table

Proved by automated tests in `apps/web/src/people-page.test.tsx` ("changes only managers from an earlier date, dated from it") and `apps/web/src/people-grid.test.tsx`.

### PEOPLE-TIME-06: A Role That Sees No Other Dates Has No Date Row

Covered by [PEOPLE-TIME-10](#people-time-10-a-role-that-sees-no-other-dates-sees-no-planned-change) `40AA`.

### PEOPLE-TIME-07: A Person's Timeline

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from PEOPLE-TIME-04.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `3C7E` Search for `Carmine Labadie`.
  - **Expected:** One row shows, 'Carmine Labadie'.
  - **Notes:**

- [ ] `D9D4` Select the details button of 'Carmine Labadie'.
  - **Expected:** The details open beside the table.
  - **Notes:**

- [ ] `6160` Select **Show timeline** at the end of the details.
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

- [ ] `EAA2` Select the timeline's **×**.
  - **Expected:**
    - The timeline closes, and the details stay open.
    - The cursor is back on **Show timeline**.
  - **Notes:**

### PEOPLE-TIME-08: A Change of Manager Planned for a Later Date

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from PEOPLE-TIME-07.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `F7A0` Search for `Candice`, and write down the date **Reporting since** reads.
  - **Expected:** One row shows, 'Candice Swift', whose **Reports to** reads 'Lorenza Thiel'.
  - **Notes:**

- [ ] `8F50` In the date row, select the right arrow three times.
  - **Expected:** The **Date** box shows the first day of the month three months from now.
  - **Notes:**

- [ ] `9B23` Select the **Reports to** cell of 'Candice Swift', press Enter, and choose 'Max Munk'.
  - **Expected:**
    - **Reports to** reads 'Max Munk', after a hollow violet dot.
    - **Reporting since** reads the date shown, such as "Feb 1, 2027".
  - **Notes:**

- [ ] `693B` Select **Today** in the date row.
  - **Expected:**
    - **Reports to** reads 'Lorenza Thiel' alone, with no dot.
    - **Reporting since** reads the date noted in `F7A0`.
    - **Next change**, after **End**, reads the date chosen, after a hollow violet dot.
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

**Afterwards:** Run Submit.

### PEOPLE-TIME-09: A Planned Change Approved, Then Read on Its Date

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from PEOPLE-TIME-08.

**Preconditions:** PEOPLE-TIME-08 has been run. Signed in with this account. **Drafts** page open from the left-hand menu, showing **To decide**.

- [ ] `9E9C` Search for `Candice`.
  - **Expected:** One row shows, 'Candice Swift', whose **What changes** reads "**Reports to** from Lorenza Thiel to Max Munk on" the date chosen.
  - **Notes:**

- [ ] `FBE8` Select the row's **⋯** button, then **Approve draft…**, then **Approve**.
  - **Expected:** The row is no longer listed.
  - **Notes:**

- [ ] `9FAE` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page shows today.
  - **Notes:**

- [ ] `5CC7` Search for `Candice`.
  - **Expected:**
    - **Reports to** of 'Candice Swift' reads 'Lorenza Thiel' alone, with no dot.
    - **Next change** reads the date chosen, with no dot.
  - **Notes:**

- [ ] `130E` Select the details button of 'Candice Swift'.
  - **Expected:**
    - In the details, **Reports to** reads 'Lorenza Thiel', then in grey 'Max Munk from' the date chosen, with no dot.
    - **Next change**, after **End**, reads the date chosen, as the **Timeline** section's next day does.
  - **Notes:**

- [ ] `2AD6` Select the date in the **Next change** cell of 'Candice Swift'.
  - **Expected:**
    - The **Date** box shows the date chosen.
    - The **Reports to** cell of 'Candice Swift' reads 'Max Munk', with no dot.
    - **Reporting since** reads the date shown.
    - **Next change** is empty.
  - **Notes:**

- [ ] `CE5D` Open **Org chart** from the left-hand menu, and select the right arrow in the date row three times.
  - **Expected:** The **Date** box shows the date chosen.
  - **Notes:**

- [ ] `9B3E` Type `Candice` in **Search**, and choose 'Candice Swift'.
  - **Expected:** The card of 'Candice Swift' is under 'Max Munk'.
  - **Notes:**

### PEOPLE-TIME-10: A Role That Sees No Other Dates Sees No Planned Change

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as PEOPLE-TIME-09. Step `B149` signs in as another account.

**Preconditions:** PEOPLE-TIME-09 has been run.

- [ ] `B149` Sign out, and sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:** Fathom opens on the Overview, which reads "Acting as Feature Lead".
  - **Notes:**

- [ ] `40AA` Select the **People** page in the left-hand menu.
  - **Expected:**
    - There is no date row, and nothing says why it is missing.
    - The table starts right under the search box's row.
    - There is no **Next change** column.
  - **Notes:**

- [ ] `4D23` Search for `Candice`.
  - **Expected:** One row shows, 'Candice Swift'.
  - **Notes:**

- [ ] `462B` Select the details button of 'Candice Swift'.
  - **Expected:** In the details, **Reports to** reads 'Lorenza Thiel', with no grey text after it.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### PEOPLE-TIME-11: A Manager's Timeline Lists Their Reports Joining and Leaving

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from PEOPLE-TIME-10.

**Preconditions:** Restore the Seed Data has been run. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `0D92` Search for `Van Wiza`.
  - **Expected:** The row of 'Van Wiza' shows.
  - **Notes:**

- [ ] `4A5F` Select the details button of 'Van Wiza'.
  - **Expected:** The details of 'Van Wiza' open beside the table.
  - **Notes:**

- [ ] `0A13` Select **Show timeline** at the end of the details.
  - **Expected:**
    - Above the red line, on the first day of next quarter: "**Direct reports** Lilian Lang removed".
    - Below the line, days reading "**Direct reports**", a name, then added, such as "**Direct reports** Lilian Lang added".
  - **Notes:**

- [ ] `5398` Search for `Silje`.
  - **Expected:** The row of 'Silje Holm-Schrøder' shows.
  - **Notes:**

- [ ] `7499` Select the details button of 'Silje Holm-Schrøder'.
  - **Expected:** The details of 'Silje Holm-Schrøder' open beside the table.
  - **Notes:**

- [ ] `23FA` Select **Show timeline** at the end of the details.
  - **Expected:** Above the red line, from the top:
    - "**Feature teams** Search removed".
    - On the first day of next quarter, "**Direct reports** Lilian Lang added".
    - "**Direct reports** Chatura Abbott added".
  - **Notes:**

### PEOPLE-TIME-12: A Change of Position Planned for a Later Date

Covered by [PEOPLE-TIME-08](#people-time-08-a-change-of-manager-planned-for-a-later-date), and proved by automated tests in `apps/web/src/next-change-column.test.tsx`.

### PEOPLE-TIME-13: Changes Over Time in New Column

Proved by automated tests in `apps/web/e2e/dated-columns.test.ts`.

### PEOPLE-TIME-14: A Column's Coming Value and Timeline

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as PEOPLE-TIME-11.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. **People** page open from the left-hand menu, showing today.

- [ ] `3E68` Search for `Lilian`.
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

Covered by [PEOPLE-TIME-08](#people-time-08-a-change-of-manager-planned-for-a-later-date) and [PEOPLE-TIME-14](#people-time-14-a-columns-coming-value-and-timeline), and proved by automated tests in `apps/web/e2e/dated-columns.test.ts`.
