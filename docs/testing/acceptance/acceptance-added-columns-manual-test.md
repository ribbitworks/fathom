---
title: "Manual Test: Acceptance, Added Columns"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-deciding-the-changes-manual-test.md", "docs/help/projects.md", "docs/help/releases.md", "docs/help/activities.md", "docs/help/keys-and-links.md"]
last_updated: "2026-12-12"
---

# Manual Test: Acceptance, Added Columns

## Scope

Verifies what a team adds to the plan once it is built:

- The Product Manager reads the features on the Board, copies a feature's link and exports the features.
- The Engineering Director approves the additions, and compares the work's effort with what is allocated to it, then reads a person's timeline and goes to a job from the Overview.

## Test Environment

What [People Over Time](acceptance-people-over-time-manual-test.md) left, run straight after it: Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md) made these:

- **Product Manager:** `priya.lund@fathom.test`, shown in Fathom as `Priya Lund`, with the password `fictional priya password`
- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`

## Common Procedures

This test uses [Submit](../manual-test-basics.md#submit). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, the tick box, the side panel, the details button, the ⋯ menu and the Group by menu.

## Test Cases

Run the test cases in order, in about 30 minutes, straight after [People Over Time](acceptance-people-over-time-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Private Pages](acceptance-private-pages-manual-test.md) follows on from the last test case.

### ADDED-01: Columns Are Added to Projects, Customers and Milestones

Covered by [PLAN-05](acceptance-planning-the-work-manual-test.md#plan-05-columns-are-added-to-projects-customers-and-milestones) in Planning the Work.

### ADDED-02: Columns Are Added to Releases and Schedules

Covered by [PLAN-11](acceptance-planning-the-work-manual-test.md#plan-11-columns-are-added-to-releases-and-schedules) in Planning the Work.

### ADDED-03: A Feature Is Estimated

Covered by [PLAN-07](acceptance-planning-the-work-manual-test.md#plan-07-each-feature-is-planned-and-one-is-estimated) in Planning the Work.

### ADDED-04: An Activity Is Added to a Project

Covered by [PLAN-09](acceptance-planning-the-work-manual-test.md#plan-09-an-activity-is-added-to-a-project) in Planning the Work.

### ADDED-05: The Additions Are Submitted

Covered by [PLAN-12](acceptance-planning-the-work-manual-test.md#plan-12-the-plan-is-submitted-and-a-later-change-isnt) in Planning the Work.

### ADDED-06: A Private Page Names People

Covered by [MINE-01](acceptance-private-pages-manual-test.md#mine-01-a-private-page-names-people) in Private Pages.

### ADDED-07: A Removed Row Is Brought Back

Covered by [MINE-03](acceptance-private-pages-manual-test.md#mine-03-a-removed-row-is-brought-back) in Private Pages.

### ADDED-08: The Features Are Read on the Board

**Account:** Product Manager, `priya.lund@fathom.test`.

**Preconditions:** Signed in with this account.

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

### ADDED-09: A Feature's Link Opens It

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-08.

**Preconditions:** ADDED-08 done.

- [ ] `C96B` Select the details button at the right of the **Name** cell of `Fictional Tide Tables`.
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

### ADDED-10: The Features Are Exported

**Account:** Product Manager, `priya.lund@fathom.test`, the same as ADDED-09.

**Preconditions:** ADDED-09 done.

- [ ] `382D` Select the Export button, drawn as an arrow pointing down, at the right of the page's heading, then **CSV file**.
  - **Expected:** The browser saves a file whose name starts `fathom_features_`, or first opens the Save dialog with that name.
  - **Notes:**

### ADDED-11: The Engineering Director Approves the Additions

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from ADDED-10. The first step signs in as this account.

**Preconditions:** ADDED-10 done.

- [ ] `3D5F` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:** The top bar's right end shows `Odile Brandt`.
  - **Notes:**

- [ ] `2F14` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - Twelve rows are shown.
    - Each has **Made by** "Priya Lund as Product Manager".
    - Five have **Type** "Column".
  - **Notes:**

- [ ] `AA9D` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 12 drafts…**.
  - **Notes:**

- [ ] `7E2C` Select **Approve 12 drafts…**.
  - **Expected:** A dialog titled "Approve 12 drafts?" opens.
  - **Notes:**

- [ ] `96D3` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 12 drafts."
    - The table reads "No drafts".
  - **Notes:**

- [ ] `DA0B` Select the **Projects** page in the left-hand menu, then the **Projects** tab.
  - **Expected:** The `Fictional support` cell of `Fictional Lamp Room` reads "40 h", with no dot.
  - **Notes:**

### ADDED-12: Effort Is Compared With What Is Allocated

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as ADDED-11.

**Preconditions:** ADDED-11 done.

- [ ] `59CA` Select the **Capacity** page in the left-hand menu, then the **Allocations** tab.
  - **Expected:** There is a row for each person and a column for each month.
  - **Notes:**

- [ ] `B1BF` Select **Allocated to** in the Group by menu.
  - **Expected:**
    - A heading reads `Fictional Tide Tables`, then "1 person" and "Effort 400 h".
    - **Allocated** and **Remaining** follow, each with its hours.
  - **Notes:**

### ADDED-13: A Person's Timeline Is Read

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as ADDED-12.

**Preconditions:** ADDED-12 done.

- [ ] `B3C7` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** page opens, and `Cleo Marsh` is in the table.
  - **Notes:**

- [ ] `62DA` Select the details button at the right of the **Name** cell of `Cleo Marsh`.
  - **Expected:** The side panel ends in a section headed **Timeline**.
  - **Notes:**

- [ ] `F41E` Select **Show timeline**.
  - **Expected:**
    - The timeline opens under the details, newest first.
    - It names `Ada Quill` as the manager, and `Tide team`.
  - **Notes:**

### ADDED-14: The Overview Leads to Each Job

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as ADDED-13.

**Preconditions:** ADDED-13 done.

- [ ] `9D05` Select the **Overview** page in the left-hand menu.
  - **Expected:**
    - The jobs are grouped under headings, among them **Plan**, **People** and **Capacity**.
    - Each job has a link to its page, and one to **Help**.
  - **Notes:**

- [ ] `1EC8` Select **Org chart** under "Find Someone".
  - **Expected:** The **Org chart** page opens.
  - **Notes:**

**Afterwards:** Run [Private Pages](acceptance-private-pages-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
