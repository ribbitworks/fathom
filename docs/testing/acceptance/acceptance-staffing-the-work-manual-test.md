---
title: "Manual Test: Acceptance, Staffing the Work"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-feature-teams-manual-test.md", "docs/help/working-as-a-feature-lead.md", "docs/help/working-as-an-engineering-manager.md", "docs/help/working-as-an-engineering-director.md", "docs/product/roles.md"]
last_updated: "2026-12-17"
---

# Manual Test: Acceptance, Staffing the Work

## Scope

Verifies that the people who build the plan pick it up once it's approved:

- The Feature Lead signs in for the first time and keeps their team's feature and team current, as [Working as a Feature Lead](../../help/working-as-a-feature-lead.md) describes: the feature's team, a status, an estimate and the feature it depends on, then their team, whose members come from allocations.
- The Engineering Manager signs in for the first time and staffs the work, as [Working as an Engineering Manager](../../help/working-as-an-engineering-manager.md) describes: a team's lead changed, and two features given their team and estimated. The Engineering Manager then checks who is over or under allocated, and allocates someone who isn't to a feature from next month, which puts them on its team once approved.
- The Engineering Director approves both roles' drafts, as [Working as an Engineering Director](../../help/working-as-an-engineering-director.md#approve-chosen-drafts) describes, reads the features they staffed, sees who is on each feature on Capacity's **Features** tab, and compares a feature's effort with what is allocated to it.

Nobody on a new Fathom is allocated to a feature or an activity, so every month from the current one reads **Not allocated** on Capacity's **People** tab until the Engineering Manager allocates someone, and nobody is on a feature team.

## Test Environment

What [Feature Teams](acceptance-feature-teams-manual-test.md) left, run straight after it:

- Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide.
- The Engineering Director signed in, with no draft waiting.
- The password list, open in a plain text editor.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made these:

- **Feature Lead:** `dara.finch@fathom.test`, shown in Fathom as `Dara Finch`, whose first sign-in is in this test, with the new password `fictional dara password`
- **Engineering Manager:** `ada.quill@fathom.test`, shown in Fathom as `Ada Quill`, whose first sign-in is in this test, with the new password `fictional ada password`
- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`

## Common Procedures

This test uses [Change a Generated Password](../manual-test-basics.md#change-a-generated-password) and [Submit](../manual-test-basics.md#submit). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Private button, the teams switch, the Feature teams button, the team panel, the Group by menu and the tabs. This test adds:

- **Next month:** the month after the current one.
- **Depends on cell:** a cell in the **Depends on** column, which the Product Manager added at the right end of the Features table in [Planning the Work](acceptance-planning-the-work-manual-test.md); scroll right to reach it.

## Test Cases

Run the test cases in order, in about 35 minutes, straight after [Feature Teams](acceptance-feature-teams-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Feature Colours](acceptance-feature-colours-manual-test.md) follows on from the last test case.

### STAFF-01: The Feature Lead Signs In for the First Time

Covered by [STAFF-02](#staff-02-the-feature-lead-signs-in-and-keeps-the-teams-feature-current).

### STAFF-02: The Feature Lead Signs In and Keeps the Team's Feature Current

**Account:** Feature Lead, `dara.finch@fathom.test`, changed from FTEAM-05 in [Feature Teams](acceptance-feature-teams-manual-test.md); the first test case. The first step signs out the Engineering Director.

**Preconditions:** [Feature Teams](acceptance-feature-teams-manual-test.md) run just before.

- [ ] `C2C6` Sign out from the account menu.
  - **Expected:** The **Sign in** page shows.
  - **Notes:**

- [ ] `9C4B` Sign in as the Feature Lead, `dara.finch@fathom.test`, with the password beside it in the password list.
  - **Expected:** A page headed **Change password** shows, with no left-hand menu.
  - **Notes:**

- [ ] `91F5` Run Change a Generated Password, with the new password `fictional dara password`.
  - **Expected:**
    - Fathom opens on the **Overview**.
    - The top bar's right end shows `Dara Finch`.
  - **Notes:**

- [ ] `2C5A` Select the **Features** page in the left-hand menu.
  - **Expected:** `Fictional Gauge Alerts` reads "Planned" in **Status**, with no dot, and its **Feature team** cell shows **No feature team** in red.
  - **Notes:**

- [ ] `6B1E` Select the **Feature team** cell of `Fictional Gauge Alerts`, press Enter, and choose `Harbour team`.
  - **Expected:** The cell reads `Harbour team`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `085F` Select the **Status** cell of `Fictional Gauge Alerts`, press Enter, and choose **In progress**.
  - **Expected:**
    - The cell reads "In progress", with a hollow violet dot before it.
    - A Live row under it reads "Planned".
  - **Notes:**

- [ ] `12D0` Select the **Effort** cell of `Fictional Gauge Alerts`, above its Live row, type `40`, and press Enter.
  - **Expected:** The cell reads "40 h", with a hollow violet dot before it.
  - **Notes:**

- [ ] `3F4F` Select the **Depends on** cell of `Fictional Gauge Alerts`, above its Live row, press Enter, type `Tide`, and press Enter.
  - **Expected:** The cell reads `Fictional Tide Tables`, with a hollow violet dot before it.
  - **Notes:**

### STAFF-03: The Feature Lead Reads the Team

**Account:** Feature Lead, `dara.finch@fathom.test`, the same as STAFF-02.

**Preconditions:** STAFF-02 done.

- [ ] `2A15` Select the **Org chart** page in the left-hand menu.
  - **Expected:** The chart opens.
  - **Notes:**

- [ ] `9D0B` Choose **Feature teams** in the teams switch.
  - **Expected:** `Tide team` and `Harbour team` are drawn side by side, `Harbour team` led by `Dara Finch`.
  - **Notes:**

- [ ] `3D3C` Select the Feature teams button, then `Harbour team`.
  - **Expected:**
    - The team panel is titled `Harbour team`.
    - **Feature lead** reads `Dara Finch`.
    - **Members** reads "None", and has no change button.
  - **Notes:**

- [ ] `F0B9` Run Submit.
  - **Expected:** The Private button, which read **Private (1)**, is gone.
  - **Notes:**

### STAFF-04: The Engineering Manager Signs In for the First Time

Covered by [STAFF-06](#staff-06-the-engineering-manager-signs-in-and-changes-a-teams-lead).

### STAFF-05: Someone Is Put on a Feature Team From Next Month

Covered by [STAFF-09](#staff-09-someone-not-allocated-is-allocated-from-a-month).

### STAFF-06: The Engineering Manager Signs In and Changes a Team's Lead

**Account:** Engineering Manager, `ada.quill@fathom.test`, changed from STAFF-03. The first step signs out the Feature Lead.

**Preconditions:** STAFF-03 done.

- [ ] `E4EA` Sign out from the account menu.
  - **Expected:** The **Sign in** page shows.
  - **Notes:**

- [ ] `37B9` Sign in as the Engineering Manager, `ada.quill@fathom.test`, with the password beside it in the password list.
  - **Expected:** A page headed **Change password** shows, with no left-hand menu.
  - **Notes:**

- [ ] `AED9` Run Change a Generated Password, with the new password `fictional ada password`.
  - **Expected:**
    - Fathom opens on the **Overview**.
    - The top bar's right end shows `Ada Quill`.
  - **Notes:**

- [ ] `97AE` Select the **Org chart** page in the left-hand menu.
  - **Expected:** The chart opens.
  - **Notes:**

- [ ] `1E97` Choose **Feature teams** in the teams switch.
  - **Expected:** A card named `Tide team` reads "No feature lead".
  - **Notes:**

- [ ] `6C62` Select the Feature teams button, then `Tide team`.
  - **Expected:** The team panel is titled `Tide team`.
  - **Notes:**

- [ ] `DB6C` Select the change button in the **Feature lead** row, type `Ada`, and press Enter.
  - **Expected:**
    - **Feature lead** reads `Ada Quill`, with a hollow violet dot before it.
    - Under it, a green dot with nothing after it.
  - **Notes:**

### STAFF-07: Two Features Are Given Their Team and Estimated

**Account:** Engineering Manager, `ada.quill@fathom.test`, the same as STAFF-06.

**Preconditions:** STAFF-06 done.

- [ ] `42E9` Select the **Features** page in the left-hand menu.
  - **Expected:**
    - `Fictional Gauge Alerts` reads "In progress" in **Status**, with a yellow dot before it.
    - A Live row under it reads "Planned".
  - **Notes:**

- [ ] `5F2A` Select the **Feature team** cell of `Fictional Tide Tables`, press Enter, and choose `Tide team`.
  - **Expected:** The cell reads `Tide team`, with a hollow violet dot before it.
  - **Notes:**

- [ ] `C3D8` Select the **Feature team** cell of `Fictional Lamp Schedule`, press Enter, and choose `Tide team`.
  - **Expected:**
    - The cell reads `Tide team`, with a hollow violet dot before it.
    - No **Feature team** cell shows **No feature team**, apart from the Live rows'.
  - **Notes:**

- [ ] `B4E7` Select the **Effort** cell of `Fictional Tide Tables`, above its Live row, type `400`, and press Enter.
  - **Expected:** The cell reads "400 h", with a hollow violet dot before it.
  - **Notes:**

- [ ] `EC4D` Select the **Effort** cell of `Fictional Lamp Schedule`, above its Live row, type `80`, and press Enter.
  - **Expected:** The cell reads "80 h", with a hollow violet dot before it.
  - **Notes:**

- [ ] `B422` Run Submit.
  - **Expected:** The Private button, which read **Private (3)**, is gone.
  - **Notes:**

### STAFF-08: Who Is Over or Under Allocated

**Account:** Engineering Manager, `ada.quill@fathom.test`, the same as STAFF-07.

**Preconditions:** STAFF-07 done. **Drafts** page open.

- [ ] `B8D2` Select the **Features** page in the left-hand menu, then read the **Staffed** column.
  - **Expected:** **Staffed** reads "No" for `Fictional Tide Tables` and `Fictional Gauge Alerts`, and is empty for `Fictional Lamp Schedule`.
  - **Notes:**

- [ ] `66A8` Select the **Capacity** page in the left-hand menu, then the **People** tab.
  - **Expected:**
    - **People** is chosen in the page's tabs.
    - There is a row for each person and a column for each month.
  - **Notes:**

- [ ] `E6C3` Select **Feature team** in the Group by menu.
  - **Expected:**
    - The only group is **No feature team**, ending with a total row.
    - No cell lists a feature.
  - **Notes:**

- [ ] `8B4A` Type `Cleo` in the search box, and read the current month's cell in the row of `Cleo Marsh`.
  - **Expected:** The cell's only line reads "Not allocated", in bold red.
  - **Notes:**

### STAFF-09: Someone Not Allocated Is Allocated From a Month

**Account:** Engineering Manager, `ada.quill@fathom.test`, the same as STAFF-08.

**Preconditions:** STAFF-08 done. **Capacity** page open on the **People** tab, grouped by **Feature team**, with `Cleo` in the search box.

- [ ] `FF8A` Select the cell for next month in the row of `Cleo Marsh`, and press Enter.
  - **Expected:** A panel opens over the cell, titled `Cleo Marsh` and next month, such as "Cleo Marsh, Dec 2026", with only an empty line, the cursor in it.
  - **Notes:**

- [ ] `241A` Type `Tide Tables`, and press Enter.
  - **Expected:** `Fictional Tide Tables` is added as the panel's line, at **100%**.
  - **Notes:**

- [ ] `27E1` Press Enter.
  - **Expected:**
    - The panel closes.
    - In the row of `Cleo Marsh`, from next month on, each cell reads `Fictional Tide Tables` after a hollow violet dot, with "100%" at its right.
    - The current month's cell still reads "Not allocated".
    - A light green Live row is under that row.
  - **Notes:**

- [ ] `7E21` Run Submit.
  - **Expected:** The Private button, which read **Private (1)**, is gone.
  - **Notes:**

### STAFF-10: The People Are Counted by Site

Covered by [CHANGE-14](acceptance-changing-the-team-over-time-manual-test.md#change-14-the-people-are-counted-by-site) in Changing the Team Over Time.

### STAFF-11: The Engineering Director Approves the Staffing

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from STAFF-09. The first step signs in as this account.

**Preconditions:** STAFF-09 done.

- [ ] `1F8D` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:** The top bar's right end shows `Odile Brandt`.
  - **Notes:**

- [ ] `6664` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Five rows are shown, each with a tick box:
      - `Fictional Gauge Alerts`, with **Type** "Feature" and **Made by** "Dara Finch as Feature Lead"
      - `Fictional Lamp Schedule` and `Fictional Tide Tables`, each with **Type** "Feature" and **Made by** "Ada Quill as Engineering Manager"
      - `Tide team`, with **Type** "Feature team" and **Made by** "Ada Quill as Engineering Manager"
      - "Cleo Marsh on Fictional Tide Tables", with **Type** "Allocation" and **Made by** "Ada Quill as Engineering Manager"
  - **Notes:**

- [ ] `DED9` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 5 drafts…**.
  - **Notes:**

- [ ] `ED09` Select **Approve 5 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 5 drafts?" opens.
  - **Notes:**

- [ ] `A734` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 5 drafts."
    - The table reads "No drafts".
  - **Notes:**

- [ ] `FAAD` Select the **Features** page in the left-hand menu.
  - **Expected:**
    - No row has a dot.
    - `Fictional Gauge Alerts` reads "In progress" and "40 h"; `Fictional Lamp Schedule` reads "80 h".
    - **Staffed** reads "Yes" for `Fictional Tide Tables` and "No" for `Fictional Gauge Alerts`.
  - **Notes:**

### STAFF-12: Effort Is Compared With What Is Allocated, and Who Is on Each Feature

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as STAFF-11.

**Preconditions:** STAFF-11 done.

- [ ] `59CA` Select the **Capacity** page in the left-hand menu, then the **People** tab.
  - **Expected:** There is a row for each person and a column for each month.
  - **Notes:**

- [ ] `B1BF` Select **Allocated to** in the Group by menu.
  - **Expected:**
    - A heading reads `Fictional Tide Tables`, then "1 person" and "Effort 400 h".
    - **Allocated** and **Remaining** follow, each with its hours.
  - **Notes:**

- [ ] `CED9` Select the **Features** tab.
  - **Expected:**
    - **Features** is chosen in the page's tabs.
    - The Group by menu's button reads **Group by**.
  - **Notes:**

- [ ] `A6AA` Select **Feature team** in the Group by menu.
  - **Expected:**
    - The button reads **Group by: Feature team**.
    - The `Tide team` heading reads its count of features, such as "2 features", then "Lead Ada Quill" and a count of people.
    - In the `Fictional Tide Tables` row, each month from next month lists `Cleo Marsh` at "100%".
    - The current month's cell lists nobody.
  - **Notes:**

**Afterwards:** Run [Feature Colours](acceptance-feature-colours-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
