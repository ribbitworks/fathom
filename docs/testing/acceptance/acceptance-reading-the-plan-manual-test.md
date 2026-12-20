---
title: "Manual Test: Acceptance, Reading the Plan"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-changing-the-team-over-time-manual-test.md", "docs/help/working-as-a-team-member.md", "docs/help/working-as-an-executive.md", "docs/help/private-pages.md", "docs/help/saved-views.md", "docs/help/features.md", "docs/help/keys-and-links.md", "docs/product/roles.md"]
last_updated: "2026-12-17"
---

# Manual Test: Acceptance, Reading the Plan

## Scope

Verifies that those who read the plan find what the team built, and that a private page stays its maker's:

- The Team Member signs in for the first time, finds someone on the org chart, sees when a feature is needed by, on its [timeline](../../help/features.md#see-features-on-a-timeline), what it depends on and what the release holds, looks at a project's milestones on a timeline, and applies the view of People the Engineering Director shared, as [Working as a Team Member](../../help/working-as-a-team-member.md) describes, without seeing the Personal sites or who filled the planned hire.
- The Executive signs in for the first time, reads the plan with only what's approved, and goes from a job on the Overview to the feature teams and an allocation in a later month, as [Working as an Executive](../../help/working-as-an-executive.md) describes.
- The Product Manager makes a [private page](../../help/private-pages.md) whose rows name people, changes a row in its details, brings back a row removed from it, saves a [view](../../help/saved-views.md) of it and adds a column, then reads the features on the Board, opens a feature from its link, as [Keys and links](../../help/keys-and-links.md) describes, and exports the features.
- The Engineering Director doesn't see the private page.

## Test Environment

What [Changing the Team Over Time](acceptance-changing-the-team-over-time-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide, signed in as the Engineering Manager on the **People** page, with the Metrics panel open, broken down by **Site**, no draft waiting and no private change.
- The password list, open in a plain text editor.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made these accounts:

- **Team Member:** `bram.oakes@fathom.test`, shown in Fathom as `Bram Oakes`, whose first sign-in is in this test, with the new password `fictional bram password`
- **Executive:** `vera.marlow@fathom.test`, shown in Fathom as `Vera Marlow`, whose first sign-in is in this test, with the new password `fictional vera password`
- **Product Manager:** `priya.lund@fathom.test`, shown in Fathom as `Priya Lund`, with the password `fictional priya password`
- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`

## Common Procedures

This test uses [Change a Generated Password](../manual-test-basics.md#change-a-generated-password). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as the finder, cards, the teams switch, jobs, the side panel, the change button, the ⋯ menu, the Draft menu, the Group by menu and the Views menu. This test adds:

- **Mine:** the section of the left-hand menu after **People** holding the account's own private pages, then **New page**, shown only to accounts that may make a private page.
- **Next month:** the month after the current one.
- **Next year:** the year after the current one. Its first cycles are named by its last two digits and their number, such as "27.1" and "27.2" for the first two in 2027; the examples after "such as" are for a run in 2026.

## Test Cases

Run the test cases in order, in about 45 minutes, straight after [Changing the Team Over Time](acceptance-changing-the-team-over-time-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Keeping Fathom Safe](acceptance-keeping-fathom-safe-manual-test.md) follows on from the last test case.

### READ-01: The Team Member Signs In for the First Time

Covered by [READ-02](#read-02-the-team-member-signs-in-and-finds-someone-on-the-org-chart).

### READ-02: The Team Member Signs In and Finds Someone on the Org Chart

**Account:** Team Member, `bram.oakes@fathom.test`, changed from CHANGE-14 in [Changing the Team Over Time](acceptance-changing-the-team-over-time-manual-test.md); the first test case. The first step signs out the Engineering Manager.

**Preconditions:** [Changing the Team Over Time](acceptance-changing-the-team-over-time-manual-test.md) run just before.

- [ ] `5D35` Sign out from the account menu, and sign in as the Team Member, `bram.oakes@fathom.test`, with the password beside it in the password list.
  - **Expected:** A page headed **Change password** shows, with no left-hand menu.
  - **Notes:**

- [ ] `FC6F` Run Change a Generated Password, with the new password `fictional bram password`.
  - **Expected:**
    - Fathom opens on the **Overview**.
    - The top bar's right end shows `Bram Oakes`.
  - **Notes:**

- [ ] `A740` Look at the left-hand menu.
  - **Expected:**
    - The **Plan** section shows **Overview**, **Mentions**, **Projects**, **Features**, **Activities** and **Releases**.
    - The **People** section shows **People**, **Org chart** and **Capacity**.
    - There is no **Mine** section.
  - **Notes:**

- [ ] `48E8` Select the **Org chart** page in the left-hand menu.
  - **Expected:** `Odile Brandt` is at the top of the chart.
  - **Notes:**

- [ ] `D55D` In the finder, type `Cleo`, and select `Cleo Marsh`.
  - **Expected:** The chart moves until the card for `Cleo Marsh` is in the middle of the panel, with a blue ring around it.
  - **Notes:**

- [ ] `AB2A` Select the name on the card for `Cleo Marsh`.
  - **Expected:**
    - The details panel opens on the right, headed `Cleo Marsh`.
    - No row shows a **Site**, and the panel shows no change buttons.
  - **Notes:**

### READ-03: The Team Member Sees What's Planned

**Account:** Team Member, `bram.oakes@fathom.test`, the same as READ-02.

**Preconditions:** READ-02 done.

- [ ] `F6AB` Select the **Features** page in the left-hand menu.
  - **Expected:**
    - The table lists the three features.
    - There is no **New feature** button, and no empty row at the table's end.
  - **Notes:**

- [ ] `5065` Select **Timeline**, just after the page's heading.
  - **Expected:** A link reads **Add all 3 features**.
  - **Notes:**

- [ ] `7B97` Select **Add all 3 features**.
  - **Expected:**
    - Each of the three features has a row.
    - Each has a diamond named **Release** at the end of June next year.
    - Only `Fictional Tide Tables` has a diamond named **Needed by**, at the end of March next year.
  - **Notes:**

- [ ] `85BE` Point at the **Needed by** diamond.
  - **Expected:** A tip reads "Needed by" and March next year, such as "Needed by, Mar 2027".
  - **Notes:**

- [ ] `2BEB` Select **Table**, just after the page's heading.
  - **Expected:** The table lists the three features.
  - **Notes:**

- [ ] `E6A7` Select **Cycle** in the Group by menu.
  - **Expected:**
    - Under a heading for next year's first cycle, such as **Fictional Mainline: 27.1**: `Fictional Tide Tables` and `Fictional Gauge Alerts`.
    - Under a heading for its second cycle, such as **Fictional Mainline: 27.2**: `Fictional Lamp Schedule`.
  - **Notes:**

- [ ] `0A8F` Select the name of `Fictional Gauge Alerts`.
  - **Expected:**
    - The side panel is headed `Fictional Gauge Alerts`, with no change buttons.
    - **Depends on** reads `Fictional Tide Tables`, as a link.
  - **Notes:**

- [ ] `FA94` Select `Fictional Tide Tables` there.
  - **Expected:** The side panel is headed `Fictional Tide Tables`.
  - **Notes:**

- [ ] `1A49` Select the **Releases** page in the left-hand menu.
  - **Expected:**
    - The **Releases** tab lists `Fictional Spring`, with no dot.
    - There is no **New release** button.
  - **Notes:**

- [ ] `62AD` Select **All** on the timeline.
  - **Expected:** `Fictional Spring` is drawn across next year's first two cycles, with a diamond under it at its end.
  - **Notes:**

### READ-04: The Team Member Looks at a Project's Milestones

**Account:** Team Member, `bram.oakes@fathom.test`, the same as READ-03.

**Preconditions:** READ-03 done.

- [ ] `149C` Select the **Projects** page in the left-hand menu.
  - **Expected:** The **Projects** tab lists the three projects, with no empty row.
  - **Notes:**

- [ ] `577C` Select **Show on Milestones** in the ⋯ menu of `Fictional Lamp Room`.
  - **Expected:**
    - The **Milestones** tab opens, showing only `Fictional Lamp Room`'s milestones.
    - They are `Lamp trial`, `Lamps lit` and `Keepers trained`, with no dots.
  - **Notes:**

- [ ] `A7F6` Select **Timeline**, just after the page's heading.
  - **Expected:** A link reads **Add all 3 milestones**.
  - **Notes:**

- [ ] `D92B` Select **Add all 3 milestones**.
  - **Expected:**
    - `Lamp trial`, `Lamps lit` and `Keepers trained` each have a row, with one diamond named **Due**.
    - The diamonds run from left to right in that order, in March, June and September 2030.
    - The timeline starts at this month.
    - A red line marks today.
    - A **Today** button is at the right, above the timeline.
  - **Notes:**

### READ-05: The Team Member Applies the Shared View of People

**Account:** Team Member, `bram.oakes@fathom.test`, the same as READ-04.

**Preconditions:** READ-04 done.

- [ ] `CE0B` Select the **People** page in the left-hand menu.
  - **Expected:**
    - The table lists the people, from `Ada Quill` to `Odile Brandt`, with no row for `Gil Ashby`.
    - Its last row reads `Fictional tide engineer`, with "Approved to hire" in **State**.
    - There is no **Site**, **Start** or **Probation ends** column.
    - There is a **Probation** column.
  - **Notes:**

- [ ] `9A2B` Open the Views menu, and select `Fictional teams` under **Shared views**.
  - **Expected:**
    - The Views button reads `Fictional teams`.
    - The headings read "Ada Quill, Lamp crew", "Odile Brandt, Keepers" and "No manager", in that order.
  - **Notes:**

### READ-06: The Executive Signs In for the First Time

Covered by [READ-07](#read-07-the-executive-signs-in-and-reads-the-plan).

### READ-07: The Executive Signs In and Reads the Plan

**Account:** Executive, `vera.marlow@fathom.test`, changed from READ-05. The first step signs out the Team Member.

**Preconditions:** READ-05 done.

- [ ] `6A71` Sign out from the account menu, and sign in as the Executive, `vera.marlow@fathom.test`, with the password beside it in the password list.
  - **Expected:** A page headed **Change password** shows, with no left-hand menu.
  - **Notes:**

- [ ] `AD61` Run Change a Generated Password, with the new password `fictional vera password`.
  - **Expected:**
    - Fathom opens on the **Overview**.
    - The top bar's right end shows `Vera Marlow`.
  - **Notes:**

- [ ] `FCF5` Select the **Features** page in the left-hand menu.
  - **Expected:** The table lists the three features, with no **New feature** button.
  - **Notes:**

- [ ] `42FB` Select **Release** in the Group by menu.
  - **Expected:** The three features are under the heading "Fictional Mainline: Fictional Spring, ships" and June 30 of next year.
  - **Notes:**

- [ ] `72C7` Choose **Live only** in the Draft menu.
  - **Expected:**
    - The Draft button reads **Live only**.
    - The same three features are under the same heading, with no dots.
  - **Notes:**

### READ-08: The Executive Goes From a Job to the Feature Teams and an Allocation Next Month

**Account:** Executive, `vera.marlow@fathom.test`, the same as READ-07.

**Preconditions:** READ-07 done.

- [ ] `9D05` Select the **Overview** page in the left-hand menu.
  - **Expected:**
    - The jobs are under the headings **Plan**, **People**, **Capacity** and **History**, in that order.
    - Each job has a link to its page, and one to **Help**.
  - **Notes:**

- [ ] `1EC8` Select **Org chart** beside **Find Someone**, under **People**.
  - **Expected:** The **Org chart** page opens.
  - **Notes:**

- [ ] `2F64` Choose **Feature teams** in the teams switch.
  - **Expected:**
    - `Tide team` is led by `Ada Quill`, with no card under hers.
    - `Harbour team` is led by `Dara Finch`, with no card under hers.
  - **Notes:**

- [ ] `FEB7` Select the right arrow, **Next month**, once.
  - **Expected:**
    - The **Date** box shows the first day of next month.
    - `Cleo Marsh` is under `Tide team`.
  - **Notes:**

- [ ] `E5B0` Select **Today**.
  - **Expected:**
    - The **Date** box shows today.
    - `Cleo Marsh` is not under `Tide team`.
  - **Notes:**

- [ ] `A329` Select the **Capacity** page in the left-hand menu, then the **People** tab.
  - **Expected:** There is a row for each person and a column for each month.
  - **Notes:**

- [ ] `753E` Type `Cleo` in the search box.
  - **Expected:**
    - `Cleo Marsh` is the only person listed, with no dot in her row.
    - Her cell for the current month reads "Not allocated".
    - Her cell for next month reads `Fictional Tide Tables`, with "100%" at its right.
  - **Notes:**

### READ-09: The Executive Follows the Whole Run and Sees the Accounts

Covered by SAFE-01 in [Keeping Fathom Safe](acceptance-keeping-fathom-safe-manual-test.md#safe-01-the-access-history-follows-the-whole-run), and the accounts by EXECUTIVE-03 in the [Executive's workflow test](../executive-workflows-manual-test.md#executive-03-an-executive-sees-accounts-roles-and-settings-without-changing-them).

### READ-10: A Private Page Names People

**Account:** Product Manager, `priya.lund@fathom.test`, changed from READ-08. The first step signs in as this account.

**Preconditions:** READ-08 done.

- [ ] `F00E` Sign out from the account menu, and sign in as the Product Manager, `priya.lund@fathom.test`, with the password `fictional priya password`.
  - **Expected:** The top bar's right end shows `Priya Lund`.
  - **Notes:**

- [ ] `A5E7` Under **Mine** in the left-hand menu, select **New page**.
  - **Expected:**
    - A dialog titled "New page" opens.
    - The cursor is in **Name**.
  - **Notes:**

- [ ] `EE84` Type `Fictional follow-ups`, and press Enter.
  - **Expected:** A table headed **Name** and **Type** shows, with an empty row at its end.
  - **Notes:**

- [ ] `7A31` Type `Who` in the empty row.
  - **Expected:** The row reads `Who` and **Text**, with a new empty row under it.
  - **Notes:**

- [ ] `C5E8` Choose **Record** in its **Type**.
  - **Expected:** **Table** shows beside it, reading **People**.
  - **Notes:**

- [ ] `B982` Select **Add page**.
  - **Expected:**
    - The page opens, headed `Fictional follow-ups` after a violet ring.
    - Its table has the columns **Name** and **Who**.
  - **Notes:**

- [ ] `DFA8` Select the empty row's **Name** cell, type `Ask about the lamps`, and press Enter.
  - **Expected:** The table lists `Ask about the lamps`, with no dot.
  - **Notes:**

- [ ] `BD90` Select the **Who** cell of `Ask about the lamps`, press Enter, type `Cleo`, and press Enter.
  - **Expected:** The **Who** cell reads `Cleo Marsh`.
  - **Notes:**

### READ-11: A Row Is Changed in Its Details

**Account:** Product Manager, `priya.lund@fathom.test`, the same as READ-10.

**Preconditions:** READ-10 done, with `Fictional follow-ups` open.

- [ ] `65B3` Select the name of `Ask about the lamps`.
  - **Expected:**
    - Beside the table, a side panel is headed `Ask about the lamps`, with a key starting "#ROW-" under it.
    - Under **Details**, in order: **Name**, reading `Ask about the lamps`, and **Who**, reading `Cleo Marsh`.
  - **Notes:**

- [ ] `DEC4` Select the change button of **Who** in the side panel, type `Dara`, and press Enter.
  - **Expected:**
    - In the side panel, **Who** reads `Dara Finch`.
    - In the table, the **Who** cell of `Ask about the lamps` reads `Dara Finch`.
  - **Notes:**

- [ ] `F31D` Select the **×** at the top right of the side panel.
  - **Expected:** The side panel closes.
  - **Notes:**

### READ-12: A Removed Row Is Brought Back

**Account:** Product Manager, `priya.lund@fathom.test`, the same as READ-11.

**Preconditions:** READ-11 done.

- [ ] `0C48` Select **Remove row** in the ⋯ menu of `Ask about the lamps`.
  - **Expected:**
    - The row is gone.
    - A notification says "Removed Ask about the lamps.", with **Undo**.
  - **Notes:**

- [ ] `0BAA` Select **Undo** in the notification.
  - **Expected:** The row is back, with `Dara Finch` in its **Who** cell.
  - **Notes:**

### READ-13: A View of the Page Is Saved

**Account:** Product Manager, `priya.lund@fathom.test`, the same as READ-12.

**Preconditions:** READ-12 done, with `Fictional follow-ups` open.

- [ ] `9BB3` Open the Views menu, then select **Show Key** under **Hidden**.
  - **Expected:**
    - The table's second column is headed **Key**.
    - It reads a key starting "#ROW-" for `Ask about the lamps`.
  - **Notes:**

- [ ] `EA36` Press Esc.
  - **Expected:** The Views menu closes.
  - **Notes:**

- [ ] `0CFC` Open the Views menu, then select **Save view…**.
  - **Expected:**
    - A dialog titled "Save view" opens, with the cursor in **Name**.
    - Under **Includes**, it reads **Shown** and **Key**.
  - **Notes:**

- [ ] `EB7C` Type `With keys`, and press Enter.
  - **Expected:** The Views menu's button reads **With keys**.
  - **Notes:**

- [ ] `0B8F` Select **Overview** in the left-hand menu, then `Fictional follow-ups` under **Mine**.
  - **Expected:**
    - The Views menu's button reads **With keys**.
    - The table's second column is headed **Key**.
  - **Notes:**

### READ-14: A Column Is Added to the Page

**Account:** Product Manager, `priya.lund@fathom.test`, the same as READ-13.

**Preconditions:** READ-13 done, with `Fictional follow-ups` open.

- [ ] `9E6D` Select **New column**, at the right of the page's heading.
  - **Expected:**
    - A dialog titled "New column" opens.
    - The cursor is in **Name**.
  - **Notes:**

- [ ] `C6F8` Type `Due`.
  - **Expected:** **Name** reads `Due`.
  - **Notes:**

- [ ] `E8EF` Choose **Date** in **Type**.
  - **Expected:** **Type** reads **Date**.
  - **Notes:**

- [ ] `BAEF` Select **Add column**.
  - **Expected:**
    - The dialog closes.
    - The table's last column is headed **Due**, with no dot.
    - **Table** and **Timeline** show just after the page's title.
  - **Notes:**

### READ-15: The Features Are Read on the Board

**Account:** Product Manager, `priya.lund@fathom.test`, the same as READ-14.

**Preconditions:** READ-14 done.

- [ ] `DCC5` Select the **Features** page in the left-hand menu, then **Board**, just after the page's heading.
  - **Expected:** The board shows, with a button reading **Columns: Months** above it.
  - **Notes:**

- [ ] `A4F1` Select **Columns: Months**, then **Fictional Mainline** under **A schedule's cycles**.
  - **Expected:**
    - Under next year's first cycle, such as "Cycle 27.1": the cards `Fictional Tide Tables` and `Fictional Gauge Alerts`.
    - Under its second cycle, such as "Cycle 27.2": the card `Fictional Lamp Schedule`.
  - **Notes:**

- [ ] `3E0A` Select **Table**, just after the page's heading.
  - **Expected:** The table lists the three features.
  - **Notes:**

### READ-16: A Feature's Link Opens It

**Account:** Product Manager, `priya.lund@fathom.test`, the same as READ-15.

**Preconditions:** READ-15 done.

- [ ] `C96B` Select the name of `Fictional Tide Tables`.
  - **Expected:** The side panel is headed `Fictional Tide Tables`, with a key starting "#FEATURE-" under it.
  - **Notes:**

- [ ] `D908` Select the key, then **Copy link**.
  - **Expected:** A notification says "Link copied."
  - **Notes:**

- [ ] `D365` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens.
  - **Notes:**

- [ ] `EF33` Paste the link into the browser's address bar, and press Enter.
  - **Expected:** The **Features** page opens, with the details of `Fictional Tide Tables` beside the table.
  - **Notes:**

### READ-17: The Features Are Exported

**Account:** Product Manager, `priya.lund@fathom.test`, the same as READ-16.

**Preconditions:** READ-16 done.

- [ ] `382D` Select the Export button, drawn as an arrow pointing down, at the right of the page's heading, then **CSV file**.
  - **Expected:** The browser saves a file whose name starts `fathom_features_`, or first opens the Save dialog with that name.
  - **Notes:**

### READ-18: Nobody Else Sees the Page

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from READ-17. The first step signs in as this account.

**Preconditions:** READ-17 done.

- [ ] `B792` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:**
    - Fathom opens on the **Overview**.
    - The top bar's right end shows `Odile Brandt`.
    - Under **Mine** in the left-hand menu, only **New page** shows.
  - **Notes:**

**Afterwards:** Run [Keeping Fathom Safe](acceptance-keeping-fathom-safe-manual-test.md) next, on this installation, signed in as the Engineering Director on the **Overview** page. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
