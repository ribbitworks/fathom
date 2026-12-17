---
title: "Manual Test: Note Columns on People"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/shared/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md"]
last_updated: "2026-12-17"
---

# Manual Test: Note Columns on People

## Scope

Verifies what only a person can judge of Note columns on the People table:

- How the note's side panel looks and slides.
- Writing a note with the toolbar, and how bold, colour, bullets, links, headings and checkboxes look.
- Switching between the editor and Markdown, and pasting from another app.
- The keyboard and focus, reduced motion, and a narrow window.
- The journey from writing a note to approving it and finding it in the change history.
- A long note folded in a person's details, and read in full on Releases.
- An open note in a person's details opened by another account from a shared link.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out, with:

- A word processor or web page to copy formatted text from.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Engineering Director:** `engineering.director@fathom.test`
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom), [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data) and [Submit](manual-test-basics.md#submit).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the column menu, the side panel and the open button. This test adds:

- **Onboarding cell:** the cell in a person's row under the **Onboarding** column of the People table; scroll right to reach it.
- **Panel:** the side panel that opens beside the table from an **Onboarding** cell, headed with the column and the person.
- **Toolbar:** the row of buttons above the text in the panel's editor, for headings 1 to 3, bold, italic, strikethrough, code, colour, bullet list, numbered list, checkbox list, link, and removing a link.

## Test Cases

Run the test cases in order, in about 30 minutes. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### NOTE-01: A Note Column Is Added

Proved by automated tests in `apps/web/src/people-notes.test.tsx`; the other cases use the seed data's **Onboarding** column.

### NOTE-02: A Note Is Written in Its Panel

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, with `Max Munk` searched for.

- [ ] `33CD` Double-click the **Onboarding** cell of 'Max Munk'.
  - **Expected:**
    - The panel slides in smoothly from the right over the table, with no jump.
    - The table then has room beside it.
    - It is headed **Onboarding for Max Munk**.
    - **Note**, **Editor** and **Markdown** are at the top.
    - **Editor** is chosen.
    - The toolbar is under them, then the note's empty text.
    - **Clear**, **Cancel** and **Save** are at the bottom.
  - **Notes:**

- [ ] `88B3` Type `Joined from the platform team`.
  - **Expected:** The note reads `Joined from the platform team`.
  - **Notes:**

- [ ] `97F0` Double-click `Joined`.
  - **Expected:** `Joined` is highlighted.
  - **Notes:**

- [ ] `7AA3` Select the bold button in the toolbar.
  - **Expected:**
    - `Joined` shows in bold at once.
    - The toolbar's buttons are clear about what they do.
  - **Notes:**

- [ ] `B281` Double-click `platform`.
  - **Expected:** `platform` is highlighted.
  - **Notes:**

- [ ] `1A05` Select the colour button in the toolbar, then **Teal**.
  - **Expected:** `platform` shows in teal at once, and is easy to read against the panel.
  - **Notes:**

- [ ] `6FEE` Click at the end of the line, after `team`.
  - **Expected:** The cursor is after `team`.
  - **Notes:**

- [ ] `33AB` Press Enter.
  - **Expected:** A new line starts under the first.
  - **Notes:**

- [ ] `710F` Select the bullet list button in the toolbar.
  - **Expected:** A bullet shows at once at the start of the line.
  - **Notes:**

- [ ] `9AB5` Type `Mentor: Lilian`, and press Enter.
  - **Expected:** A second bullet starts under `Mentor: Lilian`.
  - **Notes:**

- [ ] `F2B8` Type `Speaks Japanese`.
  - **Expected:** The second bullet reads `Speaks Japanese`.
  - **Notes:**

- [ ] `7F87` Double-click `Lilian`.
  - **Expected:** `Lilian` is highlighted.
  - **Notes:**

- [ ] `EA8F` Select the link button in the toolbar.
  - **Expected:**
    - A form opens under the button.
    - It has **Address** and **Text to show (optional)**.
  - **Notes:**

- [ ] `325E` Type `wiki.example.test/lilian` in **Address**, and press Enter.
  - **Expected:** `Lilian` shows as a link at once.
  - **Notes:**

- [ ] `C377` Select **Markdown**.
  - **Expected:**
    - The text starts in the same place in the panel, so nothing jumps.
    - The note shows as Markdown text, reading, from the top:
      - `Joined from the platform team`, with bold markup around `Joined` and colour markup around `platform`
      - a bullet `Mentor: Lilian`, with link markup around `Lilian`
      - a bullet `Speaks Japanese`
  - **Notes:**

- [ ] `5DF8` Select **Save**.
  - **Expected:**
    - The panel slides out smoothly to the right over the table, with no jump.
    - The table is already full width.
    - The cell shows `Joined from the platform team` on one line, cut short where it does not fit.
    - A hollow violet dot is before the cell's words.
  - **Notes:**

### NOTE-03: Text Is Pasted From Another App

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as NOTE-02.

**Preconditions:** Signed in with this account. Run after NOTE-02. **People** page open, with `Lilian Lang` searched for.

- [ ] `E291` In a word processor or web page, copy a passage holding a heading, bold text, highlighted text, a numbered list, a table, and an image.
  - **Expected:** The passage is highlighted in the other app.
  - **Notes:**

- [ ] `B3CA` Double-click the **Onboarding** cell of 'Lilian Lang'.
  - **Expected:**
    - The panel opens, headed **Onboarding for Lilian Lang**.
    - **Editor** is chosen.
    - The note is empty.
  - **Notes:**

- [ ] `B005` Paste the passage into the editor.
  - **Expected:**
    - The heading and bold stay.
    - Highlighting and the image are gone.
    - The numbered list stays numbered, counting from 1.
    - What is left reads sensibly.
  - **Notes:**

- [ ] `5FAC` Select **Clear**.
  - **Expected:**
    - The note empties.
    - The panel stays open.
  - **Notes:**

- [ ] `814A` Select **Cancel**.
  - **Expected:**
    - The panel closes, with no question.
    - The cell of 'Lilian Lang' is still empty.
  - **Notes:**

### NOTE-04: Notes Read Well and Work From the Keyboard

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as NOTE-03.

**Preconditions:** Signed in with this account. Run after NOTE-03. **People** page open, with `Max Munk` searched for, and no side panel open.

- [ ] `EDAC` Using only the keyboard, move to the **Onboarding** cell of 'Max Munk'.
  - **Expected:** The cell shows the focus outline.
  - **Notes:**

- [ ] `26D0` Press Enter.
  - **Expected:** The panel opens on **Note**, with no **Clear**, **Cancel** or **Save**.
  - **Notes:**

- [ ] `58D7` Press Tab until **Note** has focus.
  - **Expected:** Focus is on **Note**, with a visible outline.
  - **Notes:**

- [ ] `BC3A` Press the Right arrow key.
  - **Expected:**
    - **Editor** is chosen.
    - **Clear**, **Cancel** and **Save** show at the bottom.
  - **Notes:**

- [ ] `D3FC` Press Tab until the cursor is in the note.
  - **Expected:**
    - Focus is visible on each toolbar button on the way.
    - The cursor is in the note, ready to type.
  - **Notes:**

- [ ] `E586` Press Tab until **Cancel** has focus.
  - **Expected:** Focus is visible on each control on the way.
  - **Notes:**

- [ ] `8D76` Press Enter.
  - **Expected:**
    - The panel closes, with no question.
    - Focus is back on the **Onboarding** cell of 'Max Munk'.
  - **Notes:**

- [ ] `4F9A` Turn on reduced motion in the computer's accessibility settings.
  - **Expected:** Reduced motion is on in the accessibility settings.
  - **Notes:**

- [ ] `CFDC` Select the **Onboarding** cell of 'Max Munk'.
  - **Expected:** The panel appears at once, without sliding.
  - **Notes:**

- [ ] `9B70` Select the panel's close button.
  - **Expected:** The panel goes at once, without sliding.
  - **Notes:**

- [ ] `A2F2` Turn reduced motion off again.
  - **Expected:** Reduced motion is off in the accessibility settings.
  - **Notes:**

- [ ] `4C0E` Make the browser window as narrow as a phone's screen.
  - **Expected:** The People page fits the narrow window.
  - **Notes:**

- [ ] `A1C3` Select the **Onboarding** cell of 'Max Munk'.
  - **Expected:** The panel appears at once and covers the table.
  - **Notes:**

- [ ] `E478` Press Tab several times.
  - **Expected:** Focus stays within the panel.
  - **Notes:**

- [ ] `93F8` Select the panel's close button.
  - **Expected:**
    - The panel closes.
    - The table shows.
  - **Notes:**

- [ ] `F789` Widen the window again.
  - **Expected:** The table fills the wider window.
  - **Notes:**

### NOTE-05: A Note Is Read, Approved, and Recorded

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as NOTE-04. Step `5F1D` signs in as another account.

**Preconditions:** Signed in with this account. Run after NOTE-04, then run Submit.

- [ ] `5F1D` Sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `726B` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - In the row whose **Record** reads 'Max Munk', **What changes** starts with `Joined from the platform team`, without bold or colour.
    - The words read clearly.
  - **Notes:**

- [ ] `3944` Tick the tick box of the row of 'Max Munk'.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 1 draft…**.
  - **Notes:**

- [ ] `BA55` Select **Approve 1 draft…** at the right of the page's heading.
  - **Expected:** A dialog opens, with an **Approve** button.
  - **Notes:**

- [ ] `760F` Select **Approve** in the dialog.
  - **Expected:** A notification says "Approved 1 draft."
  - **Notes:**

- [ ] `C26D` Select the **Change history** page in the left-hand menu.
  - **Expected:**
    - The newest change, to 'Max Munk', starts with `Joined from the platform team`, without bold or colour.
    - The words read clearly.
  - **Notes:**

### NOTE-06: Rows With a Note Are Filtered

Proved by automated tests in `apps/web/src/people-page-filters.test.tsx`.

### NOTE-07: A Long Note Folds in a Person's Details

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as NOTE-05.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, with `Jarrod Mante` searched for.

- [ ] `5EB4` Select **Show details** in the ⋯ menu of 'Jarrod Mante'.
  - **Expected:**
    - The side panel opens.
    - Under **Columns**, **Onboarding** shows the first lines of the note, starting with the heading **First weeks** and its ticked checkboxes.
    - The last lines shown fade out.
    - A **Show more** link is under the note.
  - **Notes:**

- [ ] `51FF` Select **Show more**.
  - **Expected:**
    - A panel titled "Onboarding for Jarrod Mante" opens under the details.
    - **Note** is chosen at its top, and the whole note reads below, ending with the heading **Looking back** and its paragraph.
    - Its headings, bullets, checkboxes, green **Done** and the **onboarding guide** link are easy to read.
  - **Notes:**

- [ ] `3BA2` Select the **Releases** page in the left-hand menu.
  - **Expected:** The **Releases** page shows.
  - **Notes:**

- [ ] `6F3F` Select **Releases** beside the page's title.
  - **Expected:** A row for 'Harbor 3' shows, whose **Schedule** reads 'Platform'.
  - **Notes:**

- [ ] `7324` Select the details button of the row for 'Harbor 3'.
  - **Expected:** The side panel opens, headed 'Harbor 3', and its **Note** row starts with the heading **What Harbor 3 is for**.
  - **Notes:**

- [ ] `C9C4` Select the open button at the right of the **Note** row.
  - **Expected:**
    - A panel titled "Note for Harbor 3" opens under the release's details.
    - It shows the whole note, starting with the heading **What Harbor 3 is for**.
  - **Notes:**

- [ ] `0C5E` Select **Editor** at the top of the **Note for Harbor 3** panel.
  - **Expected:** The toolbar is above the note's text.
  - **Notes:**

- [ ] `FAB9` Scroll the **Note for Harbor 3** panel to the middle of the note.
  - **Expected:** The toolbar stays in sight at the top, on a plain background, with no text showing through it.
  - **Notes:**

### NOTE-08: A Numbered List Holds Another List

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, changed from NOTE-07.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, with `Lilian Lang` searched for.

- [ ] `4E5F` Double-click the **Onboarding** cell of 'Lilian Lang'.
  - **Expected:**
    - The panel opens.
    - **Editor** is chosen.
    - The note is empty.
  - **Notes:**

- [ ] `0D90` Select the numbered list button in the toolbar.
  - **Expected:** `1.` shows at once at the start of the line.
  - **Notes:**

- [ ] `2DAC` Type `Sign the contract`, and press Enter.
  - **Expected:** A line starting with `2.` starts under `Sign the contract`.
  - **Notes:**

- [ ] `2391` Press Tab.
  - **Expected:**
    - The line moves in, under `Sign the contract`.
    - It starts with `1.`.
  - **Notes:**

- [ ] `9EC1` Select the bullet list button in the toolbar.
  - **Expected:**
    - The line's `1.` becomes a bullet.
    - The line stays moved in.
  - **Notes:**

- [ ] `CD63` Type `Collect the laptop`, and press Enter twice.
  - **Expected:**
    - The cursor is on a line starting with `2.`.
    - The line is not moved in.
  - **Notes:**

- [ ] `DA29` Type `Meet the team`.
  - **Expected:** The line reads `2. Meet the team`.
  - **Notes:**

- [ ] `C6DD` Select **Note** at the top of the panel.
  - **Expected:**
    - The note reads, from the top:
      - `1. Sign the contract`
      - a bullet `Collect the laptop`, moved in under it
      - `2. Meet the team`
    - The numbers line up with their text, as the bullets do.
  - **Notes:**

- [ ] `BB5B` Select **Cancel**.
  - **Expected:**
    - A dialog asks "Discard changes to the note?".
    - It offers **Keep writing** and **Discard**.
  - **Notes:**

- [ ] `D2A8` Select **Discard**.
  - **Expected:**
    - The panel closes.
    - The cell of 'Lilian Lang' is still empty.
  - **Notes:**

### NOTE-09: An Open Note Opens From a Shared Link

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as NOTE-08. Step `9906` signs in as another account.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu, with `Max Munk` searched for.

- [ ] `1AF0` Select **Show details** in the ⋯ menu of 'Max Munk'.
  - **Expected:** The side panel opens, headed 'Max Munk'.
  - **Notes:**

- [ ] `4837` Select the open button at the right of the **Onboarding** row in the details.
  - **Expected:**
    - A panel titled "Onboarding for Max Munk" opens under the details.
    - **Note** is chosen at its top.
    - The note starts with `Joined from the platform team`.
  - **Notes:**

- [ ] `2EBE` Copy the web address from the browser's address bar.
  - **Expected:** Nothing in Fathom changes.
  - **Notes:**

- [ ] `9906` Sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:** The top bar's right end reads "Feature Lead".
  - **Notes:**

- [ ] `5077` Paste the copied web address into the address bar, and press Enter.
  - **Expected:**
    - The **People** page shows, with the details of 'Max Munk' open.
    - The "Onboarding for Max Munk" panel is open under them, showing the note as it reads.
    - The panel has no **Editor** or **Markdown**.
  - **Notes:**

### NOTE-10: A Panel Under Another Is Maximized

Covered by [PROJ-16](projects-manual-test.md#proj-16-the-product-manager-adds-a-customer-from-a-proposals-customers).
