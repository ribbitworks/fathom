---
title: "Manual Test: Person Details"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/person-panel*", "apps/web/src/person-change.ts", "apps/web/src/people-grid.tsx", "apps/web/src/org-chart-page.tsx", "apps/web/src/org-chart-cards.tsx", "apps/web/src/org-chart-canvas.tsx", "packages/seed/src/**", "packages/fixtures/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/people.md"]
last_updated: "2026-12-03"
---

# Manual Test: Person Details

## Scope

Verifies a person's or planned hire's details in the side panel beside the org chart and People:

- What it shows of them, and moving to another person.
- Drafted values beside live ones and following the Draft menu.
- The red **Left** box on someone who has left.
- Opening and closing it with the mouse and the keyboard.
- How it reads, resized, and in a narrow window.
- Changing their details there, beside People and the org chart.
- Being asked before a changed note is discarded.
- Adding a person from **New person**.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Manager:** `engineering.manager@fathom.test`
- **Feature Lead:** `feature.lead@fathom.test`
- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Draft menu, the details button and the side panel, which the steps call the details panel. This test adds:

- **Sections:** the details panel lists a person's values under headings such as **Reporting**, **Details** and **Columns**, each a list of labels on the left and values on the right.
- **New person:** the button at the top right of the **People** page, which opens the details panel to add a person or planned hire.

## Test Cases

Run the test cases in order, in about 30 minutes. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### DETAILS-01: A Person's Details Open Beside the Org Chart

**Account:** Engineering Manager, `engineering.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **Org chart** page open from the left-hand menu.

- [ ] `CD7A` On the card at the top of the chart, select the name 'Silje Holm-Schrøder'.
  - **Expected:**
    - The details panel slides out on the right, headed 'Silje Holm-Schrøder'.
    - 'Engineering Manager' is under the heading.
    - The link **Show in People** is under that.
    - The chart narrows to make room.
    - Her card stays in the middle of the space left beside the panel.
    - Her card has a blue ring around it.
  - **Notes:**

- [ ] `E578` Read the row labels of the **Details** section, from top to bottom.
  - **Expected:**
    - They are **Name**, **ID**, **Position**, **Has reports**, **State**, **Start**, **End**, **Reports to**, **Reporting since**, **Reporting team** and **Feature teams**, in that order.
    - **Has reports** reads "Yes".
    - **Reports to** reads "No manager".
  - **Notes:**

- [ ] `6ACE` Read the **Reporting** section, after **Columns**.
  - **Expected:**
    - **Team name** reads 'Platform team', after a small teal colour square.
    - **Direct reports** lists the people under her on the org chart, from 'Blaise Gislason' to '武井 聡', among them:
      - 'Tanushree Patel-Singh'
      - 'Simone Jean', with a yellow dot before her name
      - 'Chatura Abbott', who has not started yet, followed in grey by "Starts" and a day after today
    - 'Marceau Leroux' is not listed.
  - **Notes:**

- [ ] `D843` Select 'Tanushree Patel-Singh' under **Direct reports**.
  - **Expected:**
    - The panel now shows 'Tanushree Patel-Singh'.
    - **Onboarding** under **Columns** shows, in order:
      - the heading "First weeks"
      - a checklist of four steps with only "Laptop and accounts ready" ticked, and the buddy's name 'Elly Gunther' in bold
      - "On track" in teal
      - a line ending with the link "onboarding guide"
  - **Notes:**

- [ ] `63E2` Select the **×** at the top right of the panel.
  - **Expected:**
    - The panel slides away.
    - The chart fills the page again.
  - **Notes:**

### DETAILS-02: A Drafted Value Shows Beside the Live One

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as DETAILS-01.

**Preconditions:** **Org chart** page open, as DETAILS-01 ends.

- [ ] `4A59` Select the name on the card for 'Simone Jean', under 'Silje Holm-Schrøder'.
  - **Expected:**
    - The details panel shows 'Simone Jean'.
    - 'Software Engineer' is under the heading.
  - **Notes:**

- [ ] `A07A` Read **Reports to** in the **Details** section.
  - **Expected:**
    - It reads 'Silje Holm-Schrøder', a link.
    - A yellow dot is before 'Silje Holm-Schrøder'.
    - Under it, a green dot, then 'Viktoria Holmberg' in grey, then a red **Left** box.
  - **Notes:**

### DETAILS-03: The Details Follow the Draft Menu

Covered by [DETAILS-08](#details-08-changing-a-persons-details-beside-people).

### DETAILS-04: Someone Who Has Left Is Marked

Covered by [DETAILS-02](#details-02-a-drafted-value-shows-beside-the-live-one).

### DETAILS-05: A Person's Details Open Beside People

**Account:** Feature Lead, `feature.lead@fathom.test`, changed from DETAILS-02.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `36F1` In the search box above the table, type `E10026`.
  - **Expected:** Only the row for 'Lorenza Thiel' shows.
  - **Notes:**

- [ ] `69F4` Point at her row, without selecting anything.
  - **Expected:**
    - The details button, then **⋯**, appear at the right of her **Name** cell.
    - Her name stays clear of the two buttons, not under them.
    - A **⋯** button is also at the end of her row.
  - **Notes:**

- [ ] `E607` Put the pointer on the details button, and press the mouse button without letting go.
  - **Expected:** The details button stays under the pointer.
  - **Notes:**

- [ ] `39EF` Let go of the mouse button.
  - **Expected:**
    - The details panel slides out on the right, headed 'Lorenza Thiel'.
    - The link **Show on org chart** is under her position.
    - The table narrows to make room.
    - **Details** shows no **Start**, **End** or **Reporting since**.
  - **Notes:**

- [ ] `8CF6` Select **Show on org chart**.
  - **Expected:**
    - The **Org chart** page opens.
    - The finder reads 'Lorenza Thiel'.
    - Her card has a blue ring around it.
  - **Notes:**

### DETAILS-06: The Details Open and Close From the Keyboard

**Account:** Feature Lead, `feature.lead@fathom.test`, the same as DETAILS-05.

**Preconditions:** **People** page open from the left-hand menu, searched for `E10026`.

- [ ] `C56B` Select the **Name** cell of the row of 'Lorenza Thiel'.
  - **Expected:** Her **Name** cell is selected.
  - **Notes:**

- [ ] `14E0` Press Shift+F10.
  - **Expected:** Her menu opens, offering **Show details**.
  - **Notes:**

- [ ] `4D89` Press the down arrow until **Show details** is highlighted.
  - **Expected:** **Show details** is highlighted.
  - **Notes:**

- [ ] `42DB` Press Enter.
  - **Expected:**
    - The details panel opens, headed 'Lorenza Thiel'.
    - Focus is on her name at the top of the panel.
  - **Notes:**

- [ ] `0A79` Press Esc.
  - **Expected:**
    - The panel closes.
    - The table fills the page again.
    - Focus is back on her **Name** cell.
  - **Notes:**

### DETAILS-07: The Details Read Well, Resized, and in a Narrow Window

**Account:** Feature Lead, `feature.lead@fathom.test`, the same as DETAILS-06.

**Preconditions:** **People** page open, searched for `E10026`, with the details of 'Lorenza Thiel' opened again from her row's details button.

- [ ] `75FE` Read the panel.
  - **Expected:**
    - Labels are in grey on the left and values on the right.
    - Each row is ruled off from the next.
    - Every word is easy to read.
  - **Notes:**

- [ ] `4D64` Drag the panel's left edge to the left.
  - **Expected:**
    - The panel widens.
    - The table beside it narrows to match.
  - **Notes:**

- [ ] `6F1D` Drag the panel's left edge to the right, until the panel is narrow.
  - **Expected:**
    - The panel narrows.
    - The table beside it widens to match.
    - Once the panel is narrow, each label sits over its value, instead of a column of labels beside the values.
    - The names under **Direct reports** line up on the left.
  - **Notes:**

- [ ] `F525` Select **Metrics** above the table.
  - **Expected:**
    - The **Metrics** panel opens under the details panel.
    - The two panels share the height.
    - Lorenza's details stay open.
  - **Notes:**

- [ ] `9AC8` Select **Metrics** above the table.
  - **Expected:** The **Metrics** panel closes.
  - **Notes:**

- [ ] `7B5D` Make the browser window as narrow as it goes.
  - **Expected:**
    - The panel covers the whole window.
    - Each label is beside its value.
    - Nothing is cut off or overlapping.
  - **Notes:**

- [ ] `C52E` Restore the window to its earlier width.
  - **Expected:** The panel is beside the table again.
  - **Notes:**

### DETAILS-08: Changing a Person's Details Beside People

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from DETAILS-07.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, searched for `E10026`, with the details of 'Lorenza Thiel' opened from her row's details button.

- [ ] `AC8F` Read the panel, with the pointer away from it.
  - **Expected:**
    - No value shows a change button.
    - **Details** starts with **Name** 'Lorenza Thiel'.
    - **Has reports** shows a ticked checkbox and "Yes".
  - **Notes:**

- [ ] `C23D` Point at the **Site** row, which reads 'Corran Quay'.
  - **Expected:**
    - The row is shaded grey.
    - A change button, a pencil, shows at the right of 'Corran Quay'.
  - **Notes:**

- [ ] `228A` Point at the **Site** row, and select the change button beside 'Corran Quay'.
  - **Expected:** A list of sites opens in place of the value.
  - **Notes:**

- [ ] `069B` Select 'Kestrel Bay'.
  - **Expected:**
    - **Site** reads 'Kestrel Bay'.
    - A hollow yellow dot is before it.
    - Under it, a green dot, then 'Corran Quay' in grey.
    - Her **Site** cell in the table reads 'Kestrel Bay' too.
    - Focus is on the change button beside **Site**.
    - No notification shows.
  - **Notes:**

- [ ] `BC50` Select the word **None** beside **Team name**, in the **Reporting** section.
  - **Expected:** A box to type in opens in place of **None**.
  - **Notes:**

- [ ] `73E5` Type `Harbour team`, and press Enter.
  - **Expected:**
    - **Team name** reads `Harbour team`.
    - A hollow yellow dot is before it.
    - Under it, a green dot, then "None" in grey.
  - **Notes:**

- [ ] `B042` Press Shift+Tab until the change button beside **Position** has focus.
  - **Expected:** The change button beside **Position** shows the focus outline.
  - **Notes:**

- [ ] `F89B` Press Enter.
  - **Expected:** A list of positions opens.
  - **Notes:**

- [ ] `BE66` Press the down arrow until 'SDET' is highlighted.
  - **Expected:** 'SDET' is highlighted in the list.
  - **Notes:**

- [ ] `790F` Press Enter.
  - **Expected:**
    - The list closes.
    - **Position** reads 'SDET'.
    - A hollow yellow dot is before it.
    - 'SDET' under the heading at the top of the panel follows it.
    - Focus is on the change button beside **Position**.
  - **Notes:**

- [ ] `CCD6` Select **Draft** above the table, then **Live only**.
  - **Expected:**
    - The Draft menu stays open.
    - A tick is before **Live only**.
  - **Notes:**

- [ ] `A318` Press Esc.
  - **Expected:**
    - The Draft menu closes.
    - **Has reports** reads "Yes" with no checkbox.
  - **Notes:**

- [ ] `F8BF` Point at the **Site** row.
  - **Expected:**
    - The row is not shaded.
    - No change button shows.
  - **Notes:**

- [ ] `24A6` Select **Draft**, then **Drafts & Live**.
  - **Expected:**
    - The Draft menu stays open.
    - A tick is before **Drafts & Live**.
  - **Notes:**

- [ ] `CA4C` Press Esc.
  - **Expected:** The Draft menu closes.
  - **Notes:**

### DETAILS-09: Changing a Person's Details Beside the Org Chart

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DETAILS-08.

**Preconditions:** **Org chart** page open from the left-hand menu.

- [ ] `2DC2` In the finder above the chart, type `Lorenza Thiel`, and choose her in the list that opens.
  - **Expected:** The finder reads 'Lorenza Thiel'.
  - **Notes:**

- [ ] `DAD2` Select her name on her card.
  - **Expected:**
    - The details panel shows 'Lorenza Thiel'.
    - **Team name** reads `Harbour team`.
    - A hollow yellow dot is before it.
    - Her card shows `Harbour team` too.
  - **Notes:**

- [ ] `2BA5` Select the open button beside **Onboarding**, under **Columns**.
  - **Expected:**
    - A second panel opens under her details, headed "Onboarding for Lorenza Thiel".
    - The second panel has **Clear**, **Cancel** and **Save** buttons.
    - Her details stay above it.
    - The two panels share the height.
  - **Notes:**

- [ ] `4E87` Type `Laptop ready` in the note.
  - **Expected:** The note holds `Laptop ready`.
  - **Notes:**

- [ ] `7F51` Select the name on the card for 'Silje Holm-Schrøder'.
  - **Expected:**
    - A dialog asks "Discard changes to the note?"
    - It offers **Keep writing** and **Discard**.
    - The details behind it still show 'Lorenza Thiel'.
  - **Notes:**

- [ ] `6ACD` Select **Discard**.
  - **Expected:**
    - The details show 'Silje Holm-Schrøder'.
    - The note panel has closed.
  - **Notes:**

**Afterwards:** Run Restore the Seed Data.

### DETAILS-10: A Planned Hire's Details Open Beside People

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DETAILS-09.

**Preconditions:** **People** page open from the left-hand menu.

- [ ] `51CD` In the search box above the table, type `Engineering Manager TBD`, and write down the number in the planned Engineering Manager's name.
  - **Expected:** Three rows show:
    - "Engineering Manager, TBD-" and a number, its name in grey italics
    - 'Platform engineer', with that planned Engineering Manager in **Reports to**
    - "SDET, TBD-" and another number, with that planned Engineering Manager in **Reports to**
  - **Notes:**

- [ ] `F91F` Select the details button in the row for the planned Engineering Manager.
  - **Expected:**
    - The details panel opens, headed "Engineering Manager, TBD-" and the number written down at `51CD`.
    - Under the heading, 'Engineering Manager', then a grey box reading **Planned, no target date**.
    - There is no **Show on org chart** link.
  - **Notes:**

- [ ] `162C` Read the **Details** and **Reporting** sections.
  - **Expected:**
    - **Details** shows:
      - **ID** "TBD-" and the number written down at `51CD`
      - **Has reports**, a ticked checkbox and "Yes"
      - **State** "Request to hire"
      - **Start** "None", with no **Expected** box
      - **Reports to** "No manager"
      - no **End** or **Reporting since** row
    - **Reporting** shows no **Team name**.
    - **Direct reports** lists 'Platform engineer' and "SDET, TBD-" and its number.
  - **Notes:**

- [ ] `6E3E` Point at the **Start** row.
  - **Expected:** A change button, a pencil, shows at the right of the row.
  - **Notes:**

- [ ] `72F0` Select the SDET under **Direct reports**.
  - **Expected:**
    - The panel shows "SDET, TBD-" and its number.
    - **Reports to** reads "Engineering Manager, TBD-" and the number written down at `51CD`, as a link.
  - **Notes:**

### DETAILS-11: A Person Is Added From New

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DETAILS-10.

**Preconditions:** **People** page open from the left-hand menu.

- [ ] `E8C4` Select **New person** at the top right of the page.
  - **Expected:**
    - The details panel opens, headed **New person**.
    - Its first row is **State**, reading "Hired".
    - **Name**, **ID**, **Start**, **End** and **Reporting since** are empty boxes to type in.
    - **Has reports** is an empty checkbox.
    - **Cancel** and **Add** are at the foot of the panel.
  - **Notes:**

- [ ] `E80E` Type `Fictional Newcomer` in **Name**, and press Tab.
  - **Expected:**
    - **Name** holds `Fictional Newcomer`.
    - Focus moves on from **Name**.
  - **Notes:**

- [ ] `B7E1` Type `E20001` in **ID**, and press Tab.
  - **Expected:** **ID** holds `E20001`.
  - **Notes:**

- [ ] `42D9` Select the change button beside **Position**, and choose 'Software Engineer' in the list that opens.
  - **Expected:** **Position** reads 'Software Engineer'.
  - **Notes:**

- [ ] `162B` Select the change button beside **Grade**, and choose 'P2' in the list that opens.
  - **Expected:** **Grade** reads 'P2'.
  - **Notes:**

- [ ] `6D1F` Select **Add**.
  - **Expected:**
    - The panel's heading: a hollow yellow dot, then `Fictional Newcomer`.
    - 'Software Engineer' is under the heading.
    - Change buttons show beside its values.
    - Her row is in the table.
    - Her row has a hollow yellow dot in its slot.
  - **Notes:**

### DETAILS-12: State Decides Whether a Person or a Planned Hire Is Added

Proved by automated tests in `apps/web/src/people-page-adding-from-new.test.tsx`.
