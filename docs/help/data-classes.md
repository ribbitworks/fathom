# Data classes

The **Data classes** page shows the class of everything Fathom keeps in one, and lets you change it. You find it under **Administration** in the left-hand menu, if your role may classify data.

## What to Know First

A class decides who sees the data.

- **General** data is seen by everyone whose role opens the page that holds it.
- **Personal** data is people's private and HR details. Only roles given **Personal** see it.
- **Confidential** data is business data not yet announced. Only roles given **Confidential** see it.

Two exports are exceptions:

- **Accounts:** every role that opens **Accounts** sees accounts' names and email addresses, but exporting them asks first and is recorded, as exporting Personal data is.
- **Drafts:** a draft's **What changes** and **Reason** can name any detail it changes, so exporting either counts as every class your role sees: it asks first and is recorded, unless your role sees only General data.

A page or view that needs a class opens only for roles that see that class. So when you change a class, you can change which pages each role has.

Most changes in Fathom are drafts, which wait for someone to approve them before they go live. A change of class isn't: it takes effect straight away, and it has no **Undo**.

So a change of class never shows on the **Drafts** page. It's recorded in the access history, marked as worth checking. See [Access history](access-history.md).

A new list or column that isn't approved yet is different. Its class is part of its draft, so changing it changes the draft. The access history records its class once the draft is approved.

A column on one of your [private pages](private-pages.md) is different too. Only you see it, so changing its class has an **Undo**, and shows in your change history rather than the access history.

## See What Each Class Holds

The page is one table, with a row for each thing that has a class. **Kind** says what each one is:

- A **Built-in detail** is a detail Fathom has from the start, such as **Start date** and **Hiring plan**. **About** lists the pages, views and columns that need it. For **Hiring plan**, **Past managers**, **Future reorganizations**, **Feature team dates**, **Past values**, **Planned values** and **Person discussions**, it also lists what else their class keeps from view, such as planned hires' dates, the reporting lines, teams led and values on a person's timeline, or discussions of people.
- A **Column** is a column added to **People**. **About** says where it shows, and the list it takes its class from, if it has one. You see these if your role sees people.
- A **List** is a list of choices. **About** names every column that uses it, by page, such as **People: Site**, as the **Used by** column on **Lists** does. It's blank when nothing uses the list. You see these if your role sees configuration.

The rows run by kind, then by name. To see each kind under its own heading, choose **Kind** in **Group by**. The search, filters and saved views work as on every table.

To see one row whole, select **Show details** in its ⋯ menu. Its details list what **About** names, one to a line. A column's or list's details end in **Show on People** or **Show on Lists**, which opens it there.

A column that picks from a list takes that list's class. So it has no **Change class…** of its own; you change its list's class instead.

## Change a Class

1. In the row's ⋯ menu, select **Change class…**. It's also under the row's details, and in their ⋯ menu.
1. Choose the class.
1. Select **Change**.

Every page follows the new class straight away. To go back, change the class again.

You can also change a class from a list's panel on the **Lists** page, and from an added column's menu on **People**.

You're done when the row shows the class you chose.

## When Change Class… Is Greyed Out

The menu, or the row's details, say why:

- **This role can't see** a class, under **Change class…**: your role doesn't see the class the data is in now, so it can't move it.

In the dialog, you can't choose a class your role can't see, so data never moves out of sight of the people who keep it. A list that a column on **Features**, **Activities**, or any tab of **Projects** or **Releases** uses stays **General**, since everyone who sees those tables sees their columns. **Start date** or **End date** can't move to a stricter class than a calculated column on **People** that uses it; give that column the class first.

## Marks on the Page

- **A symbol before a class's name** shows the class: an open eye for **General**, an eye with a line through it for **Personal**, and a lock with a keyhole for **Confidential**.
- **The same symbol before a column's or list's name** gives its class, on **People** and **Lists**. Point at it to see the class's name. A **General** column or list has no symbol there.
