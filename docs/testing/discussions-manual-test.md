---
title: "Manual Test: Discussions"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/standards/ui-conventions/pages-and-panels.md"]
last_updated: "2026-12-09"
---

# Manual Test: Discussions

## Scope

Verifies what only a person can judge of a record's discussion:

- How the Discussion row and the discussion's panel look, stacked under a record's details and on a narrow screen. The [Dark Mode](dark-mode-manual-test.md) manual test checks them in dark mode.
- Writing and posting a message with formatting, and how it reads.
- How an edited and a deleted message read, editing and deleting an own message, and Undo.
- Messages newest first, chosen in the account menu.
- Mentioning someone with @, how a mention reads, and opening it from **Mentions** at its message.
- The keyboard and focus, and the question before words typed are lost.
- New messages, as one account posts and another reads.
- A person's discussion, seen only by roles that see Personal details.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Product Manager:** `product.manager@fathom.test`
- **Engineering Director:** `engineering.director@fathom.test`
- **Workforce Administrator:** `engineering.operations.manager@fathom.test`, shown in Fathom as "Engineering Operations Manager"
- **Feature Lead:** `feature.lead@fathom.test`

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Restore the Seed Data](manual-test-basics.md#restore-the-seed-data).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the side panel, the Discussion row, the Discussion panel, the open button and the class mark.

## Test Cases

Run the test cases in order, in about 30 minutes. Start with Start Fathom, then Restore the Seed Data. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out. To run the test again, restore the seed data first.

### DISC-01: A Feature's Discussion Is Read

**Account:** Product Manager, `product.manager@fathom.test`; the first test case.

**Preconditions:** Signed in with this account. **Features** page open from the left-hand menu.

- [ ] `7C41` Open the side panel of 'Offline Sync'.
  - **Expected:**
    - The last row under **Details** is **Discussion**, reading "5 messages".
    - "5 messages" is semibold, in the link colour.
  - **Notes:**

- [ ] `A2D8` Point at the Discussion row.
  - **Expected:**
    - The row turns grey.
    - An open button shows at its right.
  - **Notes:**

- [ ] `51E9` Select the Discussion row's value, "5 messages".
  - **Expected:**
    - The Discussion panel opens under the side panel, sharing the height, with **Maximize** and **×** at its top right.
    - Its messages run oldest first, the newest at the bottom in view.
    - Each message shows its author in semibold, then its date and time, dimmed, then its words.
    - Engineering Manager's message has "Ask." in bold and a bullet list of two items.
    - Engineering Manager's first message mentions **@Team Member**, in the link colour on a pale tint, not as a link.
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

### DISC-02: A Message Is Written and Posted

**Account:** Product Manager, `product.manager@fathom.test`, the same as DISC-01. Step `5D2E` signs in as another account.

**Preconditions:** DISC-01 done.

- [ ] `5D2E` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `7B9C` Select the **Features** page in the left-hand menu.
  - **Expected:** The Features table shows.
  - **Notes:**

- [ ] `3E8F` Open the side panel of 'Offline Sync'.
  - **Expected:** The Discussion row reads "5 messages".
  - **Notes:**

- [ ] `9A4D` Select the Discussion row.
  - **Expected:** The Discussion panel opens under the side panel.
  - **Notes:**

- [ ] `3D90` Select **Add message**.
  - **Expected:**
    - An editor opens in the bottom of the panel, with **Editor** and **Markdown** above it, a toolbar, and **Cancel** and **Post** under it.
    - The cursor is in the editor.
    - The messages still show above it, at least a few lines of them.
  - **Notes:**

- [ ] `A5E2` Select **Maximize** in the Discussion panel.
  - **Expected:** The Discussion panel takes the whole height beside the table, with the editor still open at the bottom.
  - **Notes:**

- [ ] `4C8A` Drag the edge between the messages and the editor up, about halfway to the panel's title.
  - **Expected:**
    - The editor grows taller as the messages' room shrinks.
    - **Cancel** and **Post** still show under the editor.
  - **Notes:**

- [ ] `C3B7` Select **Restore** in the Discussion panel.
  - **Expected:** The side panel and the Discussion panel share the height again, with the editor still open.
  - **Notes:**

- [ ] `B714` Select **Post** with nothing typed.
  - **Expected:**
    - "Message needed" shows in red under the editor.
    - The editor is outlined in red.
  - **Notes:**

- [ ] `6A25` Select the toolbar's bold button.
  - **Expected:** "Message needed" and the red outline are still there.
  - **Notes:**

- [ ] `C61B` Type `Approved`.
  - **Expected:**
    - "Approved" shows in bold.
    - "Message needed" and the red outline are gone.
  - **Notes:**

- [ ] `F042` Press Enter.
  - **Expected:** The cursor moves to a new line.
  - **Notes:**

- [ ] `2F7A` Select the toolbar's bullet list button.
  - **Expected:** A bullet shows on the new line.
  - **Notes:**

- [ ] `E5C3` Type `week 2 works`.
  - **Expected:** A bullet list with one item, "week 2 works", is under the first line.
  - **Notes:**

- [ ] `28BF` Press Cmd+Enter on a Mac, or Ctrl+Enter elsewhere.
  - **Expected:**
    - The editor closes, and **Add message** is back, with focus on it.
    - The new message is last in the list, from Engineering Director, with its bold word and bullet item as typed.
  - **Notes:**

- [ ] `D5A3` Press Enter.
  - **Expected:**
    - The editor opens again, with the cursor in it.
    - The editor is as tall as it was dragged to.
  - **Notes:**

- [ ] `1E6C` Press Esc.
  - **Expected:** The editor closes, with focus on **Add message**.
  - **Notes:**

### DISC-03: Words Typed Aren't Lost Unasked

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as DISC-02.

**Preconditions:** Continues from DISC-02.

- [ ] `8A4E` Select **Add message**.
  - **Expected:** The editor opens, with the cursor in it.
  - **Notes:**

- [ ] `8D1F` Type `Still deciding`.
  - **Expected:** The editor holds "Still deciding".
  - **Notes:**

- [ ] `C29D` Press Esc.
  - **Expected:** Nothing happens; the editor still holds "Still deciding".
  - **Notes:**

- [ ] `5F17` Select **×** at the top right of the side panel of 'Offline Sync'.
  - **Expected:** A dialog asks "Discard the message?", with **Keep writing** and **Discard**.
  - **Notes:**

- [ ] `E8B0` Select **Keep writing**.
  - **Expected:** The dialog closes, the side panel of 'Offline Sync' stays, and the editor still holds "Still deciding".
  - **Notes:**

- [ ] `74A1` Select **×** at the top right of the Discussion panel.
  - **Expected:** A dialog asks "Discard the message?".
  - **Notes:**

- [ ] `4B6E` Select **Discard**.
  - **Expected:** The Discussion panel closes, and focus is on the Discussion row's open button.
  - **Notes:**

### DISC-04: New Messages Show to Another Account

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as DISC-03. Step `0B3C` signs in as another account.

**Preconditions:** DISC-02 done.

- [ ] `0B3C` Sign out, and sign in as the Product Manager, `product.manager@fathom.test`.
  - **Expected:** The top bar's right end reads "Product Manager".
  - **Notes:**

- [ ] `A3C9` Select the **Features** page in the left-hand menu.
  - **Expected:** The Features table shows.
  - **Notes:**

- [ ] `9E58` Open the side panel of 'Offline Sync'.
  - **Expected:** The Discussion row reads "6 messages", semibold in the link colour.
  - **Notes:**

- [ ] `27D6` Select the Discussion row.
  - **Expected:**
    - The Engineering Director's message from DISC-02 is last.
    - The Discussion row's "6 messages" turns plain.
  - **Notes:**

### DISC-05: An Edited and a Deleted Message Read Plainly

**Account:** Product Manager, `product.manager@fathom.test`, the same as DISC-04.

**Preconditions:** Continues from DISC-04.

- [ ] `6E2D` Select the **Projects** page in the left-hand menu.
  - **Expected:** The Projects table shows.
  - **Notes:**

- [ ] `F7B1` Open the side panel of 'Crane Control'.
  - **Expected:** The Discussion row reads "3 messages".
  - **Notes:**

- [ ] `1C8A` Select the Discussion row.
  - **Expected:**
    - The last message reads "I'll set the milestone for mid-May."
    - ", edited" follows its date and time, dimmed.
  - **Notes:**

- [ ] `B5D8` Select the **Customers** tab.
  - **Expected:** The Customers table shows.
  - **Notes:**

- [ ] `6C1E` Open the side panel of 'Bluefin Harbour Authority'.
  - **Expected:** The Discussion row reads "2 messages".
  - **Notes:**

- [ ] `D93A` Select the Discussion row.
  - **Expected:**
    - The message from Project Manager between "Their IT team tests on a copy for two weeks first." and "Noted in the plan; releases go out on Tuesdays." reads "Message deleted", dimmed and in italics, in place of its words.
  - **Notes:**

### DISC-06: A Person's Discussion Needs Personal Details

**Account:** Product Manager, `product.manager@fathom.test`, the same as DISC-05. Steps `A9F3` and `F3C5` sign in as other accounts.

**Preconditions:** None.

- [ ] `A9F3` Sign out, and sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Operations Manager".
  - **Notes:**

- [ ] `52B7` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `3C70` Type `E10002` in the table's search.
  - **Expected:** One person shows.
  - **Notes:**

- [ ] `E4A6` Open the side panel of the person shown.
  - **Expected:** The last row under **Details** is **Discussion**, with the Personal class mark before it, reading "2 messages".
  - **Notes:**

- [ ] `D1E4` Point at the class mark before **Discussion**.
  - **Expected:** A tip reads "Personal".
  - **Notes:**

- [ ] `6B8A` Select the Discussion row.
  - **Expected:** The Discussion panel opens, with the Personal class mark before its title, and two messages.
  - **Notes:**

- [ ] `F3C5` Sign out, and sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:** The top bar's right end reads "Feature Lead".
  - **Notes:**

- [ ] `0D7B` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `9F2C` Type `E10002` in the table's search.
  - **Expected:** One person shows.
  - **Notes:**

- [ ] `7A3E` Open the side panel of the person shown.
  - **Expected:** The side panel has no **Discussion** row.
  - **Notes:**

### DISC-07: A Discussion Reads on a Narrow Screen

**Account:** Feature Lead, `feature.lead@fathom.test`, the same as DISC-06. Step `2A6F` signs in as another account.

**Preconditions:** None.

- [ ] `2A6F` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `C4E9` Select the **Features** page in the left-hand menu.
  - **Expected:** The Features table shows.
  - **Notes:**

- [ ] `8E5B` Narrow the window to about the width of a phone.
  - **Expected:** The table fits the narrow window.
  - **Notes:**

- [ ] `85CD` Open the side panel of 'Offline Sync'.
  - **Expected:** The side panel covers the screen.
  - **Notes:**

- [ ] `B07F` Select the Discussion row.
  - **Expected:**
    - The Discussion panel covers the screen, with **×** and no **Maximize**.
    - Each message's words wrap within the screen, with no sideways scrolling.
  - **Notes:**

- [ ] `C0D9` Select **Add message**.
  - **Expected:** The editor, its toolbar, **Cancel** and **Post** fit the screen's width.
  - **Notes:**

- [ ] `7E12` Select **Cancel**.
  - **Expected:** The editor closes, with focus on **Add message**.
  - **Notes:**

- [ ] `5A8D` Select **×** at the top right of the Discussion panel.
  - **Expected:** The side panel of 'Offline Sync' shows again.
  - **Notes:**

### DISC-08: Someone Is Mentioned with @

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as DISC-07.

**Preconditions:** Continues from DISC-07.

- [ ] `B063` Widen the window to the full screen.
  - **Expected:** The table and the side panel of 'Offline Sync' show side by side.
  - **Notes:**

- [ ] `B772` Select the Discussion row.
  - **Expected:** The Discussion panel opens under the side panel.
  - **Notes:**

- [ ] `3A82` Select **Add message**.
  - **Expected:** The editor opens, with focus in it.
  - **Notes:**

- [ ] `2935` Type `@`.
  - **Expected:**
    - A list of accounts opens by the **@**, each name with its role under it, dimmed.
    - The whole list shows, over the panels, with nothing drawn on top of it.
    - No name is highlighted.
  - **Notes:**

- [ ] `87A3` Type `fea`.
  - **Expected:**
    - The list narrows to **Feature Lead** alone.
    - **Feature Lead** is highlighted.
  - **Notes:**

- [ ] `8047` Press Enter.
  - **Expected:**
    - The list closes.
    - The editor shows **@Feature Lead**, in the link colour on a pale tint.
  - **Notes:**

- [ ] `914F` Type `can you look?`.
  - **Expected:** The editor reads "@Feature Lead can you look?".
  - **Notes:**

- [ ] `7308` Select **Post**.
  - **Expected:** The last message reads "@Feature Lead can you look?", the mention in the link colour on a pale tint.
  - **Notes:**

### DISC-09: A Mention Opens at Its Message

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as DISC-08. Step `C41D` signs in as another account.

**Preconditions:** Continues from DISC-08.

- [ ] `C41D` Sign out, and sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:** **Mentions** in the left-hand menu is in bold, with **2** after it.
  - **Notes:**

- [ ] `E6A2` Select the **Mentions** page in the left-hand menu.
  - **Expected:** The first row reads, in order:
    - **Where:** 'Offline Sync', in bold in the link colour.
    - **Who:** 'Engineering Director'.
    - **Message:** "@Feature Lead can you look?"
  - **Notes:**

- [ ] `5F0B` Point at the first row and select its **Show message** button.
  - **Expected:**
    - The **Features** page opens, with the side panel of 'Offline Sync'.
    - The Discussion panel is open under it.
    - The message "@Feature Lead can you look?" is in view.
  - **Notes:**

### DISC-10: An Own Message Is Edited and Deleted

**Account:** Feature Lead, `feature.lead@fathom.test`, the same as DISC-09.

**Preconditions:** Continues from DISC-09.

- [ ] `0B61` Select **Add message**.
  - **Expected:** The editor opens, with the cursor in it.
  - **Notes:**

- [ ] `8A24` Type `Looking today`.
  - **Expected:** The editor holds "Looking today".
  - **Notes:**

- [ ] `4DA1` Select **Post**.
  - **Expected:**
    - "Looking today" is the last message, from Feature Lead.
    - It has a **⋯** button at its right, level with its author; the messages of other accounts have none.
  - **Notes:**

- [ ] `CCE0` Select the **⋯** of "Looking today".
  - **Expected:** A menu opens with **Edit message** and **Delete message…**, the second in red.
  - **Notes:**

- [ ] `E5B8` Select **Edit message**.
  - **Expected:**
    - An editor about two lines tall, holding "Looking today", opens in the message's place, with **Cancel** and **Save** in view under it.
    - The cursor is in the editor, after "today".
    - **Add message** still shows in the panel's foot.
  - **Notes:**

- [ ] `56F2` Type a space, then `and tomorrow`.
  - **Expected:** The editor holds "Looking today and tomorrow".
  - **Notes:**

- [ ] `D68F` Press Cmd+Enter on a Mac, or Ctrl+Enter elsewhere.
  - **Expected:**
    - The editor closes, and the message reads "Looking today and tomorrow".
    - ", edited" follows its date and time, dimmed.
    - Focus is on its **⋯**.
  - **Notes:**

- [ ] `8E08` Press Enter.
  - **Expected:** The menu opens, with **Edit message** and **Delete message…**.
  - **Notes:**

- [ ] `83D2` Select **Delete message…**.
  - **Expected:** A dialog asks "Delete the message?", saying its words stay in the change history, with **Cancel** and **Delete**, Delete in red.
  - **Notes:**

- [ ] `5727` Select **Delete**.
  - **Expected:**
    - The message reads "Message deleted", dimmed and in italics, with no **⋯**.
    - A notification reads "Deleted the message.", with **Undo**.
  - **Notes:**

### DISC-11: Messages Read Newest First

**Account:** Feature Lead, `feature.lead@fathom.test`, the same as DISC-10.

**Preconditions:** Continues from DISC-10.

- [ ] `F5F2` Open the account menu at the top bar's right end.
  - **Expected:** Under **Appearance**, **Messages** offers **Oldest first** and **Newest first**, with a tick beside **Oldest first**.
  - **Notes:**

- [ ] `6054` Select **Newest first**.
  - **Expected:**
    - The Discussion panel's messages run newest first, "Message deleted" at the top, in view.
    - **Add message** is above the messages, not in the panel's foot.
  - **Notes:**

- [ ] `2977` Select **Add message**.
  - **Expected:** The editor opens above the messages, with the cursor in it, and the messages still show under it.
  - **Notes:**

- [ ] `685F` Type `Newest on top`.
  - **Expected:** The editor holds "Newest on top".
  - **Notes:**

- [ ] `3FBF` Press Cmd+Enter on a Mac, or Ctrl+Enter elsewhere.
  - **Expected:** "Newest on top" is the first message, and **Add message** is back above it, with focus on it.
  - **Notes:**
