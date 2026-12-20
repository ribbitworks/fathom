---
title: "Administration Pages"
category: "Design"
audience: "Contributors"
applies_to: ["apps/web/src/**"]
dependencies: ["docs/design/visual-design.md", "docs/standards/ui-conventions.md"]
last_updated: "2026-12-20"
---

# Fathom: Administration Pages

The Administration pages hold accounts, roles, data classes, lists, the planning settings and the application settings. They sit in the sidebar's Administration section in that order, each shown only to a role allowed to open it.

[Accounts help](../../help/accounts.md), [Roles help](../../help/roles.md), [Data classes help](../../help/data-classes.md), [Lists help](../../help/lists.md), [Planning settings help](../../help/planning-settings.md) and [Application settings help](../../help/settings.md) describe them for the people who use them. [Visual Design](../visual-design.md) covers what every page shares.

## Accounts

- **Table:** The shared table, read only: Name, Email address, Roles (the default first), Status and Created. Created gives it Table | Timeline beside the title ([A table's timeline](../../standards/ui-conventions/dates-timelines-and-boards.md#timelines)).
  - Status is filtered as any choice column is, rather than chosen in the Views menu.
- **New account:** Shown only to those who may edit administration.
- **Export:** As [Exporting](../../standards/ui-conventions/tables.md#exporting) sets out. Name and Email address are Personal, since they say who holds an account, so exporting asks first and is recorded in the access history. It is never refused for their class: everyone who sees accounts sees them.
- **The user's own row:** A grey "This account" box after the name.
- **An account's menu:** Its row's ⋯ and right-click menu offer Show details and Copy link to everyone who sees accounts, then, only for those who may edit administration, **Edit…**, **Reset password…** (not on the user's own account) and **Deactivate…** or **Reactivate…**. Deactivate… is turned off with why under it where the server would refuse it.
- **Details:** A [side panel](../../standards/ui-conventions/pages-and-panels.md#details-panels), read only, drawn as Roles' and Data classes' are: the account's key under its name, with "This account" after the user's own, and Details, the table's columns. Its ⋯ holds the row's menu less Show details, and the same actions show as buttons at its foot, as [Buttons at its foot](../../standards/ui-conventions/pages-and-panels.md#details-panels) sets out. Once a dialog closes, focus goes back to where it opened: the row's Name cell, the panel's ⋯ or the button.
- **Edit dialog:** Every role is a tick box with its description. Once several are ticked, radio buttons choose the default.
- **A name taken:** A name another account has, deactivated or not and whatever its letter case, is refused under Name, with focus in it, in the New account, Edit and Change name dialogs alike. An email address another account has is refused the same way, under Email address.
- **Focus on a refusal:** New account opens with focus in Name. A refused Create account or Save puts focus on the first refused field in the dialog's order, or on the first role that can be ticked when none is.
- **Refused changes:** Turned off, with a dimmed line saying why, such as removing the last role able to manage accounts, or deactivating the last account able to: "No other account can manage accounts." Under a role's tick box, the line takes the place of the role's description, so it reads as why the box is greyed.
- **New accounts:** They start on Team Member, and no password is asked.
- **Leaving a role or account dialog:** With anything changed, Cancel, Esc, the × or a click outside asks first, such as Discard the new role? with Keep adding, as [Leaving Unsaved Work](../../standards/ui-conventions/entering-and-saving.md#leaving-unsaved-work) sets out.
- **Generated passwords:** Shown once after creating or resetting, hidden behind an eye button as on the [sign-in page](sign-in.md), with **Copy**. Until it's copied, closing the dialog any way but **Done** asks first, as [Leaving Unsaved Work](../../standards/ui-conventions/entering-and-saving.md#leaving-unsaved-work) sets out.

## Roles

- **Table:** The shared table, read only: Role, Description and Accounts, how many active accounts hold the role, with Key hidden at first after Role. Names aren't bold. A description is cut to one line, whole in its tip and in the details.
  - **The bar:** Search, Views and Metrics, with no Group by, since no column is worth grouping by. Metrics counts roles only: Accounts offers no sum, since an account holding several roles would be counted for each.
- **Export:** As [Exporting](../../standards/ui-conventions/tables.md#exporting) sets out. Roles hold only General data, so nothing asks first.
- **A role's menu:** Its row's ⋯ offers Show details and Copy link, then **Edit…** and **Copy…** to those who may edit roles, or **View…** to those who can't. Superuser and Plan Viewer, in the seed data alone, have the same menu as every role. No role is removed.
- **Details:** A [side panel](../../standards/ui-conventions/pages-and-panels.md#details-panels), read only, with the role's key under its name: Details (the table's columns), Held by (the active accounts holding the role, each opening its details on Accounts) and Grants (the grid, whole, keeping its four columns on a phone), with an **Edit…** button under the grid for those who may edit roles, opening the role's Edit dialog, as an account's details offer theirs. Its ⋯ holds the row's menu less Show details. A role's link opens it.
- **View dialog:** **View…** opens the grid read only beside its summary, with **Close**.
- **New role:** The page's main action, only for those who may edit roles, which [Edit Administration](../../product/roles.md#safeguards-for-administrators) grants.
- **Descriptions:** Shown under the role's name wherever a role is chosen.
- **A name taken:** A name another role has is refused under Name, with focus in it, in the New role and Edit dialogs; a refused Create role or Save puts focus on the first refused field in the dialog's order.
- **Grid:** View, Approve and Edit columns over the areas, then General, Personal and Confidential under a Data classification heading, without Approve boxes. No lines under it explain greyed ticks.
  - **Classify data**, **Approve own drafts** and **Make private pages** are boxes of their own below.
  - A tick that comes with another is greyed; a box that needs another is unticked and greyed until that one is ticked.
  - The role that alone gives an active account Edit Administration has that box ticked and greyed.
- **Summary:** Beside the grid, under Sees, Doesn't see, Can and Cannot, plain English says what the role sees, what it misses and what its holders can do. Pages it doesn't reach are under Doesn't see.
  - A missed view names what it needs, such as "Org chart on other dates: needs Personal", never the details in a class, which each organization decides.
  - Each permission says what it allows and what a role without it can't do, such as "Cannot change allocations".
  - The lines come from the same list the pages use to decide what they show, so they can't drift apart.
  - Lines gained since the dialog opened are bold teal; lines lost stay, struck through in red.
- **Reset:** Puts the boxes back as the dialog opened them.
- **Saving:** A change to a role held by accounts first lists what each account gains and loses; Cancel there returns to the grid. Starting roles also get **Restore template**.
- **Description:** Never emptied when what the role grants changes.

## Data Classes

- **Place:** After Roles, for a role that may Classify data.
- **Table:** The shared table, read only, with saved views, as [Tables](../../standards/ui-conventions/tables.md#tables) sets out: one row for each built-in detail, each column added to People and each list, with Name, Kind (Built-in detail, Column or List), Class and About, and Key hidden at first after Name. Rows run by Kind, then Name. A role that doesn't read people has no Column rows, and one that doesn't read configuration no List rows. Columns and lists show as approved: one only drafted to be added or removed has no row, and one drafted to be renamed shows its approved name, in About too.
  - **The bar:** Search, Group by, Views and Metrics. Group by offers Kind, whose headings read Built-in details, Columns and Lists.
  - **Class:** As [A class's mark](../../standards/ui-conventions/drafts-and-values.md#access) sets out.
  - **About:** Cut to one line, whole in its tip and the details. A built-in detail's names the pages, views and columns that need it, such as "Planned hires' target dates, drafts and history need this class."; a column's says People shows this column, and the list it takes its class from, if any, such as "People shows this column, with the class of the Sites list."; a list's names every column that uses it, on any table, as the Lists page's Used by does, such as "People: Site", and is blank when nothing uses it.
- **Export:** As [Exporting](../../standards/ui-conventions/tables.md#exporting) sets out. What holds each class is configuration, General whatever the class, so nothing asks first.
- **An item's menu:** Its row's ⋯ offers Show details, Copy link for a column or list, then **Change class…**, as [Changing a class](../../standards/ui-conventions/drafts-and-values.md#access) sets out. **Change class…** is turned off, with why under it, for a class the role can't see, and absent on columns that take their list's class.
- **Details:** A [side panel](../../standards/ui-conventions/pages-and-panels.md#details-panels), read only, with a column's or list's key under its name, and Details, the table's columns. About lists what it names one to a line. Under them, **Change class…** as a button, as in the ⋯, turned off, with its reason under it, where the ⋯'s is, and left out where the ⋯ has none; then a column's or list's details end in Show on People or Show on Lists, opening it there, for a role that opens that page. Its ⋯ holds the row's menu less Show details.
- **Class dialog:** Names the classes, each after its symbol, with no description under them.
- **In the access history:** A move reads such as "Engineering Director changed Start date's class: from Personal to General".
- **Class names elsewhere:** Lines Fathom writes put the class's symbol before its name, General's open eye included, as [A class's mark](../../standards/ui-conventions/drafts-and-values.md#access) sets out; typed words show as typed.
- **The export question:** Titled such as Export Confidential and Personal data?, then This file holds, and each class, its name semibold in its own colour, with its columns in semibold, such as Confidential data (Salary), then Export and Cancel.
  - Once confirmed and a place to save is chosen, the access history records the table and those columns, then the file is written. Cancelling writes nothing.

## Lists

- **Place:** In Administration, since lists hold choices for the plan and features as well as people.
- **Switch:** **All**, **Built in** and **Custom** beside the page's title, as a page's switches are; changing it adds to Back's history. Kept in the address as `kind`, not in a saved view.
- **The table:** The shared table, with saved views, as [Tables](../../standards/ui-conventions/tables.md#tables) sets out: Name, Class, Description, Choices and Used by. Built-in lists come first, then the organization's own, each by name. Group by offers Kind, which gives Built in and Custom headings. Show retired is in the Views menu. Export saves it at once, since a list's name, choices and columns are configuration, General whatever the list's class.
  - **Name:** Renamed in the row, as a draft, by those who change configuration; a name another list has is refused. The description changes in Edit list…, a button that opens the Edit list dialog.
  - **Choices:** The count, then the names of the choices offered, with the mark of their drafts before them, as [A summary row](../../standards/ui-conventions/drafts-and-values.md#drafts) sets out.
  - **Used by:** Each column that picks from the list, as its page and name, such as People: Site: a built-in list's own columns and any added to a table, by page, then column. Every role that opens Lists sees them all, since columns are configuration; other readers of lists aren't sent them. Only live columns count.
  - **A row's menu:** Retire or Restore for a list Fathom doesn't build in, then its draft's items, then Remove list, in the order every table's menu offers them. A list only drafted to be added offers Discard draft…, or Discard private change until it's submitted, in place of Retire and Remove list, as any new record does, and Edit list offers neither. Fathom refuses retiring or restoring a list or choice that isn't added yet.
- **Built-in lists:** A "Built in" label, a dimmed line from Fathom saying what the list is for, and no **Retire list** or **Remove list**.
- **Lists with meanings:** In a [list with meanings](../../product/domain.md#people-terms), each choice shows its meaning, chosen from a menu.
  - The only choice with a given meaning, and the last choice offered in Positions, can't be retired or removed.
- **A choice only drafted to be added:** Offers no Retire or Restore, from its menu or with R, as a list only drafted to be added offers none.
- **A choice's description:** Beside its name, or under it where the choices are too narrow for both, such as on a phone and always in New column's New list.
- **Feature sizes:** Each choice ends with its weight, typed as a Number column's value is.
- **A list of a class the role can't see:** For a role that changes or decides lists, the panel is read only, with one dimmed line under the choices saying why, such as This role can't see Personal data, so it can't change this list. The Draft menu's approving and rejecting every draft waiting leave its drafts out.

## Planning Settings

- **Place:** After Lists, at `/planning-settings`, for a role with View Configuration; Edit Configuration changes it. A role with View Configuration alone sees it read only, with no pencils.
- **Layout:** The heading, with no tabs, then the Draft menu and the sections Working time and Forecasts, laid out as a details panel's rows.
- **Working time:** Hours a day, Working days, Week starts on and Working days a month. Hours a day and Working days a month stay typed: a month's working days vary, and capacity needs one whole number.
- **Working days:** At rest, the days in the week's order, three or more in a row joined with to, such as Mon to Fri, or Mon to Wed, Fri.
  - **Changing them:** The pencil opens a box for each day, the week's first first, each tinted while ticked. The boxes stay on one line, scrolling sideways with the slim scroll bar where the row is too narrow.
  - **Keys:** The boxes are one Tab stop. Arrow keys move between them, Space ticks one, Enter or leaving them saves, as a draft, and Esc puts them back.
  - **None ticked:** The boxes are outlined in red, with Working day needed in red under them, and nothing is saved until a day is ticked. Leaving them so puts the days back, as a table's cell does. The server refuses the same.
- **Week starts on:** A choice of the seven days, saved when chosen. It orders the boxes and the words at rest, not which days are ticked.
- **Drafts:** The settings are one draft, approved whole with Approve Configuration, so each changed row's menu lists every change, and offers Submit for approval… for the user's own private change.
  - **The days in the menu:** Each side lists its days in its own week's order, such as Mon, Tue, Wed, Thu, Fri to Sun, Mon, Tue, Wed, Thu.
  - Approval is needed since a change alters every estimate's units. Effort uses the settings as approved, so a draft changes no estimate until then.
  - **The Draft menu:** The address keeps its choice, as `show`.
- **Forecasts:** Focus and buffer set the hours on Capacity's People grouped by Allocated to; demand forecasting will use them too.
- **From Capacity:** Capacity's link at the right of its heading opens the page, and its old Settings tab's address redirects here, as [Capacity](capacity.md#tabs-and-access) sets out.

## Application Settings

- **Panels:** One panel per setting, each with its own **Save**, turned off until something differs. Those who can't change settings get read-only fields and no **Save**.
- **Changes:** Take effect at once, with no draft, and are recorded in the access history.
- **Time zone:** The time there now shows under the choice, before it is saved.
  - One zone, America/Vancouver until changed, so today is the same for everyone and for the server's checks: today's line on timelines, a change's date when none is given, who still works here, and the access history's once-a-day entries.
  - Dates and times shown still follow each person's own settings.
- **Passwords:** Password requirements and Generated passwords, each under a small heading. Fathom sets no policy of its own; a change is marked worth checking.
  - While the generated recipe would break the requirements, a red box says why and **Save** stays off: a recipe with no kind of character, shorter than the minimum, or without a kind the requirements need.

### Password Requirements

- **Minimum length:** 8 to 128 characters, 12 until changed.
- **Kinds:** An uppercase letter, a lowercase letter, a digit and a symbol, each off until changed. A symbol is any character but a letter, a digit or a space.
- **A tighter rule:** Applies from each person's next change, so nobody must change a password that met the old rules.

### Generated Passwords

- **Length:** 12 to 128 characters, 20 until changed.
- **Kinds:** Uppercase letters, lowercase letters and digits until changed; symbols come from `! # $ % & * + - = ? @ ^ _ ~`.
- **Look-alikes:** I, L, O, i, l, o, 0 and 1 are left out until changed.
- **Each kind used:** At least one character of it, at a random place.
