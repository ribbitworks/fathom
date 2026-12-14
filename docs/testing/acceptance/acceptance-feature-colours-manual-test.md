---
title: "Manual Test: Acceptance, Feature Colours"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/**"]
dependencies: ["docs/standards/testing.md", "docs/testing/manual-test-basics.md", "docs/testing/acceptance/acceptance-staffing-the-work-manual-test.md", "docs/help/features.md", "docs/help/activities.md", "docs/help/org-chart.md"]
last_updated: "2026-12-14"
---

# Manual Test: Acceptance, Feature Colours

## Scope

Verifies that features and activities are shown in a colour, their own or their feature team's:

- The Engineering Director gives `Tide team` a colour, and its features take it.
- One of them, and the activity, get a colour of their own.
- Each colour shows as a square before the record's name, and is named in its details.
- **New feature** and **New activity** show the colour a new record takes, and **New feature** names its team's.

## Test Environment

What [Staffing the Work](acceptance-staffing-the-work-manual-test.md) left, run straight after it: Fathom running on its installation, at `https://localhost:10443`, in a browser window at least 1,440 pixels wide, signed in as the Engineering Director, with no draft waiting.

## Test Accounts

[Installing Fathom](acceptance-installing-fathom-manual-test.md#test-accounts) made this:

- **Engineering Director:** `odile.brandt@fathom.test`, shown in Fathom as `Odile Brandt`, with the password `fictional odile password`

## Common Procedures

This test uses [Start Again](../manual-test-basics.md#start-again), which removes the installation, for a fresh run from [Installing Fathom](acceptance-installing-fathom-manual-test.md).

## Terms

[Manual Test Basics](../manual-test-basics.md#terms) defines the terms every test uses, such as the details button, the side panel, the change button, the teams switch, the Feature teams button and the team panel. This test adds:

- **Square:** the small square of colour before a record's name, in its table row and in its side panel's title.
- **The ten colours:** Indigo, Violet, Grape, Pink, Red, Orange, Yellow, Lime, Green and Teal, in that order, each after its square.

## Test Cases

Run the test cases in order, in about 20 minutes, straight after [Staffing the Work](acceptance-staffing-the-work-manual-test.md). Check each step whose expected result you see, and write anything else under its notes. [Changing the Team Over Time](acceptance-changing-the-team-over-time-manual-test.md) follows on from the last test case.

### COLOUR-01: The Tide Team Gets a Colour

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as STAFF-12 in [Staffing the Work](acceptance-staffing-the-work-manual-test.md); the first test case.

**Preconditions:** [Staffing the Work](acceptance-staffing-the-work-manual-test.md) run just before.

- [ ] `7918` Select the **Org chart** page in the left-hand menu.
  - **Expected:** The chart opens.
  - **Notes:**

- [ ] `E4F6` Choose **Feature teams** in the teams switch.
  - **Expected:** **Feature teams** is chosen in the teams switch.
  - **Notes:**

- [ ] `29F4` Select the **Feature teams** button.
  - **Expected:** The menu lists `Harbour team` and `Tide team`, then **New feature team**.
  - **Notes:**

- [ ] `A015` Choose `Tide team`.
  - **Expected:**
    - The team panel opens, titled `Tide team`.
    - Its **Colour** reads "None".
  - **Notes:**

- [ ] `3129` Select the change button in the **Colour** row.
  - **Expected:** A menu headed "Colour of Tide team" lists the ten colours, then **No colour**, ticked.
  - **Notes:**

- [ ] `C8C5` Choose **Teal**.
  - **Expected:**
    - **Colour** reads "Teal" after a teal square.
    - A notification says "Tide team now has the colour Teal.", with **Undo**.
  - **Notes:**

### COLOUR-02: The Team's Features Take Its Colour

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as COLOUR-01.

**Preconditions:** COLOUR-01 done.

- [ ] `043A` Select the **Features** page in the left-hand menu.
  - **Expected:**
    - `Fictional Tide Tables` and `Fictional Lamp Schedule` each have a teal square before their names.
    - `Fictional Gauge Alerts`, of `Harbour team`, has no square.
    - The three names start in line.
  - **Notes:**

- [ ] `3F3E` Select the details button at the right of the **Name** cell of `Fictional Lamp Schedule`.
  - **Expected:**
    - The side panel's title has a teal square before `Fictional Lamp Schedule`.
    - **Feature team** reads `Tide team`.
    - **Colour** reads "Teal" after a teal square.
  - **Notes:**

- [ ] `6A0F` Select the change button in the **Colour** row.
  - **Expected:** A menu headed "Colour of Fictional Lamp Schedule" lists the ten colours, then, under a **Feature team** heading, **Teal**, ticked.
  - **Notes:**

- [ ] `4FDC` Choose **Orange** among the ten colours.
  - **Expected:**
    - **Colour** reads "Orange" after an orange square.
    - The title's square is orange.
    - A notification says "Fictional Lamp Schedule now has the colour Orange.", with **Undo**.
    - In the table, `Fictional Lamp Schedule` has an orange square.
    - `Fictional Tide Tables` still has a teal square.
  - **Notes:**

### COLOUR-03: The Activity Gets a Colour of Its Own

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as COLOUR-02.

**Preconditions:** COLOUR-02 done.

- [ ] `C0B8` Select the **Activities** page in the left-hand menu.
  - **Expected:** `Fictional keeper briefing` has no square.
  - **Notes:**

- [ ] `F4D5` Select the details button at the right of the **Name** cell of `Fictional keeper briefing`.
  - **Expected:**
    - **Feature team** reads "No feature team".
    - **Colour** reads "None".
  - **Notes:**

- [ ] `200D` Select the change button in the **Colour** row.
  - **Expected:**
    - A menu headed "Colour of Fictional keeper briefing" lists the ten colours, then a line, then **No colour**, ticked.
    - There is no **Feature team** heading.
  - **Notes:**

- [ ] `66ED` Choose **Indigo**.
  - **Expected:**
    - **Colour** reads "Indigo" after an indigo square.
    - The title has an indigo square.
    - A notification says "Fictional keeper briefing now has the colour Indigo.", with **Undo**.
    - In the table, `Fictional keeper briefing` has an indigo square.
  - **Notes:**

### COLOUR-04: New Feature and New Activity Show the Colour They Take

**Account:** Engineering Director, `odile.brandt@fathom.test`, the same as COLOUR-03.

**Preconditions:** COLOUR-03 done.

- [ ] `265C` Select the **Features** page in the left-hand menu.
  - **Expected:** The table lists the three features.
  - **Notes:**

- [ ] `B585` Select **New feature**.
  - **Expected:**
    - The **New feature** form opens beside the table.
    - **Feature team** reads "No feature team".
    - **Colour** reads "None".
  - **Notes:**

- [ ] `3486` Select the change button in the **Feature team** row, and choose `Tide team`.
  - **Expected:**
    - **Feature team** reads `Tide team`.
    - **Colour** reads "Teal" after a teal square.
  - **Notes:**

- [ ] `713F` Select **Cancel**.
  - **Expected:** A dialog asks "Discard the new feature?", with **Discard** and **Keep adding**.
  - **Notes:**

- [ ] `B288` Select **Discard**.
  - **Expected:**
    - The form closes.
    - The table still lists the three features.
  - **Notes:**

- [ ] `BB4B` Select the **Activities** page in the left-hand menu.
  - **Expected:** The table lists `Fictional keeper briefing` alone.
  - **Notes:**

- [ ] `621A` Select **New activity**.
  - **Expected:**
    - The **New activity** form opens beside the table.
    - **Feature team** reads "No feature team".
    - **Colour** reads "None".
  - **Notes:**

- [ ] `684E` Select **Cancel**.
  - **Expected:**
    - The form closes.
    - The table still lists `Fictional keeper briefing` alone.
  - **Notes:**

**Afterwards:** Run [Changing the Team Over Time](acceptance-changing-the-team-over-time-manual-test.md) next, on this installation. To stop here instead, run [Start Again](../manual-test-basics.md#start-again).
