---
title: "Manual Test: Data Classes"
category: "How-To"
audience: "Contributors"
applies_to: ["apps/web/src/**", "apps/server/src/data/**", "packages/shared/src/**"]
dependencies: ["docs/standards/testing.md", "docs/design/development-setup.md", "docs/design/visual-design.md", "docs/design/pages/administration.md"]
last_updated: "2026-12-04"
---

# Manual Test: Data Classes

## Scope

Verifies what only a person can judge of changing the class of data:

- The Data classes page's table, its grouping, each item's menu and its details.
- The dialog that changes a class.
- The symbol marking a classified column or list.
- How a change of class changes what another role sees.
- How changing the class of a column drafted to be added changes its draft.

Changing a list's class from its panel is in [Lists](lists-manual-test.md) LIST-07.

## Test Environment

As [Manual Test Basics](manual-test-basics.md#test-environment) sets out.

## Test Accounts

As [Manual Test Basics](manual-test-basics.md#test-accounts) sets out, this test uses:

- **Engineering Director:** `engineering.director@fathom.test`, who may Classify data and sees Personal and Confidential data
- **Engineering Manager:** `engineering.manager@fathom.test`, who sees Personal and Confidential data but may not Classify data
- **Feature Lead:** `feature.lead@fathom.test`, who sees neither Personal nor Confidential data

## Common Procedures

This test uses [Start Fathom](manual-test-basics.md#start-fathom) and [Reset the Database](manual-test-basics.md#reset-the-database).

## Terms

[Manual Test Basics](manual-test-basics.md#terms) defines the terms every test uses, such as the column menu.

## Test Cases

Run the test cases in order. Start with Start Fathom, then Reset the Database. Record each step's result as [Manual Test Basics](manual-test-basics.md#recording-results) sets out.

### CLASS-01: The Data Classes Page Shows the Class of Everything

**Account:** Engineering Director, `engineering.director@fathom.test`; the first test case. Step `CA89` signs in as another account.

**Preconditions:** Signed in with this account.

- [ ] `DB3B` Select **Data classes** under **Administration** in the left-hand menu.
  - **Expected:**
    - One table follows the heading, with the columns **Name**, **Kind**, **Class** and **About**
    - "30 items" is at the right of the buttons above the table
    - The rows whose **Kind** is **Built-in detail** come first, then those of **Column**, then those of **List**, each in order of **Name**
    - Each row ends with a **⋯**, and no row has a **Change class…** button
  - **Notes:**

- [ ] `753A` Look at the rows whose **Kind** is **Built-in detail**.
  - **Expected:**
    - It lists **Start date**, **End date**, **Past managers**, **Feature team dates**, **Future reorganizations**, **Past values**, **Planned values**, **Hiring plan** and **Person discussions**
    - **Start date**'s class is an eye with a line through it, then **Personal**
    - **Start date**'s **About** starts "These need it: People on other dates"
    - **Hiring plan**'s class is a lock with a keyhole, then **Confidential**
    - The three class names in **Class** start at the same place
    - **Hiring plan**'s **About** reads "These need it: Planned hires' target dates, drafts and history."
  - **Notes:**

- [ ] `A726` Look at the rows whose **Kind** is **Column**.
  - **Expected:**
    - It lists People's added columns, such as **Site**
    - Each column's class is an open eye, then **General**, except those of **Work pattern**, **Compensation band** and **Performance rating**
    - **Work pattern**'s class is an eye with a line through it, then **Personal**
    - **Compensation band**'s class is a lock with a keyhole, then **Confidential**
    - **Performance rating**'s class is a lock with a keyhole, then **Confidential**
    - **Site**'s **About** reads "People shows it. It takes its list's class, Sites."
  - **Notes:**

- [ ] `5E1C` Select the **⋯** at the end of **Site**'s row.
  - **Expected:** A menu opens with **Show details** and **Copy link**, and no **Change class…**.
  - **Notes:**

- [ ] `9F27` Press Esc.
  - **Expected:** The menu closes.
  - **Notes:**

- [ ] `2A27` Look at the rows whose **Kind** is **List**.
  - **Expected:**
    - They are the lists, such as 'Sites'
    - The **About** of 'Sites' reads "People: Site"
    - The **About** of 'Feature priorities' reads "Features: Priority"
    - The **About** of 'Languages' is blank
    - The class of 'Work patterns' is an eye with a line through it, then **Personal**
    - The class of 'Compensation bands' is a lock with a keyhole, then **Confidential**
    - The class of 'Performance ratings' is a lock with a keyhole, then **Confidential**
    - The **About** of 'Compensation bands' reads "People: Compensation band"
  - **Notes:**

- [ ] `B6E3` Choose **Kind** in **Group by**.
  - **Expected:**
    - The button reads **Group by: Kind**
    - Headings split the table, from top to bottom: **Built-in details** with 9, **Columns** with 6, and **Lists** with 15
  - **Notes:**

- [ ] `4C8D` Choose **Clear grouping** in **Group by: Kind**.
  - **Expected:** The headings are gone, and the button reads **Group by**.
  - **Notes:**

- [ ] `CA89` Sign out, and sign in as the Engineering Manager, `engineering.manager@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Manager".
  - **Notes:**

- [ ] `7EC0` Look at the left-hand menu.
  - **Expected:** There is no **Data classes** item.
  - **Notes:**

### CLASS-02: Changing a Detail's Class Changes What Another Role Sees

**Account:** Engineering Manager, `engineering.manager@fathom.test`, the same as the account CLASS-01 ended with. Steps `2401`, `035D` and `605E` sign in as other accounts.

**Preconditions:** Signed in with this account.

- [ ] `2401` Sign out, and sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:** The top bar's right end reads "Feature Lead".
  - **Notes:**

- [ ] `25D8` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** table shows.
  - **Notes:**

- [ ] `A892` Read the column headers.
  - **Expected:**
    - There is no **Start** column.
    - There is no **End** column.
  - **Notes:**

- [ ] `035D` Sign out, and sign in as the Engineering Director, `engineering.director@fathom.test`.
  - **Expected:** The top bar's right end reads "Engineering Director".
  - **Notes:**

- [ ] `C38C` Select **Data classes** under **Administration** in the left-hand menu.
  - **Expected:** The table shows, with no headings in it.
  - **Notes:**

- [ ] `6D1E` Select **Start date** in the **Name** column.
  - **Expected:** A focus ring shows around that cell.
  - **Notes:**

- [ ] `C47A` Press Shift+F10.
  - **Expected:** A menu opens beside the cell, with **Show details**, then **Change class…**.
  - **Notes:**

- [ ] `0B9F` Press Down arrow until **Change class…** is highlighted, then press Enter.
  - **Expected:**
    - A dialog titled "Change the class of Start date" opens
    - **Personal** is chosen
    - **General**, **Personal** and **Confidential** are listed, with no line under any of them
  - **Notes:**

- [ ] `E58B` Press Esc.
  - **Expected:**
    - The dialog closes
    - A focus ring shows around **Start date** in the **Name** column
    - The class is still **Personal**
  - **Notes:**

- [ ] `7A3C` Select **Change class…** in the **⋯** menu at the end of **Start date**'s row.
  - **Expected:**
    - The dialog opens again
    - **Personal** is chosen
  - **Notes:**

- [ ] `DDCB` Select **General**.
  - **Expected:** **General** is chosen.
  - **Notes:**

- [ ] `C2A4` Select **Change**.
  - **Expected:**
    - The dialog closes
    - No notification shows
    - The Publish button doesn't appear
    - **Start date**'s class is an open eye, then **General**
  - **Notes:**

- [ ] `54A3` Select **Change class…** in the **⋯** menu at the end of **End date**'s row.
  - **Expected:**
    - A dialog titled "Change the class of End date" opens
    - **Personal** is chosen
  - **Notes:**

- [ ] `2466` Select **General**.
  - **Expected:** **General** is chosen.
  - **Notes:**

- [ ] `4155` Select **Change**.
  - **Expected:**
    - The dialog closes
    - **End date**'s class is an open eye, then **General**
  - **Notes:**

- [ ] `8F30` Select the **Access history** page in the left-hand menu.
  - **Expected:** The newest entry starts "Engineering Director (`engineering.director@fathom.test`) changed End date's class", and ends with a **Worth checking** box.
  - **Notes:**

- [ ] `605E` Sign out, and sign in as the Feature Lead, `feature.lead@fathom.test`.
  - **Expected:** The top bar's right end reads "Feature Lead".
  - **Notes:**

- [ ] `3577` Select the **People** page in the left-hand menu.
  - **Expected:** The **People** table shows.
  - **Notes:**

- [ ] `C812` Read the column headers.
  - **Expected:** **Start** and **End** columns are shown.
  - **Notes:**

### CLASS-03: Changing a Column's Class Marks Its Heading

**Account:** Engineering Director, `engineering.director@fathom.test`, changed from CLASS-02.

**Preconditions:** Signed in with this account. **People** page open from the left-hand menu.

- [ ] `8AC9` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**

- [ ] `668B` Type `Portfolio` in **Name**.
  - **Expected:** **Name** reads `Portfolio`.
  - **Notes:**

- [ ] `394F` Choose **Web link** in **Type**.
  - **Expected:**
    - **Class** is shown
    - **General** is chosen
  - **Notes:**

- [ ] `DC8C` Select **Add column**.
  - **Expected:**
    - The dialog closes
    - A **Portfolio** column is at the right end of the table
    - A hollow yellow dot is before its name
  - **Notes:**

- [ ] `71F0` Select the Publish button.
  - **Expected:** A notification says "Published 1 change."
  - **Notes:**

- [ ] `525B` Open the **Portfolio** column menu, and select **Approve…**.
  - **Expected:**
    - A dialog opens
    - It has an **Approve** button
  - **Notes:**

- [ ] `4ED3` Select **Approve**.
  - **Expected:** A notification says "Approved 1 draft."
  - **Notes:**

- [ ] `F2C4` Open the **Portfolio** column menu, and select **Change class…**.
  - **Expected:**
    - A dialog titled "Change the class of Portfolio" opens
    - **General** is chosen
  - **Notes:**

- [ ] `A291` Select **Personal**.
  - **Expected:** **Personal** is chosen.
  - **Notes:**

- [ ] `58D9` Select **Change**.
  - **Expected:**
    - The dialog closes
    - An eye with a line through it is before **Portfolio** in its heading
    - The eye is centred on the heading's text
  - **Notes:**

- [ ] `9C4E` Point at the eye before **Portfolio**.
  - **Expected:** A tip reads "Personal".
  - **Notes:**

- [ ] `EAD1` Open the column menu of **Site**.
  - **Expected:**
    - **Change class…** is greyed out
    - "This column takes its list's class" is under it
  - **Notes:**

- [ ] `D938` Select the **Data classes** page in the left-hand menu.
  - **Expected:** In **Portfolio**'s row, **Kind** reads **Column**, and its class is an eye with a line through it, then **Personal**.
  - **Notes:**

**Afterwards:** Run Reset the Database.

### CLASS-04: Changing the Class of a Column Drafted to Be Added Changes Its Draft

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as the account CLASS-03 ended with.

**Preconditions:** CLASS-03 done, so the database is as Reset the Database leaves it. Signed in with this account. **People** page open from the left-hand menu.

- [ ] `78BA` Select **New column**.
  - **Expected:** The **New column** dialog opens.
  - **Notes:**

- [ ] `680B` Type `Portfolio` in **Name**.
  - **Expected:** **Name** reads `Portfolio`.
  - **Notes:**

- [ ] `B762` Choose **Web link** in **Type**.
  - **Expected:**
    - **Class** is shown
    - **General** is chosen
  - **Notes:**

- [ ] `118A` Select **Add column**.
  - **Expected:**
    - The dialog closes
    - A **Portfolio** column is at the right end of the table
    - A hollow yellow dot is before its name, with no class symbol
  - **Notes:**

- [ ] `924D` Open the **Portfolio** column menu, and select **Change class…**.
  - **Expected:**
    - A dialog titled "Change the class of Portfolio" opens
    - **General** is chosen
  - **Notes:**

- [ ] `78AF` Select **Confidential**.
  - **Expected:** **Confidential** is chosen.
  - **Notes:**

- [ ] `A21F` Select **Change**.
  - **Expected:**
    - The dialog closes
    - The hollow yellow dot, then a lock with a keyhole, are before **Portfolio** in its heading
  - **Notes:**

- [ ] `2D81` Select the **Drafts** page in the left-hand menu.
  - **Expected:** The **Drafts** page opens, with **To decide** chosen.
  - **Notes:**

- [ ] `4AD8` Select **Not published** beside the page's title.
  - **Expected:**
    - A row's **Record** reads `Portfolio`, after a hollow yellow dot
    - Its **Change** reads "Added", and its **Type** "Column"
    - Its **What changes** gives **Class** as "Confidential"
  - **Notes:**

**Afterwards:** Run Reset the Database.

### CLASS-05: An Item's Details Show Its Class and What Uses It

**Account:** Engineering Director, `engineering.director@fathom.test`, the same as the account CLASS-04 ended with.

**Preconditions:** CLASS-04 done, so the database is as Reset the Database leaves it. Signed in with this account. **Data classes** page open from the left-hand menu, with no headings in the table.

- [ ] `8E21` Select **Show details** in the **⋯** menu at the end of the row of 'Compensation bands'.
  - **Expected:**
    - A side panel titled **Compensation bands** opens beside the table
    - A key starting #LIST- is under the title
    - Under **Details**, from top to bottom: **Name** reads 'Compensation bands', **Kind** reads **List**, **Class** reads a lock with a keyhole, then **Confidential**, and **About** reads "People: Compensation band"
    - Under them, a **Change class…** button, then a link reading **Show on Lists**
  - **Notes:**

- [ ] `FAF9` Select **Show on Lists** in the side panel.
  - **Expected:**
    - The **Lists** page opens
    - The side panel of 'Compensation bands' is open beside its table
  - **Notes:**

- [ ] `3F03` Press the browser's Back button.
  - **Expected:** The **Data classes** page shows again, with the side panel of 'Compensation bands' open.
  - **Notes:**

- [ ] `F05B` Select the details button at the right of the **Name** cell of **Start date**.
  - **Expected:**
    - The side panel shows **Start date**, with no key under its title
    - **About** lists each page and view that needs it, one to a line, starting "People on other dates"
    - No **Show on** link is under it
  - **Notes:**

- [ ] `61C9` Select the **⋯** at the top of the side panel.
  - **Expected:** A menu opens with **Change class…** alone.
  - **Notes:**

- [ ] `B30D` Press Esc.
  - **Expected:** The menu closes, and the side panel stays open.
  - **Notes:**

- [ ] `7E52` Press Esc.
  - **Expected:**
    - The side panel closes
    - A focus ring shows around **Start date** in the **Name** column
  - **Notes:**
