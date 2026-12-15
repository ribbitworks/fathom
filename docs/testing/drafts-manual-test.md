---
title: "Manual Test: Drafts of People, Lists and Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-14"
---

# Manual Test: Drafts of People, Lists and Columns

## Scope

Verifies drafts on the People and Lists pages:

- How drafts of people, columns, lists, choices, and choice orders are shown.
- What a Workforce Administrator, an Engineering Director and a Project Manager can do with them, there and from the **Drafts** page, including drafts that use drafts of another kind.
- A private rename of a column over another's waiting rename, in its header and in Edit column.
- That discarding a draft others changed too gives each of them their part back as a private change.
- That nobody approves drafts they changed unless their role grants it, as [Roles](../product/roles.md#what-each-role-can-do) sets out, shown here with a feature's draft.

The Drafts page has [Drafts Page](drafts-page-manual-test.md), and who sees private changes before and after they're submitted has [Private Changes](unpublished-changes-manual-test.md).

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Second Workforce Administrator:** `engineering.operations.manager.2@fathom.test`, shown in Fathom as "Second Engineering Operations Manager"
- **Engineering Director:** `engineering.director@fathom.test`
- **Project Manager:** `project.manager@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data), [Reset the Database](manual-test-basics.md#reset-the-database) and [Submit](manual-test-basics.md#submit).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms this test uses.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Recording Results](manual-test-basics.md#recording-results) sets out.

### DRAFT-01: Column Drafts Are Marked in the People Table

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `23A9` Look at the **Grade** column header.
  - **Expected:**
    - A yellow dot before **Grade**
    - Under it, a green dot before **Level**
    - The column tinted faint yellow
  - **Notes:**

- [ ] `F31B` Look at the **Role on team** column header.
  - **Expected:** A yellow dot, then **Role on team** struck through.
  - **Notes:**

- [ ] `3D34` Look at the last two column headers.
  - **Expected:**
    - A red dot in a ring and a hollow violet dot before **Previous site**
    - A yellow dot before **Skills**
  - **Notes:**

### DRAFT-02: A Workforce Administrator Can Discard Column Drafts but Not Approve Them

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-01.

**Preconditions:** As DRAFT-01.

- [ ] `5E7E` Select the **Grade** column name to open its column menu.
  - **Expected:** The menu shows, from the top:
    - **Grade**
    - **Copy link**
    - A divider
    - A yellow dot and "Waiting for approval"
    - "Name from Level to Grade, by Engineering Operations Manager"
    - "Required from No to Yes, by Second Engineering Operations Manager"
  - **Notes:**

- [ ] `4D46` Look at the actions in the menu.
  - **Expected:**
    - **Discard draft…** is among them.
    - **Approve draft…** and **Reject draft…** are not.
  - **Notes:**

- [ ] `FB5D` Press Esc.
  - **Expected:** The column menu closes.
  - **Notes:**

### DRAFT-04: Live Only Shows the People Table as It Is Now

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-02.

**Preconditions:** As DRAFT-01.

- [ ] `F453` Open the Draft menu, and select **Live only**.
  - **Expected:** The columns are, from the left:
    - **Name**
    - **ID**
    - **Position**
    - **Has reports**
    - **State**
    - **Start**
    - **End**
    - **Reports to**
    - **Reporting since**
    - **Reporting team**
    - **Feature teams**
    - **Site**
    - **Level**
    - **Role on team**
    - **Onboarding**
    - **Work pattern**
    - **Compensation band**
    - **Performance rating**
  - **Notes:**

- [ ] `054F` Look at the filter section of the Draft menu, which stays open.
  - **Expected:**
    - The filter section is headed **Filter**, with "Shown with drafts" under it.
    - Its choices are greyed out.
  - **Notes:**

- [ ] `332F` Select **Drafts & Live**.
  - **Expected:** **Grade**, **Previous site** and **Skills** are among the columns again.
  - **Notes:**

### DRAFT-26: A Row With a Draft Ends With One Menu Button

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-04.

**Preconditions:** As DRAFT-01.

- [ ] `17CA` Search for `Simone Jean`.
  - **Expected:**
    - Her row is tinted faint yellow.
    - A yellow dot is before the name in her **Reports to** cell.
    - A light green Live row is under it.
  - **Notes:**

- [ ] `CDD2` Scroll the table all the way to the right, and read the end of that row.
  - **Expected:**
    - The row ends with one **⋯** button.
    - Nothing is beside it.
  - **Notes:**

### DRAFT-22: Drafts That Others Use Cannot Be Discarded

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-26.

**Preconditions:** **Lists** page open from the left-hand menu.

- [ ] `2F53` Select the details button of 'Skills'.
  - **Expected:**
    - A panel opens.
    - 'Rust' has a yellow dot in its slot.
    - 'TypeScript' has a yellow dot in its slot.
  - **Notes:**

- [ ] `CAE8` Select the **⋯** button at the end of the row of 'Rust', then **Discard draft…**.
  - **Expected:**
    - A dialog titled "Discard adding Rust?" opens, with no line under its title.
    - **Cancel** has the outline.
  - **Notes:**

- [ ] `95E1` Select **Discard**.
  - **Expected:**
    - The dialog closes.
    - A red notification reads "Other drafts use this choice, so it can't be discarded until they no longer do."
    - 'Rust' still has a yellow dot in its slot.
  - **Notes:**

### DRAFT-27: A Submitted Draft Is Discarded at Once, and Undo Puts It Back

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-22.

**Preconditions:** **People** page open from the left-hand menu.

- [ ] `A10F` Search for `Silje`.
  - **Expected:**
    - The people who report to her, such as 'Blaise Gislason', are listed with the 'Silje Holm-Schrøder' rows, in order of name.
    - The 'Silje Holm-Schrøder' row's slot is empty.
    - A yellow dot is before her **Skills** value, 'Rust'.
  - **Notes:**

- [ ] `87EE` Select the **⋯** button at the end of the first 'Silje Holm-Schrøder' row, the yellow one above her Live row, then **Discard draft…**.
  - **Expected:**
    - A dialog titled "Discard the draft of Silje Holm-Schrøder?" opens.
    - It has no line under its title, and no "This can't be undone."
    - **Cancel** has the outline, and **Discard** is red.
  - **Notes:**

- [ ] `B4FA` Select **Discard**.
  - **Expected:**
    - A notification says "Discarded the draft of Silje Holm-Schrøder.", with **Undo**.
    - The row has no dot.
  - **Notes:**

- [ ] `836D` Select **Undo**.
  - **Expected:** A yellow dot is before her **Skills** value, 'Rust', again.
  - **Notes:**

### DRAFT-05: A Rejected Column Draft Goes Back to Its Maker

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-27.

**Preconditions:** Signed in with this account. **People** page open.

- [ ] `67D6` Select the **Previous site** column name to open its column menu.
  - **Expected:**
    - "Nobody else sees these changes until they're submitted."
    - A red dot in a ring and a hollow violet dot, then **Rejected, added**
    - Under them, **Reason:** 'Fictional reason: a previous site is not needed yet.'
    - "Added by Engineering Operations Manager"
    - **Discard private change**
    - No **Approve draft…** and no **Reject draft…**
  - **Notes:**

- [ ] `67D7` Press Esc.
  - **Expected:** The column menu closes.
  - **Notes:**

### DRAFT-07: A Rejected Person's Draft Goes Back to Its Maker

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-05.

**Preconditions:** As DRAFT-05.

- [ ] `C680` Open the Draft menu, and under **Filter** select **Rejected**.
  - **Expected:**
    - Two people and a planned hire are shown.
    - 'Payments tester' (ID 'REQ-2041'), with a red dot in a ring before its empty **Start**
    - '우아현' (Employee ID 'E10004'), with a red dot in a ring before her **Position**
    - A light green Live row under the row of '우아현'
    - 'Ophélie Roussel' (Employee ID 'E10152'), with a red dot in a ring in her row's slot
  - **Notes:**

- [ ] `9C68` Press Esc.
  - **Expected:** The Draft menu closes.
  - **Notes:**

### DRAFT-10: Rejected List Drafts Go Back to Their Maker

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-07.

**Preconditions:** Signed in with this account. **Lists** page open from the left-hand menu.

- [ ] `4C9E` Select the details button of 'Positions'.
  - **Expected:**
    - A panel opens with 'Positions' at the top.
    - A red dot in a ring and a hollow violet dot are before the description under it.
    - 'Engineering Manager', the first choice, has a red dot in a ring and a hollow violet dot before it.
    - That choice has no box.
    - 'Architect': a yellow dot, then its name struck through.
  - **Notes:**

### DRAFT-21: A Rejected Choice Is Submitted and Approved With the New Order That Depends on It

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DRAFT-10. Step `71C1` signs in as another account.

**Preconditions:** Signed in with this account.

- [ ] `04CF` Select the **Drafts** page in the left-hand menu.
  - **Expected:** The **Drafts** page opens on **Private**.
  - **Notes:**

- [ ] `DD9A` Tick the row of 'Sites', whose **Type** reads "Order of choices".
  - **Expected:**
    - The rows of 'Sites' and 'Harbourside in Sites' are both ticked.
    - At the right of the page's heading: **Discard 2 changes…** and **Submit 2 changes…**.
  - **Notes:**

- [ ] `1FAD` Select **Submit 2 changes…**.
  - **Expected:** A notification reads "Submitted 2 changes."
  - **Notes:**

- [ ] `71C1` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `1A24` Select the **Lists** page in the left-hand menu.
  - **Expected:** The table of lists shows.
  - **Notes:**

- [ ] `EE37` Select the details button of 'Sites'.
  - **Expected:** A panel opens with 'Sites' at the top.
  - **Notes:**

- [ ] `2D66` Select the **⋯** button beside 'Sites' at the top of the panel, then **Approve draft…**.
  - **Expected:**
    - A dialog titled "Approve 2 drafts?" opens.
    - Under "Also approves the drafts these depend on:" it lists "the choice Harbourside in Sites".
  - **Notes:**

- [ ] `52C7` Select **Approve**.
  - **Expected:**
    - 'Harbourside' is the first choice.
    - 'Harbourside' has no dot and no box.
  - **Notes:**

### DRAFT-08: The Lists Page Shows Which Lists Have Drafts

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as DRAFT-21.

**Preconditions:** Signed in with this account. **Lists** page open from the left-hand menu, with no list's panel open.

- [ ] `D033` Read each list's row.
  - **Expected:**
    - 'Certifications' struck through
    - 'Languages', then a yellow **Retired** box
    - A yellow dot in each of the rows of 'Levels', 'Positions', 'Roles on teams', 'Sites' and 'Skills'
    - No dot in the row of 'Hiring states'
    - No red dot in a ring in any row
  - **Notes:**

- [ ] `E91A` Look at the row under each list.
  - **Expected:**
    - A light green Live row is under each of 'Languages', 'Levels', 'Positions', 'Roles on teams' and 'Sites'.
    - No other list has a Live row under it.
  - **Notes:**

### DRAFT-25: Drafts This Account Changed Need Another Approver

**Account:** Project Manager, `project.manager@fathom.test`, changed from DRAFT-08. Step `B553` signs in as another account.

**Preconditions:** Signed in with this account. **Features** page open from the left-hand menu.

- [ ] `5C1A` In the row 'Scheduler API', select the **Name** cell, replace its text with `Scheduler Service`, then press Enter.
  - **Expected:**
    - The cell reads `Scheduler Service`, with a hollow violet dot before it.
    - The top bar shows **Private (2)**.
  - **Notes:**

- [ ] `6E2B` Run Submit.
  - **Expected:** **Private** is gone from the top bar.
  - **Notes:**

- [ ] `5FB1` Select the **Features** page in the left-hand menu.
  - **Expected:** The Features table shows.
  - **Notes:**

- [ ] `8A3F` Select the **⋯** button at the end of the row of `Scheduler Service`.
  - **Expected:**
    - **Approve draft…** is greyed out.
    - "Needs another approver" is under it, easy to read.
    - **Reject draft…** is not greyed out.
  - **Notes:**

- [ ] `3CBD` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `7DEE` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - A row's **Record** reads `Scheduler Service`.
    - After it, a grey box reads "Needs another approver".
    - Its **Made by** reads "Project Manager".
  - **Notes:**

- [ ] `B553` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `9FAB` Select the **Drafts** page in the left-hand menu.
  - **Expected:** A row's **Record** reads `Scheduler Service`, with no box after it.
  - **Notes:**

**Afterwards:** Run Reset the Database.

### DRAFT-28: A Private Rename Over a Waiting Rename Names Both

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as DRAFT-25.

**Preconditions:** Reset the Database has been run, as DRAFT-25 ends. Run Restore the Seed Data, then sign in with this account.

- [ ] `A03E` Select the **People** page in the left-hand menu, then select the **Grade** column name and **Edit column…**.
  - **Expected:** A dialog headed **Edit column** opens.
  - **Notes:**

- [ ] `916C` Replace the name with `Pay grade`, and select **Save**.
  - **Expected:** The **Pay grade** column header reads, from the top:
    - A hollow violet dot before **Pay grade**
    - A yellow dot before "Grade"
    - A green dot before "Level"
  - **Notes:**

- [ ] `F918` Select the **Pay grade** column name and **Edit column…**.
  - **Expected:**
    - Under the heading, "A change is waiting for approval."
    - **Name** holds "Pay grade".
    - Under it, a yellow dot before "Grade", then under that a green dot before "Level".
  - **Notes:**

- [ ] `478A` Select **Cancel**.
  - **Expected:** The dialog closes.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DRAFT-29: Discarding a Draft Gives Another Maker Their Part Back

**Account:** Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`, changed from DRAFT-28. Steps `1F22` and `7DB5` sign in as other accounts.

**Preconditions:** Restore the Seed Data has been run, as DRAFT-28 ends. Signed in with this account. **People** page open.

- [ ] `15FF` Search for `Blaise`.
  - **Expected:** The 'Blaise Gislason' row is listed, with no dot.
  - **Notes:**

- [ ] `9260` Double-click the **Name** cell of 'Blaise Gislason', clear it, type `Blaise Gislason Renamed` and press Enter.
  - **Expected:** A hollow violet dot is before "Blaise Gislason Renamed", with a light green Live row under it.
  - **Notes:**

- [ ] `57E2` Run Submit.
  - **Expected:** A yellow dot is before "Blaise Gislason Renamed".
  - **Notes:**

- [ ] `1F22` Sign out, and sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`.
  - **Expected:** "Engineering Operations Manager" is at the top right.
  - **Notes:**

- [ ] `999F` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `E913` Search for `Blaise`.
  - **Expected:** A yellow dot is before "Blaise Gislason Renamed".
  - **Notes:**

- [ ] `0BF6` Double-click the **ID** cell of "Blaise Gislason Renamed", clear it, type `E10954` and press Enter.
  - **Expected:** A hollow violet dot is before the ID "E10954".
  - **Notes:**

- [ ] `172E` Run Submit.
  - **Expected:** A yellow dot is before the ID "E10954".
  - **Notes:**

- [ ] `EDF5` Select the **⋯** button at the end of the "Blaise Gislason Renamed" row, then **Discard draft…**.
  - **Expected:**
    - A dialog titled "Discard the draft of Blaise Gislason Renamed?" opens.
    - It says "The draft is discarded."
  - **Notes:**

- [ ] `7D02` Select **Discard**.
  - **Expected:**
    - A notification says "Discarded the draft of Blaise Gislason Renamed.", with **Undo**.
    - The row reads 'Blaise Gislason', with the ID 'E10054' and no dot.
  - **Notes:**

- [ ] `FA8C` Select **Undo** in the notification.
  - **Expected:** A notification says "Its other makers have their parts back, so this can no longer be undone."
  - **Notes:**

- [ ] `7DB5` Sign out, and sign in as the Second Workforce Administrator, `engineering.operations.manager.2@fathom.test`.
  - **Expected:** "Second Engineering Operations Manager" is at the top right.
  - **Notes:**

- [ ] `493D` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `8E6A` Search for `Blaise`.
  - **Expected:**
    - A hollow violet dot is before "Blaise Gislason Renamed", with a light green Live row 'Blaise Gislason' under it.
    - Both rows have the ID 'E10054'.
  - **Notes:**

- [ ] `8A34` Select the **⋯** button at the end of the "Blaise Gislason Renamed" row.
  - **Expected:** The menu has **Discard private change**.
  - **Notes:**

- [ ] `23D1` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.
