---
title: "Manual Test: Discussions"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/standards/ui-conventions/pages-and-panels.md"]
last_updated: "2026-12-06"
---

# Manual Test: Discussions

## Scope

Verifies what only a person can judge of a record's discussion:

- How the Discussion row and the discussion's panel look, stacked under a record's details, in light and dark and on a narrow screen.
- Writing and posting a message with formatting, and how it reads.
- The keyboard and focus, and the question before words typed are lost.
- New messages, as one account posts and another reads.
- A person's discussion, seen only by roles that see Personal details.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Director:** `engineering.director@fathom.test`
- **Product Manager:** `product.manager@fathom.test`
- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the side panel, the open button and the class mark. This test adds:

- **Discussion row:** the last row under **Details** in a record's side panel, labelled **Discussion**.
- **Discussion panel:** the panel headed **Discussion** that opens under a record's side panel from its Discussion row.

## Test Cases

Run the test cases in order, in about 25 minutes. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out. To run the test again, restore the seed data first.

### DISC-01: A Feature's Discussion Is Read

**Account:** Engineering Director, `engineering.director@fathom.test`.

**Preconditions:** Signed in with this account. **Features** page open from the left-hand menu.

- [ ] `7C41` Open the side panel of `Offline Sync`.
  - **Expected:**
    - The last row under **Details** is **Discussion**, reading "5 messages".
    - "5 messages" is semibold, in the link colour.
  - **Notes:**

- [ ] `A2D8` Point at the Discussion row.
  - **Expected:**
    - The row turns grey, as a note's row does.
    - An open button shows at its right.
  - **Notes:**

- [ ] `51E9` Select the Discussion row's value, "5 messages".
  - **Expected:**
    - The Discussion panel opens under the side panel, sharing the height, with **Maximize** and **×** at its top right.
    - Its messages run oldest first, the newest at the bottom in view.
    - Each message shows its author in semibold, then its date and time, dimmed, then its words.
    - Engineering Manager's message has "Ask." in bold and a bullet list of two items.
    - **Add message** is at the bottom left of the panel.
  - **Notes:**

- [ ] `0F6B` Look at the Discussion row in the side panel.
  - **Expected:** "5 messages" is no longer semibold or in the link colour.
  - **Notes:**

- [ ] `E37A` Select **Maximize** in the Discussion panel.
  - **Expected:** The Discussion panel takes the whole height beside the table, and the side panel folds away.
  - **Notes:**

- [ ] `9B02` Select **Restore** in the Discussion panel.
  - **Expected:** The side panel and the Discussion panel share the height again.
  - **Notes:**

- [ ] `46CD` Select **Dark** in the account menu's **Appearance**.
  - **Expected:**
    - The Discussion panel's authors, times and words read clearly on the dark background.
    - The bold and the bullet list read as they did in light.
  - **Notes:**

- [ ] `C8E1` Select **Light** in the account menu's **Appearance**.
  - **Expected:** Fathom is light again.
  - **Notes:**

### DISC-02: A Message Is Written and Posted

**Account:** Engineering Director, `engineering.director@fathom.test`.

**Preconditions:** Continues from DISC-01: the Discussion panel of `Offline Sync` open.

- [ ] `3D90` Select **Add message**.
  - **Expected:**
    - An editor opens in the bottom of the panel, with **Editor** and **Markdown** above it, a toolbar, and **Cancel** and **Post** under it.
    - The cursor is in the editor.
    - The messages still show above it.
  - **Notes:**

- [ ] `B714` Select **Post** with nothing typed.
  - **Expected:** "Message needed" shows in red under the editor.
  - **Notes:**

- [ ] `6A25` Type `Approved the plan`, select the toolbar's bold button, then type ` for now`.
  - **Expected:** The editor shows "Approved the plan **for now**", the last two words in bold.
  - **Notes:**

- [ ] `F042` Press Enter, select the toolbar's bullet list button, and type `week 2 works`.
  - **Expected:** A bullet list with one item, "week 2 works", is under the first line.
  - **Notes:**

- [ ] `28BF` Press Cmd+Enter on a Mac, or Ctrl+Enter elsewhere.
  - **Expected:**
    - The editor closes, and **Add message** is back, with focus on it.
    - The new message is last in the list, from Engineering Director, with its bold words and bullet item as typed.
  - **Notes:**

- [ ] `D5A3` Press Enter.
  - **Expected:** The editor opens again, with the cursor in it.
  - **Notes:**

- [ ] `1E6C` Press Esc.
  - **Expected:** The editor closes, with focus on **Add message**.
  - **Notes:**

### DISC-03: Words Typed Aren't Lost Unasked

**Account:** Engineering Director, `engineering.director@fathom.test`.

**Preconditions:** Continues from DISC-02.

- [ ] `8A4E` Select **Add message**, then type `Still deciding`.
  - **Expected:** The editor holds "Still deciding".
  - **Notes:**

- [ ] `C29D` Press Esc.
  - **Expected:** Nothing happens; the editor still holds "Still deciding".
  - **Notes:**

- [ ] `5F17` Select **×** at the top right of `Offline Sync`'s side panel.
  - **Expected:** A dialog asks "Discard the message?", with **Keep writing** and **Discard**.
  - **Notes:**

- [ ] `E8B0` Select **Keep writing**.
  - **Expected:** The dialog closes, `Offline Sync`'s side panel stays, and the editor still holds "Still deciding".
  - **Notes:**

- [ ] `74A1` Select **×** at the top right of the Discussion panel, then **Discard**.
  - **Expected:** The Discussion panel closes, and focus is on the Discussion row's open button.
  - **Notes:**

### DISC-04: New Messages Show to Another Account

**Account:** Product Manager, `product.manager@fathom.test`.

**Preconditions:** DISC-02 done.

- [ ] `0B3C` Sign in as the Product Manager, `product.manager@fathom.test`, and open the **Features** page.
  - **Expected:** The top bar's right end reads "Product Manager".
  - **Notes:**

- [ ] `9E58` Open the side panel of `Offline Sync`.
  - **Expected:** The Discussion row reads "6 messages", semibold in the link colour.
  - **Notes:**

- [ ] `27D6` Select the Discussion row.
  - **Expected:**
    - The Engineering Director's message from DISC-02 is last.
    - The Discussion row's "6 messages" turns plain.
  - **Notes:**

### DISC-05: A Person's Discussion Needs Personal Details

**Account:** Workforce Administrator, then Feature Lead.

**Preconditions:** None.

- [ ] `A9F3` Sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`, and open the **People** page.
  - **Expected:** The top bar's right end reads "Engineering Operations Manager".
  - **Notes:**

- [ ] `3C70` Type `E10002` in the table's search, and open the side panel of the one person shown.
  - **Expected:**
    - The last row under **Details** is **Discussion**, with the Personal class mark before it, reading "2 messages".
  - **Notes:**

- [ ] `D1E4` Point at the class mark before **Discussion**.
  - **Expected:** A tip reads "Personal".
  - **Notes:**

- [ ] `6B8A` Select the Discussion row.
  - **Expected:** The Discussion panel opens, with the Personal class mark before its title, and two messages.
  - **Notes:**

- [ ] `F3C5` Sign in as the Feature Lead, `feature.lead@fathom.test`, open the **People** page, type `E10002` in the search, and open the side panel of the one person shown.
  - **Expected:** The side panel has no **Discussion** row.
  - **Notes:**

### DISC-06: A Discussion Reads on a Narrow Screen

**Account:** Engineering Director, `engineering.director@fathom.test`.

**Preconditions:** None.

- [ ] `2A6F` Sign in as the Engineering Director, open the **Features** page, and narrow the window to about the width of a phone.
  - **Expected:** The table fits the narrow window.
  - **Notes:**

- [ ] `85CD` Open the side panel of `Offline Sync`, then select its Discussion row.
  - **Expected:**
    - The Discussion panel covers the screen, with **×** and no **Maximize**.
    - Each message's words wrap within the screen, with no sideways scrolling.
  - **Notes:**

- [ ] `C0D9` Select **Add message**.
  - **Expected:** The editor, its toolbar, **Cancel** and **Post** fit the screen's width.
  - **Notes:**

- [ ] `7E12` Select **Cancel**, then **×** at the top right of the Discussion panel.
  - **Expected:** `Offline Sync`'s side panel shows again.
  - **Notes:**
