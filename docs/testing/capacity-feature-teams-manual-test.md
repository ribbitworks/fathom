---
title: "Manual Test: Capacity's Feature Teams"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/capacity-feature-teams*", "apps/web/src/team-months*", "apps/web/src/team-labels*", "apps/server/src/data/feature-team-memberships.ts", "packages/shared/src/team-members.ts", "packages/seed/src/**", "packages/fixtures/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/capacity.md"]
last_updated: "2026-12-13"
---

# Manual Test: Capacity's Feature Teams

## Scope

Verifies the **Feature teams** tab of the **Capacity** page:

- How the table of feature teams by month looks, and moving through it with the strip of quarters under the buttons above it.
- Grouping its rows, counting them in **Metrics**, and keeping it to the people on a feature team in any month.
- Planned hires on a feature team, under it on this tab and on **Allocations**.
- How it agrees with the **Org chart** on a chosen month.
- An approved allocation putting someone on a team, on this tab and on the **Org chart**.
- Moving around it from the keyboard.

The seeded feature teams are listed in [Development Setup](../design/development-setup.md#fictional-data).

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Engineering Director:** `engineering.director@fathom.test`
- **Engineering Manager:** `engineering.manager@fathom.test`
- **Executive:** `executive@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data) and [Submit](manual-test-basics.md#submit).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as a page's tabs, the Group by menu, the Draft menu, the Private button and the team panel.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### FA-01: The Page Opens at the Current Month

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Restore the Seed Data has been run. Signed in with this account.

- [ ] `25EE` Select the **Capacity** page in the left-hand menu, then the **Feature teams** tab.
  - **Expected:**
    - The page is headed **Capacity**, with **Feature teams** chosen in its tabs.
    - Above the table, in order: a search box, **Feature teams**, the Draft menu's button reading **Drafts & Live**, **Metrics** and **Group by**.
    - The rows show as one list, with no group names.
    - Under the buttons, the strip of quarters, with **‹** before it, and **›** and **Today** after it.
    - The table has a **Person** column on the left and a column for each month, with a line between each column.
  - **Notes:**

- [ ] `428B` Look at the month headings without scrolling.
  - **Expected:**
    - The current month is the second month beside the **Person** column, after last month.
    - Its heading is underlined in red.
  - **Notes:**

- [ ] `B7C1` Look at the strip of quarters.
  - **Expected:**
    - Its first quarter is the one holding the month a year before the current one, and its last the one holding the month eleven months after it, each named with its year, such as "Q4 2025".
    - The quarter holding the current month is underlined in red.
    - The quarters whose months are on screen in the table are shaded light blue.
  - **Notes:**

### FA-02: Names and Months Stay in View

Covered by [FA-13](#fa-13-the-table-works-from-the-keyboard).

### FA-03: Each Team Is Named After Its Colour

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FA-01.

**Preconditions:** **Capacity** open, with the **Feature teams** tab chosen, with the current month in view.

- [ ] `E780` Look at the teams in the current month's column.
  - **Expected:**
    - Each team's name follows a small square in its colour, such as 'Mobile apps' orange and 'Payments core' teal.
    - No name is in a coloured box.
    - 'Platform reliability', which has no colour, has no square.
  - **Notes:**

### FA-04: The Table Reads Well in Light and Dark Mode

Covered by the [Dark Mode](dark-mode-manual-test.md) manual test.

### FA-05: Rows Group by Manager, Feature Team or Not at All

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FA-03.

**Preconditions:** **Capacity** open, with the **Feature teams** tab chosen, and the Group by menu's button reading **Group by**, with no grouping.

- [ ] `077D` Select **Manager** in the Group by menu.
  - **Expected:**
    - The button reads **Group by: Manager**.
    - The rows are grouped under managers.
  - **Notes:**

- [ ] `6A68` Select **Feature team** in the Group by menu.
  - **Expected:**
    - The rows are grouped under the feature teams in order of name, then **No feature team**.
    - Someone on two teams is listed under both.
  - **Notes:**

- [ ] `D26B` Select **Clear grouping** in the Group by menu.
  - **Expected:**
    - The button reads **Group by**, naming no grouping.
    - There are no group names.
    - Everyone is listed once, by name.
  - **Notes:**

### FA-06: Search Finds Teams in Any Month

Proved by the shared grid's automated tests, in `apps/web/src/people-page-search.test.tsx` and `apps/web/src/capacity-feature-teams.test.tsx`.

### FA-07: A Month Can Be Filtered by Team

Proved by the shared grid's automated tests, in `apps/web/src/people-page-search.test.tsx`.

### FA-08: People Can Be Filtered by Name

Proved by the shared grid's automated tests of column filters, in `apps/web/src/people-page-filters.test.tsx`.

### FA-09: Metrics Count People

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FA-05.

**Preconditions:** **Capacity** open, with the **Feature teams** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `61E9` Select **Metrics**.
  - **Expected:**
    - The Metrics panel opens.
    - It offers the months to break down by.
    - It gives the number of people and the number of planned hires, such as "141 people and 10 planned hires".
  - **Notes:**

**Afterwards:** Select **Metrics** again to close the panel.

### FA-10: The Table Agrees With the Org Chart

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FA-09.

**Preconditions:** **Capacity** open, with the **Feature teams** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `BA7E` Under the **Search** group, note the people with 'Search' in the column for the month before the current one.
  - **Expected:** The people are listed under the **Search** group.
  - **Notes:**

- [ ] `0B62` Select the **Org chart** page in the left-hand menu.
  - **Expected:** The **Org chart** page opens.
  - **Notes:**

- [ ] `BED2` Choose **Feature teams** in the teams switch.
  - **Expected:** The chart shows feature teams.
  - **Notes:**

- [ ] `6D7D` Select the left arrow beside the timeline once.
  - **Expected:**
    - A card names 'Search and discovery', with a yellow dot before it.
    - The lead and the members stacked under that card are the people noted in step `BA7E`.
  - **Notes:**

### FA-11: Months Outside Someone's Employment Are Shaded

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as FA-10.

**Preconditions:** **Capacity** open, with the **Feature teams** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `7B9F` Scroll sideways and down through the table.
  - **Expected:**
    - Some people have shaded cells at the start or end of their row, for the months before they started or after they left.
    - Shaded cells name no team.
  - **Notes:**

### FA-12: A Role Without Personal Details Has No Feature Teams

Covered by [CAP-14](capacity-manual-test.md#cap-14-a-role-that-sees-no-tab-has-no-capacity-page).

### FA-13: The Table Works From the Keyboard

**Account:** Executive, `executive@fathom.test`, changed from FA-11.

**Preconditions:** Signed in with this account. Select the **Capacity** page in the left-hand menu, then the **Feature teams** tab.

- [ ] `39EC` Select a cell in the current month's column that names a team.
  - **Expected:** The cell has a blue outline.
  - **Notes:**

- [ ] `0A8A` Press the Right arrow key until the table scrolls sideways.
  - **Expected:**
    - The outline moves one cell right at each press, and the table scrolls to keep it in view.
    - The **Person** column stays on the left, with nothing showing through it.
  - **Notes:**

- [ ] `4E12` Press the Down arrow key until the table scrolls down.
  - **Expected:**
    - The outline moves one cell down at each press, and the table scrolls to keep it in view.
    - The month headings stay at the top, with nothing showing through them.
  - **Notes:**

- [ ] `648D` Press Enter.
  - **Expected:** No box for editing opens in the cell.
  - **Notes:**

### FA-14: An Allocation Puts Someone on a Feature Team

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from FA-13.

**Preconditions:** Signed in with this account. Select the **Capacity** page in the left-hand menu, then the **Allocations** tab, with no grouping and no filters.

- [ ] `6C31` Search for `Delbert`.
  - **Expected:** Only the row of 'Delbert Heidenreich' is listed.
  - **Notes:**

- [ ] `4811` Point at his cell two months after the current month, and select its pencil.
  - **Expected:** **New allocation** opens beside the table, with **From** reading that month.
  - **Notes:**

- [ ] `5334` Choose 'Offline Sync' in **Work**, choose **25%**, and select **Add**.
  - **Expected:**
    - The form closes.
    - The row shows 'Offline Sync' at 25% from that month on, each after a hollow violet dot.
  - **Notes:**

- [ ] `1EC3` Select the **Feature teams** tab, and search for `Delbert`.
  - **Expected:** His cells from two months after the current month on don't name 'Payments core'.
  - **Notes:**

- [ ] `D426` Run Submit.
  - **Expected:** A notification says "Submitted 1 change".
  - **Notes:**

- [ ] `4E59` Select the **Allocations** tab, search for `Delbert`, select the **⋯** of his row, then **Approve**, naming 'Offline Sync', and **Approve** in the dialog.
  - **Expected:**
    - A notification says the draft was approved.
    - The row's dots are gone.
  - **Notes:**

- [ ] `1794` Select the **Feature teams** tab, and search for `Delbert`.
  - **Expected:**
    - From two months after the current month on, his cells name 'Payments core', after a small square in the team's colour.
    - No cell has a dot.
  - **Notes:**

- [ ] `36CC` Select the **Org chart** page in the left-hand menu, choose **Feature teams** in the teams switch, and select the right arrow, right of the timeline above the chart, twice.
  - **Expected:** The **Date** box shows the first day of the month two months after the current one.
  - **Notes:**

- [ ] `286C` Select the Feature teams button, then 'Payments core'.
  - **Expected:**
    - The team panel opens, titled 'Payments core'.
    - 'Delbert Heidenreich' is in the **Members** row.
    - Pointing at the **Members** row shows no change button.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### FA-15: The Draft Menu Shows Drafts or Leaves Them Out

Removed: the tab shows approved teams alone, so drafts are checked on **Allocations** in [CAP-25](capacity-manual-test.md#cap-25-a-private-change-over-a-waiting-allocation-draft).

### FA-16: A Month's Teams Change From That Month On

Removed: the tab can't be changed, and an allocation puts someone on a team, as [FA-14](#fa-14-an-allocation-puts-someone-on-a-feature-team) checks.

### FA-17: The Current Month Changes From Today

Removed: the tab can't be changed.

### FA-18: A Change the Draft Can't Hold Is Explained

Removed: the tab can't be changed.

### FA-19: The Strip of Quarters Moves the Table

**Account:** Engineering Manager, `engineering.manager@fathom.test`, changed from FA-14.

**Preconditions:** Signed in with this account. Select the **Capacity** page in the left-hand menu, then the **Feature teams** tab.

- [ ] `0F6B` Select the strip's first quarter.
  - **Expected:**
    - The quarter's first month is the first month beside the **Person** column.
    - The quarter is filled in blue.
  - **Notes:**

- [ ] `91D4` Select **Today**.
  - **Expected:** The current month is the second month beside the **Person** column, after last month.
  - **Notes:**

- [ ] `D461` Press Shift+Tab until a quarter in the strip has a blue outline.
  - **Expected:** The outline is on the quarter holding the current month.
  - **Notes:**

- [ ] `2B5C` Press the Right arrow key.
  - **Expected:** The outline moves to the next quarter, and the table doesn't move.
  - **Notes:**

- [ ] `7E31` Press Enter.
  - **Expected:** That quarter's first month is the second month beside the **Person** column, after the month before it.
  - **Notes:**

### FA-20: The Table Kept to a Feature Team in Any Month

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as FA-19.

**Preconditions:** **Capacity** open, with the **Feature teams** tab chosen, no grouping, nothing in the search box and no filters.

- [ ] `65F5` Select **Feature teams**, the button after the search box.
  - **Expected:** A list opens under the button: every feature team, each with a tick box, then **No feature team** and **Not empty**.
  - **Notes:**

- [ ] `FFCD` Tick **Mobile apps**.
  - **Expected:**
    - The table lists only rows with **Mobile apps** in some month, whichever months are in view.
    - A pill after the buttons reads "Feature team: Mobile apps".
    - The rows' cells still show their other teams too.
  - **Notes:**

- [ ] `700D` Press Esc.
  - **Expected:** The list closes, and the **Feature teams** button has a dot after its name.
  - **Notes:**

- [ ] `17F0` Select the **×** on the "Feature team: Mobile apps" pill.
  - **Expected:** The table lists every row again, and the button's dot is gone.
  - **Notes:**

### FA-21: A Planned Hire's Row Names Its Feature Team

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as FA-20.

**Preconditions:** **Capacity** open, with the **Feature teams** tab chosen, **Feature team** chosen in the Group by menu, nothing in the search box and no filters.

- [ ] `F4AE` Type `Data engineer` in the search box.
  - **Expected:**
    - One row shows, 'Data engineer', under the **Field tools** group.
    - From last month on, each of its cells names 'Field tools', after a small square in the team's colour.
    - Its cells before last month are shaded and empty.
  - **Notes:**

- [ ] `0BDD` Clear the search box, and type `Engineering Manager, TBD`.
  - **Expected:**
    - One row shows, "Engineering Manager, TBD-" and a number, in grey italics, under the **Field tools** group.
    - Its cells name 'Field tools' from the month three months after the current one on, and are empty before it.
  - **Notes:**

- [ ] `BD20` Select the **Allocations** tab.
  - **Expected:** **Allocations** is chosen, with no grouping and nothing in the search box.
  - **Notes:**

- [ ] `6BDD` Select **Feature team** in the Group by menu.
  - **Expected:** **Group by: Feature team** shows.
  - **Notes:**

- [ ] `59E8` Type `Engineering Manager, TBD` in the search box.
  - **Expected:**
    - "Engineering Manager, TBD-" and its number show under the **Field tools** group, with cells from the month three months after the current one on.
    - It also shows under **No feature team**, where its cells from the current month until the month three months after it read "Not allocated" in red.
  - **Notes:**

**Afterwards:** Clear the search box, and select the **Feature teams** tab.

### FA-22: A Planned Hire's Months Are Changed From the Month It's Expected

Removed: the tab can't be changed.

### FA-23: A Private Change Over a Waiting Feature Team Draft

Removed: the tab shows approved teams alone, as [CAP-25](capacity-manual-test.md#cap-25-a-private-change-over-a-waiting-allocation-draft) checks for allocations.
