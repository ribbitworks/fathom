---
title: "Manual Test: Acceptance, Feature Teams"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-reviewing-the-plan-manual-test.md", "docs/help/setting-up-fathom.md", "docs/product/roles.md"]
last_updated: "2026-12-15"
---

# Manual Test: Acceptance, Feature Teams

## Scope

Verifies that the feature teams are set up as [Setting Up Fathom](../../help/setting-up-fathom.md) describes, once the plan [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md) approved is in place:

- The Workforce Administrator records two feature teams, one with its lead, from six months ago, and submits them.
- The Engineering Director approves them.

## Test Environment

What [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md) left, run straight after it: Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide, signed in as the Project Manager on the **Drafts** page, with no draft waiting.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made these:

- **Workforce Administrator:** `ines.harrow@fathom.test`, shown in Fathom as `Ines Harrow`, with the password `fictional ines password`
- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`

## Common Procedures

This test uses [Submit](../manual-test-basics.md#submit). [Start Again](../manual-test-basics.md#start-again) removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as marks, the Private button, the teams switch, the Feature teams button, the team panel, cards and the tick box. This test adds:

- **Typed dates:** unlike the Basics' dates, this test's steps type dates as digits with no separators, such as `20260501`.
- **Months from today:** the steps name months by where they fall from the current month: **six months ago** is the sixth month before it. The examples after "such as" are for a run in November 2026, such as `20260501` for the first day of six months ago.
- **Date box:** the box labelled **Date** between the **Org chart** heading and the chart, before the left arrow, timeline, right arrow and **Today**.

## Test Cases

Run the test cases in order, in about 15 minutes, straight after [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Staffing the Work](acceptance-staffing-the-work-manual-test.md) follows on from the last test case.

### FTEAM-01: Two Feature Teams Are Recorded From Six Months Ago

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, changed from REVIEW-09 in [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md); the first test case. The first step signs in as this account.

**Preconditions:** [Reviewing the Plan](acceptance-reviewing-the-plan-manual-test.md) run just before.

- [ ] `FF26` Sign out from the account menu, and sign in as the Workforce Administrator, `ines.harrow@fathom.test`, with the password `fictional ines password`.
  - **Expected:** The top bar's right end shows `Ines Harrow`.
  - **Notes:**

- [ ] `F0C5` Select the **Org chart** page in the left-hand menu.
  - **Expected:**
    - The chart opens.
    - The **Date** box shows today.
  - **Notes:**

- [ ] `545D` Choose **Feature teams** in the teams switch.
  - **Expected:** **Feature teams** is chosen in the teams switch.
  - **Notes:**

- [ ] `CCA4` Clear the **Date** box, type the first day of six months ago, such as `20260501`, and press Enter.
  - **Expected:** The **Draft** button is above the chart.
  - **Notes:**

- [ ] `D6C7` Select the Feature teams button.
  - **Expected:**
    - The menu reads "No feature teams yet".
    - Under it is **New feature team**.
  - **Notes:**

- [ ] `8E74` Select **New feature team**.
  - **Expected:**
    - A panel titled **New feature team** opens.
    - A **Details** section has a **Name** row with an empty box, then a **Feature lead** row with a change button.
    - There is no **Members** row.
    - **Cancel** and **Add** are at the foot.
  - **Notes:**

- [ ] `DA42` Type `Tide team` in the **Name** box.
  - **Expected:** The **Name** box holds `Tide team`.
  - **Notes:**

- [ ] `F9E7` Select **Add**.
  - **Expected:**
    - The panel is titled `Tide team`, with a hollow violet dot before it.
    - On the chart, a card named `Tide team` reads "No feature lead".
  - **Notes:**

- [ ] `17A8` Select the Feature teams button, then **New feature team**.
  - **Expected:** A panel titled **New feature team** opens.
  - **Notes:**

- [ ] `E1FB` Type `Harbour team` in the **Name** box.
  - **Expected:** The **Name** box holds `Harbour team`.
  - **Notes:**

- [ ] `CB1E` Select the change button in the **Feature lead** row, type `Dara`, and press Enter.
  - **Expected:** **Feature lead** reads `Dara Finch`.
  - **Notes:**

- [ ] `688D` Select **Add**.
  - **Expected:**
    - The panel is titled `Harbour team`, with a hollow violet dot before it.
    - **Feature lead** reads `Dara Finch`.
  - **Notes:**

### FTEAM-02: Today's Chart Shows the Teams

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as FTEAM-01.

**Preconditions:** FTEAM-01 done. **Org chart** page open, showing six months ago.

- [ ] `E7C3` Select **Today**.
  - **Expected:**
    - The **Date** box shows today.
    - A card named `Tide team` reads "No feature lead".
    - `Harbour team`'s card is `Dara Finch`'s.
  - **Notes:**

### FTEAM-03: The Round Is Submitted

**Account:** Workforce Administrator, `ines.harrow@fathom.test`, the same as FTEAM-02.

**Preconditions:** FTEAM-02 done.

- [ ] `5F11` Run Submit.
  - **Expected:** The Private button, which read **Private (2)**, is gone.
  - **Notes:**

### FTEAM-04: The Engineering Director Signs In for the First Time

Covered by [REVIEW-01](acceptance-reviewing-the-plan-manual-test.md#review-01-the-engineering-director-signs-in-and-rejects-the-release-with-a-reason) in Reviewing the Plan.

### FTEAM-05: The Engineering Director Approves Both Teams

**Account:** Engineering Director, `odile.brandt@fathom.test`, changed from FTEAM-03. The first step signs in as this account.

**Preconditions:** FTEAM-03 done.

- [ ] `80B4` Sign out from the account menu, and sign in as the Engineering Director, `odile.brandt@fathom.test`, with the password `fictional odile password`.
  - **Expected:** The top bar's right end shows `Odile Brandt`.
  - **Notes:**

- [ ] `2D2B` Select the **Drafts** page in the left-hand menu.
  - **Expected:**
    - **To decide** is chosen beside the page's title.
    - Two rows are shown, each with a tick box: `Tide team` and `Harbour team`, each with **Type** "Feature team".
  - **Notes:**

- [ ] `58F3` Tick the tick box before **Record** in the table's header.
  - **Expected:** At the right of the page's heading: **Reject…** and **Approve 2 drafts…**.
  - **Notes:**

- [ ] `29DA` Select **Approve 2 drafts…** at the right of the page's heading.
  - **Expected:** A dialog titled "Approve 2 drafts?" opens.
  - **Notes:**

- [ ] `6BEB` Select **Approve** in the dialog.
  - **Expected:**
    - A notification says "Approved 2 drafts."
    - The table reads "No drafts".
  - **Notes:**

### FTEAM-06: The Engineering Director Reads the People and Teams

Covered by [SETUP-19](acceptance-setting-up-fathom-manual-test.md#setup-19-the-project-manager-reads-the-people-and-reporting-lines) in Setting Up Fathom.

**Afterwards:** Run [Staffing the Work](acceptance-staffing-the-work-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
