---
title: "Manual Test: Feature Teams"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/org-chart*", "apps/web/src/people-grid.tsx", "apps/web/src/feature-team*", "apps/web/src/choice-picker.tsx", "apps/server/src/data/feature-teams.ts", "apps/server/src/data/feature-team-days.ts", "apps/server/src/data/feature-team-rules.ts", "apps/server/src/data/feature-team-memberships.ts", "apps/server/src/data/feature-team-sight.ts", "apps/server/src/data/feature-team-reads.ts", "apps/server/src/data/feature-team-records.ts", "apps/server/src/data/feature-team-decisions.ts", "apps/server/src/data/feature-team-undo.ts", "apps/server/src/data/feature-team-removals.ts", "packages/seed/src/**", "packages/fixtures/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/org-chart.md"]
last_updated: "2026-12-19"
---

# Manual Test: Feature Teams

## Scope

Verifies feature teams on the **Org chart** page:

- How each team is drawn under its lead, and a team's panel.
- What a reader who may not change teams sees: no change buttons and no **New feature team**.
- Proposing a lead and adding a team, as drafts, with their marks on the chart and in the panel.
- Removing a team: refused while a feature uses it, and taking back a team just added.
- Planned hires on a team, from their allocations, and as its lead, chosen in a team's panel.
- Changing teams from another date.
- Approving a team's draft on the Drafts page.
- Using a team's panel from the keyboard.
- Each person's feature teams on the **People** page, grouped by team.

The seeded feature teams are listed in [Development Setup](../design/development-setup.md#fictional-data).

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Manager:** `engineering.manager@fathom.test`, which proposes changes to feature teams
- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager", which also removes feature teams
- **Engineering Director:** `engineering.director@fathom.test`, which approves feature teams
- **Product Manager:** `product.manager@fathom.test`, which sees feature teams but does not change them

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data), [Submit](manual-test-basics.md#submit) and [Discard the Private Changes](manual-test-basics.md#discard-the-private-changes).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms this test uses, among them the teams switch, the Feature teams button, the team panel, the change button and marks.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### FT-01: The Chart Draws Feature Teams Under Their Leads

**Account:** Product Manager, `product.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. Select the **Org chart** page in the left-hand menu.

- [ ] `0FC9` Choose **Feature teams** in the teams switch.
  - **Expected:**
    - The chart is drawn again with the feature teams side by side.
    - 'Mobile apps' is on the card of 'Atmananda Ganaka'.
    - 'Payments core' is on the card of 'Gilda Effertz'.
    - 'Search and discovery' is on the card of 'Lorenza Thiel'.
    - A yellow dot is before 'Search and discovery' on that card.
    - A card named 'Platform reliability' has the position "No feature lead".
    - The cards of 'Mobile apps' have an orange band.
    - The cards of 'Payments core' have a teal band.
    - The cards of 'Search and discovery' have an indigo band.
    - The cards of 'Platform reliability' have no band.
  - **Notes:**

- [ ] `71A1` Click the card named 'Platform reliability'.
  - **Expected:**
    - The team panel opens beside the chart, titled 'Platform reliability'.
    - The card named 'Platform reliability' is fully in view, to the left of the panel.
    - A **Details** section has two rows:
      - **Name**, reading 'Platform reliability'.
      - **Colour**, reading "None".
    - A **Members** section has two rows:
      - **Feature lead**, reading "None".
      - **Members**, listing 'Fulcran Deschamps' alone.
    - No row has a change button.
    - The **⋯** at the top of the panel offers **Copy link** alone.
  - **Notes:**

- [ ] `8BA2` Select the Feature teams button, then 'Search and discovery'.
  - **Expected:**
    - The team panel is titled 'Search and discovery'.
    - **Name** has a yellow dot before 'Search and discovery'.
    - Under it, a green dot is before 'Search'.
    - **Feature lead** reads 'Lorenza Thiel'.
    - **Members** lists 'Valéry Caron' and 'Yara Habel', among others.
    - **Members** does not list 'Lorenza Thiel'.
  - **Notes:**

- [ ] `B796` Choose **Reporting teams** in the teams switch.
  - **Expected:** The chart shows managers and their reports.
  - **Notes:**

- [ ] `D867` Click the card of 'Lorenza Thiel'.
  - **Expected:**
    - The details of 'Lorenza Thiel' open beside the chart.
    - The **Details** section's **Feature teams** row names 'Payments core'.
    - The **Reporting** section's rows read **Team name** and **Direct reports**.
    - A **Feature teams** section, after **Reporting**, has one row, **Leads**, reading 'Search and discovery' after a yellow dot.
  - **Notes:**

- [ ] `D54D` Select 'Search and discovery' in the **Leads** row.
  - **Expected:**
    - The chart shows feature teams.
    - The team panel, titled 'Search and discovery', is open beside the chart.
  - **Notes:**

### FT-02: An Engineering Manager Proposes a Lead

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from FT-01.

**Preconditions:** Signed in with this account.

- [ ] `9CA3` Select the **Org chart** page in the left-hand menu.
  - **Expected:** The chart opens.
  - **Notes:**

- [ ] `B377` Choose **Feature teams** in the teams switch.
  - **Expected:** The chart shows feature teams.
  - **Notes:**

- [ ] `180D` Select the Feature teams button, then 'Platform reliability'.
  - **Expected:**
    - The team panel opens, titled 'Platform reliability'.
    - **Name**, **Colour** and **Feature lead** each have a change button.
    - **Members** has none.
  - **Notes:**

- [ ] `5A69` Select the change button in the **Feature lead** row.
  - **Expected:**
    - A list of people opens under the row.
    - The cursor is in a box above it.
    - Each person has a grey line under their name: their position, then their reporting team's name, or "reports to" and their manager's name.
    - Pointed at, a person is on a light grey background, with their name and the line under it easy to read.
  - **Notes:**

- [ ] `B682` Type `Polly`, and select 'Polly Smith'.
  - **Expected:**
    - **Feature lead** reads 'Polly Smith'.
    - A hollow violet dot is before it.
    - Under it, a green dot alone.
    - On the chart, the card reading 'Platform reliability' and "No feature lead" is gone.
    - The card of 'Polly Smith' is at the top of the team in its place.
    - 'Platform reliability' is under her position.
    - The team's members are under her card.
  - **Notes:**

- [ ] `5C99` Run [Submit](manual-test-basics.md#submit).
  - **Expected:**
    - A notification says "Submitted 1 change. 2 wait for drafts by Engineering Operations Manager and Engineering Director."
    - The Private button reads **Private (2)**.
  - **Notes:**

### FT-03: A Workforce Administrator Adds and Removes

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from FT-02.

**Preconditions:** Signed in with this account. Select the **Org chart** page in the left-hand menu, and choose **Feature teams** in the teams switch.

- [ ] `544D` Select the Feature teams button, then **New feature team**.
  - **Expected:**
    - A panel titled **New feature team** opens.
    - A **Details** section has a **Name** row with an empty box, then a **Feature lead** row with a change button.
    - There is no **Members** row.
    - **Cancel** and **Add** are at the foot.
  - **Notes:**

- [ ] `63E3` Type `Fictional data team` in the **Name** box.
  - **Expected:** The **Name** box holds `Fictional data team`.
  - **Notes:**

- [ ] `D763` Select the change button in the **Feature lead** row.
  - **Expected:** A list of people opens under the row.
  - **Notes:**

- [ ] `9D7E` Type `Branson`, and press Enter.
  - **Expected:** **Feature lead** reads 'Branson O'Keefe'.
  - **Notes:**

- [ ] `492D` Select **Add**.
  - **Expected:**
    - The panel's title is a hollow violet dot, then `Fictional data team`.
    - On the chart, a card for 'Branson O'Keefe' is named `Fictional data team`.
  - **Notes:**

- [ ] `7CF8` Select the Feature teams button, then 'Data pipeline'.
  - **Expected:** The team panel is titled 'Data pipeline'.
  - **Notes:**

- [ ] `473A` Select **Remove feature team** in the **⋯** at the top of the panel.
  - **Expected:**
    - A notification says "The feature Timesheet Sync uses this feature team, so this feature team can't be removed while it does."
    - The panel's title, 'Data pipeline', has no dot.
    - The **⋯** still offers **Remove feature team**.
  - **Notes:**

- [ ] `CF25` Select the Feature teams button, then `Fictional data team`.
  - **Expected:**
    - The panel's title is a hollow violet dot, then `Fictional data team`.
    - **Members** reads "None".
    - The **⋯** at the top of the panel offers **Copy link**, then **Discard private change** and **Remove feature team**.
  - **Notes:**

- [ ] `B569` Select **Remove feature team** in the **⋯**.
  - **Expected:**
    - The team panel closes.
    - No card on the chart names `Fictional data team`.
    - The Feature teams button's list doesn't offer `Fictional data team`.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

### FT-04: An Approver Approves a Team's Draft

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from FT-03.

**Preconditions:** Signed in with this account. Select the **Drafts** page in the left-hand menu, then **To decide** beside the page's title.

- [ ] `A4F5` Search for `Platform reliability`.
  - **Expected:**
    - One row is listed, whose **Record** reads 'Platform reliability' and **Type** "Feature team".
    - Its **What changes** sets **Feature lead** to "Polly Smith".
    - Its **Made by** reads "Engineering Manager".
  - **Notes:**

- [ ] `B5F5` Tick that row's tick box.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `897A` Select **Approve 1 draft…**.
  - **Expected:** A dialog titled "Approve 1 draft?" opens, with an **Approve** button.
  - **Notes:**

- [ ] `638F` Select **Approve** in the dialog.
  - **Expected:**
    - The dialog closes.
    - A notification says "Approved 1 draft."
  - **Notes:**

- [ ] `EC96` Select the **Org chart** page in the left-hand menu.
  - **Expected:** The chart opens.
  - **Notes:**

- [ ] `5A17` Choose **Feature teams** in the teams switch.
  - **Expected:**
    - The first card of 'Platform reliability' is that of 'Polly Smith'.
    - The cards of the team's other members are under it, with no dots.
  - **Notes:**

### FT-05: A Team's Panel Works From the Keyboard

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from FT-04.

**Preconditions:** Signed in with this account. Select the **Org chart** page in the left-hand menu, choose **Feature teams** in the teams switch, then select the Feature teams button, then 'Payments core'.

- [ ] `78FD` Click the panel's title, 'Payments core'.
  - **Expected:** The team panel is still open, titled 'Payments core'.
  - **Notes:**

- [ ] `ED8F` Press Tab until the panel's **×** has a visible outline.
  - **Expected:** The panel's **×** has a visible outline.
  - **Notes:**

- [ ] `32BC` Press Tab until the change button in the **Feature lead** row has the outline.
  - **Expected:** The outline is on the change button in the **Feature lead** row.
  - **Notes:**

- [ ] `637C` Press Enter.
  - **Expected:**
    - A list of people opens under the row.
    - The cursor is in a box above it.
  - **Notes:**

- [ ] `AB97` Type `Rosendo`, and press Enter.
  - **Expected:**
    - The list closes.
    - **Feature lead** reads 'Rosendo Champlin'.
    - A hollow violet dot is before his name.
    - The outline is on the change button in the **Feature lead** row.
  - **Notes:**

- [ ] `5EC4` Press Tab until **Discard private change** has the outline.
  - **Expected:** **Discard private change** has a visible outline.
  - **Notes:**

- [ ] `01D7` Press Enter.
  - **Expected:**
    - **Feature lead** no longer reads 'Rosendo Champlin'.
    - No dot is in the panel.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### FT-06: The Org Chart Moves Through Time

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FT-05.

**Preconditions:** Restore the Seed Data has been run. Signed in with this account. Select the **Org chart** page in the left-hand menu, and choose **Feature teams** in the teams switch.

- [ ] `1C5A` Look at the row between the page's heading and the chart.
  - **Expected:**
    - A **Date** box shows today's date, written as year, month and day, such as "2026-12-14".
    - Beside it are a left arrow, a timeline marked with January of each year, such as "Jan 2026" and "Jan 2027", a right arrow and a **Today** button.
  - **Notes:**

- [ ] `E122` Clear the **Date** box, and type the first day of the month seven months before the current one, as digits alone, such as `20260501` on a seed restored on 14 December 2026.
  - **Expected:**
    - The **Date** box shows the date typed.
    - 'Data pipeline' is on the card of 'Carmine Labadie'.
  - **Notes:**

- [ ] `9C4A` Clear the **Date** box, and type the first day of the month five months before the current one, as digits alone, such as `20260701` on a seed restored on 14 December 2026.
  - **Expected:**
    - The **Date** box shows the date typed.
    - The card of 'Aymon Garcia' is under 'Mobile apps'.
    - No card of 'Aymon Garcia' is under 'Integrations'.
  - **Notes:**

- [ ] `E48C` Drag the timeline's handle well to the left, and let go.
  - **Expected:**
    - While dragging, a label shows the month under the handle.
    - The handle stays where it was let go.
    - The chart redraws once, showing only the teams with members or a draft that month, which may be none.
    - The **Date** box shows the first day of that month.
  - **Notes:**

- [ ] `D028` Select **Today**.
  - **Expected:**
    - The **Date** box shows today's date.
  - **Notes:**

### FT-07: Readers Without Personal Details Have No Other Date

Proved by automated tests in `apps/web/src/org-chart-page-feature-team-changes.test.tsx`.

### FT-08: Changes Take Effect From the Date Shown

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FT-06.

**Preconditions:** Signed in with this account. Select the **Org chart** page in the left-hand menu, and choose **Feature teams** in the teams switch; it shows today.

- [ ] `8A8C` Select the right arrow once.
  - **Expected:** The **Date** box shows the first day of next month.
  - **Notes:**

- [ ] `10CE` Select the Feature teams button, then 'Payments core'.
  - **Expected:** The team panel is titled 'Payments core'.
  - **Notes:**

- [ ] `26AA` Select the change button in the **Feature lead** row.
  - **Expected:** A list of people opens under the row.
  - **Notes:**

- [ ] `4B7E` Type `Branson`, and press Enter.
  - **Expected:**
    - **Feature lead** reads 'Branson O'Keefe'.
    - A hollow violet dot is before his name.
    - No date is after his name.
    - On the chart, the card of 'Branson O'Keefe' is at the top of the team.
  - **Notes:**

- [ ] `F487` Select **Today**.
  - **Expected:**
    - **Feature lead** still reads 'Branson O'Keefe', after a hollow violet dot.
    - After his name, in grey, "from" and the first day of next month, such as "from Jan 1, 2027".
  - **Notes:**

- [ ] `77F1` Select **Discard private change** in the **⋯** at the top of the panel.
  - **Expected:**
    - No dot is in the panel.
    - **Feature lead** doesn't read 'Branson O'Keefe'.
  - **Notes:**

### FT-09: An Earlier Date Is Read Only Without the Right to Change Dates

Proved by automated tests in `apps/web/src/org-chart-page-feature-team-changes.test.tsx` and `apps/web/src/feature-team-panel.test.tsx`.

### FT-10: Choices Show Their Descriptions

Proved by automated tests in `apps/web/src/choice-picker.test.tsx`.

### FT-11: A Team's Lead Is Taken Away

Proved by automated tests in `apps/web/src/choice-picker.test.tsx` and `apps/web/src/feature-team-panel.test.tsx`.

### FT-12: People Names Each Person's Feature Teams

Covered by [FT-13](#ft-13-people-grouped-by-feature-teams).

### FT-13: People Grouped by Feature Teams

**Account:** Product Manager, `product.manager@fathom.test`, changed from FT-08.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. Select the **People** page in the left-hand menu.

- [ ] `C5B9` Choose **Feature teams** in the Group by menu.
  - **Expected:**
    - The button reads **Group by: Feature teams**.
    - The group headings name the feature teams in order of name, from "Data pipeline" to "Search", then "No feature team".
    - Each heading shows how many people and planned hires are under it, such as "15 people".
  - **Notes:**

- [ ] `DC77` Search for `Carson`.
  - **Expected:**
    - 'Carson Mills' shows under "Integrations" and again under "Payments core".
    - Each of the two rows has a dimmed "+1" after the name.
    - A **Feature teams** column follows the **Reporting team** column.
    - Its cells read "Integrations, Payments core", each name after a small square in its team's colour.
  - **Notes:**

- [ ] `E9DE` Point at the "+1" in the row under "Payments core".
  - **Expected:** A tip reads "Also under Integrations".
  - **Notes:**

- [ ] `7128` Search for `Backend engineer 1`.
  - **Expected:**
    - 'Backend engineer 1' shows under "No feature team".
    - Its **Feature teams** cell is empty.
  - **Notes:**

- [ ] `30E0` Search for `REQ-2053`.
  - **Expected:**
    - One row shows, 'Data engineer', under "No feature team".
    - Its **Feature teams** cell is empty.
  - **Notes:**

**Afterwards:** Open the Views menu and select **Clear view**.

### FT-14: Planned Hires on a Feature Team

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from FT-13.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. Select the **Org chart** page in the left-hand menu, and choose **Feature teams** in the teams switch.

- [ ] `7464` Type `Data engineer` in the finder, and select the one planned hire it offers.
  - **Expected:**
    - The chart centres on a card with a dashed edge, at the top of 'Field tools' as its lead.
    - It reads 'Data engineer', then 'Software Engineer'.
    - Under them, a grey box reads "Planned, expected" and the name of last month, such as "Planned, expected Nov 2026".
    - Under that, a small square in the team's colour and 'Field tools', then "Hide" and a number of members.
    - The team's people are under it.
  - **Notes:**

- [ ] `ABCE` Select the Feature teams button, then 'Field tools'.
  - **Expected:**
    - The team panel opens, titled 'Field tools'.
    - **Feature lead** reads 'Data engineer', then "#HIRE-" and a number.
    - Under them, in small grey text, it reads "Expected" and the name of last month, such as "Expected Nov 2026".
    - **Members** lists people by name, and not 'Data engineer'.
    - No grey box reads "Planned".
  - **Notes:**

- [ ] `B55C` Clear the **Date** box, and type the first day of the month three months after the current one, as digits alone, such as `20270301` on a seed restored on 14 December 2026.
  - **Expected:**
    - The **Date** box shows the date typed.
    - The team panel still shows 'Field tools'.
  - **Notes:**

- [ ] `A516` Read the **Feature lead** row of the team panel.
  - **Expected:**
    - It reads "Engineering Manager, TBD-" and a number, in grey italics, then "#HIRE-" and another number.
    - Under them, in small grey text, it reads "No target date".
  - **Notes:**

- [ ] `0C0A` Close the team panel, and find the card that names 'Field tools'.
  - **Expected:**
    - The card has a grey dashed edge.
    - It reads "Engineering Manager, TBD-" and the number, in grey italics, with no position under it.
    - Under them, in order: a grey box reading "Planned, no target date"; a small square in the team's colour and 'Field tools'; then "Hide" and a number of members.
    - Nothing on the card overlaps the cards under it.
    - The cards under it are the team's people; none reads 'Data engineer'.
  - **Notes:**

- [ ] `E261` Select the Feature teams button, then 'Payments core'.
  - **Expected:**
    - The **Date** box still shows the date typed at `B55C`.
    - **Members** lists people by name alone.
    - **Planned hires** lists 'Payments tester', then "#HIRE-" and a number.
    - Under it, in small grey text, it reads "Expected" and a month, such as "Expected Mar 2027".
    - No grey box reads "Planned".
  - **Notes:**

**Afterwards:** Select **Today**.

### FT-15: A Planned Hire Is Made a Team's Lead

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from FT-14.

**Preconditions:** Run Restore the Seed Data. Signed in with this account. Select the **Org chart** page in the left-hand menu, and choose **Feature teams** in the teams switch.

- [ ] `5E27` Select the Feature teams button, then 'Identity'.
  - **Expected:** The team panel opens, titled 'Identity'.
  - **Notes:**

- [ ] `C0F4` Select the change button in the **Feature lead** row, and type `SDET`.
  - **Expected:**
    - The list shows planned hires first, then people.
    - 'SDET, REQ-2042' is first, greyed out, with "Can't lead before" and a month in grey under it, such as "Can't lead before Feb 2027".
    - "SDET, TBD-" and a number is next, in grey italics, with "No target date" in grey under it.
  - **Notes:**

- [ ] `2D6E` Choose "SDET, TBD-" and its number.
  - **Expected:**
    - **Feature lead** reads "SDET, TBD-" and its number, in grey italics, after a hollow violet dot, followed by "#HIRE-" and a number.
    - Under it, in small grey text, it reads "No target date".
    - Under that, a line after a green dot reads 'Susan Corwin'.
  - **Notes:**

- [ ] `E83A` Find the card that names 'Identity' on the chart.
  - **Expected:**
    - The card has a grey dashed edge, and reads "SDET, TBD-" and its number, in grey italics.
    - The square in the team's colour and 'Identity' are under its grey "Planned, no target date" box.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes.

### FT-16: A Refused Planned Hire Stays Chosen, With the Reason

Proved by automated tests in `apps/web/src/feature-team-panel-hires.test.tsx`.

### FT-17: A Planned Hire Leads From the Month It's Expected

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as FT-15.

**Preconditions:** Signed in with this account. **Org chart** page open, with **Feature teams** chosen in the teams switch, showing today.

- [ ] `A47E` Select the Feature teams button, then 'Integrations'.
  - **Expected:** The team panel opens, titled 'Integrations'.
  - **Notes:**

- [ ] `5F1A` Select the change button in the **Feature lead** row, and type `Platform engineer`. Write down the month in grey under it.
  - **Expected:** 'Platform engineer' is greyed out, with "Can't lead before" and a month in grey under it.
  - **Notes:**

- [ ] `8C3D` Press Esc.
  - **Expected:** The list closes, and **Feature lead** is as it was.
  - **Notes:**

- [ ] `3C81` Clear the **Date** box, and type the first day of the month written down at `5F1A`, as digits alone, such as `20270501` for May 2027.
  - **Expected:** The **Date** box shows the date typed, and the team panel still shows 'Integrations'.
  - **Notes:**

- [ ] `0F6A` Select the change button in the **Feature lead** row, type `Platform engineer`, and choose it.
  - **Expected:**
    - No red line shows under **Feature lead**.
    - **Feature lead** reads 'Platform engineer', after a hollow violet dot, followed by "#HIRE-" and a number.
  - **Notes:**

**Afterwards:** Run Discard the Private Changes, then select **Today**.
