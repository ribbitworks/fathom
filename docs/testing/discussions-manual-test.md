---
title: "Manual Test: Discussions"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/seed/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/standards/ui-conventions/pages-and-panels.md"]
last_updated: "2026-12-15"
---

# Manual Test: Discussions

## Scope

Verifies what only a person can judge of a record's discussion:

- How the Discussion row and the Discussion panel look, stacked under a record's details and on a narrow screen.
- Writing and posting a message, and how a message with formatting reads.
- Editing and deleting an own message, and how an edited and a deleted message read.
- Messages newest first, chosen in the account menu.
- Mentioning someone with @, how a mention reads, and opening it from **Mentions** at its message, as another account.
- The keyboard and focus while writing.
- How a person's discussion shows its Personal class.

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

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the side panel, the Discussion row, the Discussion panel, the open button and the class mark. This test adds:

- **Maximize button:** the icon button just before the **×** at the top right of the Discussion panel, which makes the panel take the whole height. While it does, the same button restores the panel's height.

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

- [ ] `51E9` Select the Discussion row's value, "5 messages".
  - **Expected:**
    - The Discussion panel opens under the side panel, sharing the height, with the Maximize button and **×** at its top right.
    - Its messages run oldest first, the newest at the bottom in view.
    - Each message shows its author in semibold, then its date and time, dimmed, then its words.
    - Engineering Manager's first message mentions **@Team Member**, in the link colour on a pale tint, not as a link.
    - Engineering Manager's second message has "Ask." in bold and a bullet list of two items.
    - **Add message** is at the bottom left of the panel.
  - **Notes:**

- [ ] `E37A` Select the Maximize button.
  - **Expected:** The Discussion panel takes the whole height beside the table, and the side panel folds away.
  - **Notes:**

- [ ] `9B02` Select the Maximize button again.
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
  - **Expected:** The Discussion row reads "5 messages", in semibold and in the link colour.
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

- [ ] `B714` Select **Post** with nothing typed.
  - **Expected:**
    - "Message needed" shows in red under the editor.
    - The editor is outlined in red.
  - **Notes:**

- [ ] `C61B` Type `Approved`.
  - **Expected:**
    - The editor holds "Approved".
    - "Message needed" and the red outline are gone.
  - **Notes:**

- [ ] `28BF` Press Cmd+Enter on a Mac, or Ctrl+Enter elsewhere.
  - **Expected:**
    - The editor closes, and **Add message** is back, with focus on it.
    - "Approved" is the last message, from Engineering Director.
  - **Notes:**

### DISC-03: Words Typed Aren't Lost Unasked

Proved by automated tests in `apps/web/src/discussion-panel.test.tsx` and `apps/web/src/discussion-row.test.tsx`.

### DISC-04: New Messages Show to Another Account

Covered by [DISC-09](#disc-09-a-mention-opens-at-its-message), with the new count proved by automated tests in `apps/web/src/discussion-row.test.tsx`.

### DISC-05: An Edited and a Deleted Message Read Plainly

Covered by [DISC-10](#disc-10-an-own-message-is-edited-and-deleted).

### DISC-06: A Person's Discussion Shows Its Class

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as DISC-02. Step `A9F3` signs in as another account.

**Preconditions:** None.

- [ ] `A9F3` Sign out, and sign in as the Workforce Administrator, `engineering.operations.manager@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Operations Manager".
  - **Notes:**

- [ ] `52B7` Select the **People** page in the left-hand menu.
  - **Expected:** The People table shows.
  - **Notes:**

- [ ] `3C70` Search for `E10002`.
  - **Expected:** Two rows show: the person's waiting draft, and a light green Live row under it.
  - **Notes:**

- [ ] `E4A6` Open the side panel of the person shown.
  - **Expected:** The last row under **Details** is **Discussion**, with the Personal class mark before it, reading "2 messages".
  - **Notes:**

- [ ] `6B8A` Select the Discussion row.
  - **Expected:** The Discussion panel opens, with the Personal class mark before its title, and two messages.
  - **Notes:**

### DISC-07: A Discussion Reads on a Narrow Screen

**Account:** Workforce Administrator, `engineering.operations.manager@fathom.test`, the same as DISC-06. Step `2A6F` signs in as another account.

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

- [ ] `5A8D` Select **×** at the top right of the Discussion panel.
  - **Expected:** The Discussion panel closes without asking, and the side panel of 'Offline Sync' shows again.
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
    - The list is under the **@**, over the panels, with nothing drawn on top of it.
    - Where the window has too little room under the **@** for every name, the list scrolls.
    - The **Editor** and **Markdown** tabs above still show.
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

- [ ] `7308` Select **Post**.
  - **Expected:** The last message reads "@Feature Lead", in the link colour on a pale tint.
  - **Notes:**

### DISC-09: A Mention Opens at Its Message

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as DISC-08. Step `C41D` signs in as another account.

**Preconditions:** Continues from DISC-08.

- [ ] `C41D` Sign out, and sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:** **Mentions** in the left-hand menu is semibold, with a dimmed **2** at the right of its row.
  - **Notes:**

- [ ] `E6A2` Select the **Mentions** page in the left-hand menu.
  - **Expected:** The first row reads, in order:
    - **Where:** 'Offline Sync', semibold in the link colour.
    - **Who:** 'Engineering Director'.
    - **Message:** "@Feature Lead".
  - **Notes:**

- [ ] `5F0B` Point at the first row and select its **Show message** button.
  - **Expected:**
    - The **Features** page opens, with the side panel of 'Offline Sync'.
    - The Discussion panel is open under it.
    - The Engineering Director's message "@Feature Lead" is in view.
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

- [ ] `83D2` Select **Delete message…** in the **⋯** menu of "Looking today and tomorrow".
  - **Expected:**
    - A dialog asks "Delete the message?", and says "The words stay in the change history."
    - It has **Cancel** and **Delete**, **Delete** in red.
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
  - **Expected:** After **Appearance** and its choices, **Messages** offers **Oldest first** and **Newest first**, with a tick beside **Oldest first**.
  - **Notes:**

- [ ] `6054` Select **Newest first**.
  - **Expected:**
    - The Discussion panel's messages run newest first, "Message deleted" at the top, in view.
    - **Add message** is above the messages, not in the panel's foot.
  - **Notes:**

- [ ] `A61C` Open the account menu, and select **Oldest first** under **Messages**.
  - **Expected:**
    - The messages run oldest first again, "Message deleted" at the bottom.
    - **Add message** is back in the panel's foot.
  - **Notes:**
