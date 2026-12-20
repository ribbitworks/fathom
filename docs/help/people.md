# People

The **People** page lists everyone employed, one row each, with your planned hires beside them. A planned hire is a job you plan to fill. Each row holds the person's position, manager, team and dates, and any columns added to it.

## What to Know First

- **Tables:** the page is a table, much like a spreadsheet. Each row is a person or a planned hire, and each column is one thing about them.
- **State:** each row's **State** says what the row is. **Hired** or **Left** means a person. A hiring state, such as **Request to hire**, means a planned hire.
- **People who have left:** the table leaves out everyone whose **End** date has passed. To see them too, select **Views**, then **Show departed**. Links to someone who has left, such as in **Reports to** or the history, still open their details.
- **Lists:** many columns don't take free text. You pick the value from a list instead, such as a position from the list of positions, so everyone's values are spelled the same way. The lists are kept on the **Lists** page.
- **Classes:** each list and column has a class, which decides who sees it. **General** is seen by everyone who can open the page.
  - **Personal** is for people's private and HR details, and **Confidential** is for business data not yet announced. Only roles allowed to see Personal or Confidential data see those columns.
  - A symbol before a column's name shows its class: an eye with a line through it for **Personal**, and a lock with a keyhole for **Confidential**. Point at it to see the class's name.
- **Drafts:** almost every change you make here is a draft. Nobody else sees it until you submit it from **Private** in the top bar. A hollow violet dot marks a change only you see, and a yellow dot one that's waiting for approval.
- **Approval:** a draft goes live once an approver, such as a Project Manager or the Engineering Director, approves it on the **Drafts** page.
- **Managers:** **Has reports** is ticked for each person others can report to. **Reports to** names each person's manager, and **Reporting since** the day they started reporting to them. Everyone who reports to a manager shows that manager's team in **Reporting team**.
- **Team names:** a manager's team takes its name from **Team name**, in the manager's details. You can also rename a team on the **Org chart**.
- **Feature teams:** if your role sees feature teams, **Feature teams** follows **Reporting team** and names the teams each person is on, each after its colour's square, on the date the page shows. You can't change it here.
  - Someone is on a team in each month they're allocated to its work. See [Capacity](capacity.md#put-someone-on-a-feature-team).

See [Drafts](drafts.md) for more.

## Main Tasks

### Add a Person or a Planned Hire

1. Select **New person**.
1. In **State**, choose **Hired** for a person, or a hiring state, such as **Request to hire**, for a planned hire.
1. Fill in the rest of the details, in the panel that opens beside the table.
1. Select **Add**, at the foot of the panel.

To add several people quickly, type each one in the empty row at the end of the table, and press Enter after each. Press Tab to go on to the next column your role can fill in, skipping those it can't.

You can also paste rows in from a spreadsheet:

1. Put the spreadsheet's columns in the same order as the table's, from **Name** across.
1. Make each value that comes from a list match one of the list's choices. Capitals, and spaces at either end, don't matter.
1. Select the **Name** cell of the empty row at the end of the table.
1. Paste.

You can paste up to 1,000 rows at once. If a value fits more than one choice, such as the name of two managers, Fathom can't tell which you mean. It saves none of the rows, and shows the reason under that one. Choose the value in the row's cell instead, then press Enter.

You're done when the new rows show in the table, each with a hollow violet dot until you submit it.

### Change a Person

1. Double-click the cell you want to change, or select it and start typing.
1. Press Enter to keep the change, or Esc to leave the value as it was.

You can also make changes in a person's details, which open beside the table:

1. Select the person's name.
1. Select the value you want to change.

Instead of selecting the name, you can also right-click the row and select **Show details**. To close the details, press Esc, or select **×**.

The last row under **Details** is **Discussion**, the messages about the person or planned hire. See [Discussions](discussions.md).

You're done when the changed value shows a hollow violet dot.

### Give Someone a New Manager

You can choose someone as a manager only once their **Has reports** tick is approved. So if they're new to managing, it takes two rounds.

First, make them a manager:

1. Tick **Has reports** on their row.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading.
1. Ask your approver to approve it on the **Drafts** page.

Once it's approved, give the person their new manager:

1. On the person's row, choose the manager in **Reports to**.
   - Each manager shows their position under their name, then the name of the team they're on, or who they report to if that team has no name. That way you can tell apart two people with the same name.
1. If the change happened before today, type the day it took effect in **Reporting since**.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading, and ask your approver to approve it.

You're done once it's approved. The person's **Reporting team** then shows their new manager's team.

### See Another Date

People can show another day, in the past or the future. Your role needs to see Personal data for past days, and Confidential data for future ones.

1. In the date row above the table, type a day in **Date**. You can also select an arrow to move a month, or drag the timeline.
1. To come back to today, select **Today**.

The count above the table names the day it counts, such as "137 people and 10 planned hires on Nov 20, 2026". While a filter or a search narrows the rows, it says how many of each are shown, such as "6 of 137 people and 1 of 10 planned hires on Nov 20, 2026", leaving out planned hires when none are shown.

On another day, the table lists the people employed then, with their positions, managers and teams as they were, or will be. A person's details beside the table show them as on that day. Someone who has left by then shows as they are today, with **Left**, so a manager's **End** can still warn of the people reporting to them. Their details can't be changed there.

A future day also lists every planned hire not yet filled. A past day lists none, since past plans aren't kept.

On a past day, you can change someone's manager in **Reports to**, from the day shown, if your role changes Personal details. On a future day, you can do the same to plan a reorganization, if your role changes Confidential data too. Only those who see Confidential data see the plan.

On today, they see the coming manager in grey after the current one in the person's details, such as *Ana Ruiz from Mar 1, 2027*. The Drafts page shows the plan as *Reports to from Lena Fischer to Ana Ruiz on Mar 1, 2027*. To take a plan back, choose the manager before it again on its day.

**Position** and **Has reports** change the same way from the day shown, as a promotion planned for a later day if your role changes Confidential data. On today, the details show it in grey, such as *Senior Engineer from Mar 1, 2027*. The table shows today's values alone. A change from an earlier day names its day on the Drafts page and in the row's menu too, such as *Position from Engineer to Senior Engineer on Mar 2, 2026*, if your role sees the class of [**Past values**](data-classes.md).

A column added with **Changes over time** changes the same way, such as a **Site** planned to move. The details show *Ashgrove from Mar 11, 2027*, and the Drafts page shows *Site from Kestrel Bay to Ashgrove on Mar 11, 2027*. A value emptied from a later day shows as *None*.

A manager can't change before the person started, or before their current **Reporting since** day. Pointing at **Reports to** names the first day it can, such as *Changes to manager cannot be made before May 6, 2025.*

Everything else is changed on today. Otherwise, nothing can be changed on another day, and the table shows people as they're approved.

You're done when the table shows the day you chose.

### See Someone's Timeline

A person's timeline lists the days something about them changed, or will: the planned hire they filled, their start, each new position and manager, whether they have reports, each new value in a column that changes over time, such as *Site Ashgrove changed from Kestrel Bay*, the feature teams they joined, led and left, and their end. A manager's also lists the direct reports who joined and left their team, and the members who joined and left the feature teams they led, such as *Direct reports Simone Jean added, with 2 others*. Your role needs to see start and end dates.

1. Open the person's details. The **Timeline** section at the end shows the next change to come and the latest.
1. Select **Show timeline**. The timeline opens under the details, newest first, with planned days above the red line that marks today.
1. To see People on one of its days, select its date. Your role needs to see other days, and later days for a date still to come.

A change waiting in a draft has the draft's dot, and a change a draft takes away is struck through. The **Draft** menu decides which you see, as it does for the table.

On a day before someone starts, their details say they aren't employed then, then end with the **Timeline** section, as anyone's do. A timeline already open stays open.

The **Next change** column, after **End**, shows each person's next change from their timeline, so you can sort or filter by who has a change coming. It counts from the day shown, and the date alone never says what changes. Select its date to see People on that day. Your role needs to see start and end dates and planned values. A draft that moves a day, such as a new manager planned for a later day, marks the date with the draft's dot; point at the dot to see what changes. To follow the date from the keyboard, open the row's menu and choose **Open Next change**.

You're done when the timeline shows the person's days.

### See People on a Timeline

People's timeline shows the people you choose, each spanning their dates, such as **Start** to **End**. It's different from one person's timeline in their details.

1. Open a person's menu with **⋯** at the end of their row, and select **Add to timeline**.
1. Select **Timeline** beside the **People** heading. It shows people as they are today, and the date row isn't shown there. The table keeps the day you chose.

You're done when the person shows on the timeline. See [A table's timeline](timelines.md).

### Fill a Planned Hire

When you hire someone for a planned job, you fill the planned hire with them. **Fill** shows only:

- Once the hire's **State** means Open, such as **Approved to hire**, and that is approved.
- While the hire has no rejected draft, and no draft that adds it, removes it or changes its manager.
- On today's **People**, not on another date or under **Live only**.

Once the fill is approved, the hire's allocations move to the person. An allocation is the time planned for someone on a feature or activity.

- **Same work:** where the person already works on the same feature or activity, the two are added together, up to 100% of a month.
- **Outside their employment:** months before the person starts, or after they leave, stay. They're marked **Not started** or **Left** on Capacity's **People** tab, and don't count. See [Capacity](capacity.md#in-people).
- **Drafts:** Fathom refuses the fill while a draft of those allocations waits, naming who made it.

1. In the planned hire's **Name** cell, select **Fill**.
1. Choose **New person** to add someone new, or **Existing person** to move someone who's already here.
1. Fill in the form, which opens in the hire's details beside the table.
1. If the hire leads a feature team, check **Leads**. It lists the teams the person leads, as if the fill were approved today, with the day for any they start leading later.
1. Select **Fill** under the form.
1. Select **Private** in the top bar.
1. Tick the box in the table's heading, to tick all your changes.
1. Select **Submit** at the right of the page's heading, and ask your approver to approve it.

For a new person, the form also asks for any required column you added that the hire left empty.

You're done once the fill is approved. The person then takes the hire's place.

### Add a Column

1. Select **New column**.
1. Type the column's **Name**. It can't be the name of another column on the table, including built-in ones such as **Name** and **Key**.
1. Choose its **Type**: **Text**, **Number**, **Date**, **Duration**, **Effort**, **Checkbox**, **Choice from a list**, **Record**, **Web link**, **Note**, **Files**, **Calculated date**, **Calculated duration** or **Lookup**. **Lookup** is offered once the table has a **Record** column.
1. If you chose **Duration**, choose its **Unit**: a number typed alone is taken in it while the column shows lengths as typed.
1. If you chose a calculated type, choose what it works out from. See **Work Out a Date or Length**, below.
1. If you chose **Lookup**, choose what it shows. See **Show a Linked Record's Column**, below.
1. If you chose **Choice from a list**, choose the list. The column takes the list's class.
1. To let each person hold more than one of the list's choices, tick **Several choices**.
1. If you chose **Record**, choose its **Table**: **People**, **Features**, **Projects**, **Proposals**, **Customers**, **Milestones**, **Activities**, **Releases**, **Schedules**, **Feature teams** or **Planned hires**. Only the tables your role sees are offered. To let each person link to more than one record, tick **Several records**.
1. For any other type, choose the column's **Class**, if your role can set classes.
1. Leave **Changes over time** ticked to keep each person's past values, and plan later ones, as **Position** does. Untick it for a value that only ever holds today's.
1. Tick **Required** if every person must have a value in it.
1. Select **Add column**.

**Changes over time** is offered for every type but **Note**, **Files**, **Lookup** and the calculated ones. It can't change once the column is made: **Edit column…** shows it greyed out.

An empty box means No, so a **Checkbox** column never asks for **Required**, and nor does a calculated column or a lookup, which are worked out, or a **Files** column.

A required column is required only of those whose role sees it, such as one linking to **Features**, since nobody else can fill it in.

Every column you add has a cell on planned hires too. A planned hire can leave any column empty, even a required one. Fathom asks for the value when you fill the hire with a new person.

Each table can have up to 100 added columns, counting drafts to add one. Once it has 100, **New column** is greyed out, saying why. There is room again once a column's removal is approved, or a draft adding one is discarded.

You're done when the new column shows in the table, with a hollow violet dot until you submit it.

### Tick a Box

A **Checkbox** column holds a tick box for each person, as **Has reports** does.

1. Select the person's cell in the column. A click ticks the box, or clears a ticked one.

From the keyboard, move to the cell and press Space or Enter instead. You can also paste **Yes** or **No** into the column, one per row.

You're done when the box shows your change, with a hollow violet dot until you submit it.

### Link a Person

A **Record** column links each person to records of its table: to people, such as their mentor, to features, such as the one they work on most, or to any other table it names, such as a project or a planned hire.

A column linking to another table, such as **Features** or **Projects**, shows only to roles that see that table too. Everyone else doesn't see it, its values or its changes. A column linking to **Planned hires** also needs sight of the hiring plan.

1. Select the person's cell in the column, and press Enter.
1. Type part of a name.
1. Press Enter to choose the record.

In a column taking several records, choose each one in turn. A person who has left stays where they're linked, but isn't offered again.

A project or proposal shows its ID before its name, a milestone its project after its name, and a release its schedule before its name. Once a planned hire is filled, it shows the person who filled it.

Open the person's details to follow a link: a linked person's name opens their details, and any other record opens on its own page, such as a project on Projects, a release on Releases or a feature team on the Org chart. While someone links to a record, approving its removal is refused until the link is taken off.

You're done when the cell shows the name, with a hollow violet dot until you submit it.

### Add Files

A **Files** column holds up to 10 files for each person, such as a signed offer letter. Each file can be an image (PNG, JPEG, GIF or WebP), a PDF, or a document (TXT, Markdown, CSV, Word, Excel or PowerPoint), up to 10 MB.

1. Open the person's details.
1. Select **Add files** in the column's row.
1. Choose one or more files.

If any file chosen is refused, such as one over 10 MB, none is added, and the row says why.

The cell names the person's files. Point at it to see each name on a line of its own. A file is added or removed only in the details, or in **New person**. To open the details at the files, select the cell. To add files to an empty cell, double-click it, or select it and press Enter.

To add a screenshot, copy it, then select the person's cell in the column, or **Add files** in their details, and paste it with Cmd+V on a Mac or Ctrl+V elsewhere. A screenshot is added as a file named by when it was pasted, by your computer's clock, such as `Screenshot 2026-12-03 at 14.05.32.png`; an image copied from a file keeps its name. Each is checked as a file you choose is. If it's refused, the row says why.

To see an image (PNG, JPEG, GIF or WebP) or a PDF, select its name in the details. It opens in a panel under the details. An image shows whole, as large as the panel allows. A PDF shows its pages one under another, each as wide as the panel; scroll the panel to read on. A PDF that can't be shown here, such as one locked by a password, can still be downloaded. A screen reader reads each page's place, such as Page 1 of 2, but not its words; download the PDF to read them. To give it the whole height, select **Maximize**, the button with four corners at its top right, and **Restore** to bring the details back. The panel stays open when you reload the page or share its link. Press Esc, or select **×**, to close it.

To download a file, select **Download** at the foot of its panel, or choose **Download** from the **⋯** button beside any file. Selecting the name of any other file, such as a spreadsheet, downloads it too, and so does selecting an image's or a PDF's name in a dialog, such as **Edit milestone**.

To remove a file, choose **Remove file…** from its **⋯** button, then **Remove**. A removed file can't be brought back once the change is approved, so it has no **Undo**.

You're done when the details list the file, with a hollow violet dot until you submit it.

### Type Text

A **Text** column holds plain text, with no formatting, for each person. It holds one line of up to 200 characters. For longer text, or formatted text such as lists or bold words, use a **Note** column instead.

1. Select the person's cell in the column, and type.
1. Press Enter to save.

A long text is cut short in its cell. Open the person's details to see all of it.

You're done when the cell shows your text, with a hollow violet dot until you submit it.

### Type a Date

A **Date** column holds a day for each person, such as the day of their last review. It shows the day as the **Start** column does.

1. Select the person's cell in the column.
1. Type the day as digits, year first, such as `20260314`. Fathom lays it out as 2026-03-14 as you type.
1. Press Enter to save.

You can also paste days written that way, such as 2026-03-14, one per row. A day that doesn't exist, such as 2026-02-30, is refused under the row.

You're done when the cell shows the day, with a hollow violet dot until you submit it.

### Type a Length

A **Duration** column holds a length for each person, such as their notice period, in one unit: calendar days (d), working days (wd), weeks (wk) or months (mo).

1. Select the person's cell in the column.
1. Type a whole number and its unit, such as `2 wk`, `3 weeks` or `10 wd`. A number alone takes the unit the column is shown in, or its own unit while it shows lengths as typed. A minus sign counts back, such as `-1 mo`.
1. Press Enter to save.

In the person's details, type the number and choose its unit beside it.

A date, words with no number, two units, part of a unit such as `1.5 mo`, or more than 9,999 is refused under the row; type `6 wk` instead of `1.5 mo`.

To filter by a length, type it in **At least** or **At most** as you would in a cell, such as `3 mo`; a number alone is taken in the unit the box names.

To see every length in one unit, open the column's menu and choose a unit under **Show in**. **As typed** shows each as it was typed. Sorting, filters and **Metrics** compare lengths by size, with a week of 7 days, a month of 30.4 days and a working day of 7/5 of a day.

You're done when the cell shows the length, with a hollow violet dot until you submit it.

### Type an Amount of Work

An **Effort** column holds an amount of work for each person, such as the hours of a handover they owe. Fathom keeps it in hours and shows it in the unit you choose: hours (h), person-days (PD), person-weeks (PW), person-months (PM) or person-quarters (PQ). A person-day is the hours of a working day set in [Planning settings](planning-settings.md#marks-and-terms), not a day on the calendar.

1. Select the person's cell in the column.
1. Type a number in the unit the column shows, such as `12` for 12 hours.
1. Press Enter to save.

A number below 0, more than 999,999 hours, or anything that isn't a number is refused under the row, naming the column, such as **Use 0 or more for Handover**.

Fathom rounds an amount up to whole hours, half person-days, or whole person-days for the larger units. Point at a cell to see its hours.

To see every amount in another unit, open the column's menu and choose one under **Show in**, then the **Decimal places**. A number you type is then taken in that unit. **Metrics** can add the column up: choose it under **Measure**. It isn't counted in anyone's capacity.

A person's details spell the amount out in the unit the table shows, with its hours, such as 2.5 person-days (20 hours). When you change it there, a menu of units beside the box starts on the table's unit; choose another to type in it, without changing the table. **New person** and filling a planned hire have the same menu.

You're done when the cell shows the amount, with a hollow violet dot until you submit it.

### Work Out a Date or Length

A calculated column works out each person's value from their other columns, so you can't type in it.

- **Calculated date:** a **Start** plus an **Add**, such as a contract award plus the time until kick-off.
- **Calculated duration:** the time from a **Start** to an **End**, such as from a contract award to delivery.

1. Choose **Start**: a person's own **Start** or **End**, one of the table's **Date** columns, **A fixed date**, which you then type, or **Today**. For example, **Start** plus `3 mo` gives the end of a probation.
1. For a **Calculated date**, choose **Add**: one of the table's **Duration** columns, or **A fixed duration**: type its number in **Duration**, such as `10`, and choose its unit beside it, such as **Working days**.
1. For a **Calculated duration**, choose **End**, from the same choices as **Start** but the column chosen there.

At least one of the two must be a column, since the same value on every row would never change. **Today** with a fixed date or a fixed duration is allowed, as it changes each day.

The start day counts as the first day:

- Monday + 5 wd is Friday, and a start on a day off begins on the next working day.
- Jan 11 + 2 wk is Jan 24.
- Mar 1 + 2 mo is Apr 30, and Jan 31 + 1 mo is Feb 28, the month's last day.
- A **Calculated duration** counts its start and end days, so Monday to Friday is 5 d, or 5 wd.

Until a person's start has a day, a **Calculated date** shows the start's name and the length added in grey, such as *Contract award + 2 wk*. A **Calculated duration** whose end is before its start says so in red, such as **Delivery is before Contract award**. A **Calculated duration** starts in calendar days; choose another unit under **Show in** in the column's menu.

Its class starts at the strictest of the columns it works out from, a person's **Start** and **End** among them, in the class of **Start date** and **End date** on [Data classes](data-classes.md), and can't be less strict, since it shows their values. You can't remove a column while a calculated column uses it; change or remove the calculated column first. If it's one you can't see, Fathom says so without naming it; ask someone who sees it to change or remove it.

### Show a Linked Record's Column

A lookup shows a column of the record a **Record** column links to, such as each person's mentor's **Site** through a **Mentor** column, or a feature's **Release** through a **Feature** column. It changes when the link does, or when the linked record's value does, so you can't type in it.

1. Choose the **Record column** it follows, one of the table's own.
1. Choose what it **Shows**: one of the columns of the table that **Record** column links to, built in or added, but not a **Record** column or another lookup.

A cell linking to several records shows each one's value, separated by commas. Where a draft of a linked record changes the value shown, the cell has that draft's dot, and its tip says what the value is live; a private change of your own shows its hollow violet dot, to you alone. Under **Live only** in the **Draft** menu, it shows the link and the values as they are live.

Its class starts at the strictest of its **Record** column's and the column it shows, and can't be less strict, since it shows their values. You can't remove either column while a lookup uses it; change or remove the lookup first. If it's one you can't see, Fathom says so without naming it; ask someone who sees it to change or remove it.

### Change or Remove a Column

1. Open the menu on the column's heading.
1. Select **Edit column…**.
1. Make your change.
1. Select **Save**.

To remove the column instead, select **Remove column** in the same menu, or in that dialog. It's removed as a draft, and you can undo it. While a calculated column or a lookup uses the column, **Remove column** is greyed out, naming that column; change or remove that column first.

You're done when the column shows your change, with a hollow violet dot until you submit it.

If your role can set classes, the same menu also has **Change class…**. It's greyed out for a column that uses a list, which always takes its list's class.

On an approved column, a change of class takes effect straight away, with no draft. On a new column that isn't approved yet, it changes the column's draft, and you can undo it. See [Data classes](data-classes.md).

### Write a Note

A **Note** column holds a short note for each person, with formatting such as bold and lists.

1. Double-click the person's cell in the **Note** column. The note opens in a panel beside the table, ready to write in.
1. Write the note.
1. Select **Save**.

You're done when the cell shows the start of your note.

In a person's details, a long note shows only its first lines. Select **Show more** under it to read it all in its own panel. You can also open a note by selecting its row.

A note stays open when you reload the page, whether you opened it from the details or from its cell, and a link to the page opens it for anyone who can see it. Anything you typed but didn't save is lost when you reload.

To give a note opened under the details the whole height, select **Maximize**, the button with four corners at its top right. Select **Restore**, in the same place, to bring the details back.

To name a record, type its key, such as #FEATURE-123, or paste a link to it. It shows as the key and the record's name; see [Keys and links](keys-and-links.md#name-a-record-in-a-note).

### Count People

1. Select **Metrics**. The **Metrics** panel opens beside the table.
1. Under **Break down by**, choose the column to count by.
1. To count by two columns at once, choose the second under **and by**.
1. If the table has a column of numbers, choose it under **Measure** to add it up. **Measure** shows once you've chosen a column to count by.

The counts include every row the table shows, planned hires too, but not someone drafted to be removed. So a search or a filter changes them. The last row, **All**, counts every row. **Metrics** offers only the columns the table shows; hiding a column you count by takes it out of **Break down by**. Choose it again once you show it.

A **Text** column counts as **Populated** and **Empty**, and isn't offered once it's required, since every row is then populated. Dates, such as **Start**, **End** and a **Date** column, count by month, earliest first, then **No date**. A **Record** column counts a row for each record linked, then **Empty**; a person linked to several counts under each.

A mark before a count says a change moves it: a hollow violet dot for your own private change, a yellow dot while a draft waits, and a red dot in a ring for a rejected draft. With more than one, the mark is the first of these, and pointing at it names each. Under **Drafts & Live**, the live count shows under it. Under **Live only**, a green dot marks a count a waiting draft will change. See [Drafts](drafts.md#marks).

If the **Metrics** panel opens under another panel, such as a person's details, you can give it the whole height with **Maximize**, the button with four corners at its top right.

You're done when the panel shows how many rows hold each value of the column you chose.

### Group People

People starts as one list. You can put the rows under headings instead, such as one for each manager.

1. Select **Group by**, above the table.
1. Choose **Reports to**, **Feature teams**, **Position**, **State**, or a column such as **Site**.

Grouped by **Reports to**, each heading names the manager, then their team's name if the team has one. People with no manager come last, under **No manager**. Each heading says how many people and planned hires it holds.

Grouped by feature teams, someone on two teams shows under each, with a dimmed **+1** after their name. Point at it to see the other team. A planned hire on a team shows under it too. Anyone on no team comes last, under **No feature team**. Each heading says how many people and planned hires it holds, such as **2 people, 1 planned hire**.

To group each heading's rows again, such as each manager's people by site, select **Group by** again, and choose a column under **Then by**. The button then names both, such as **Group by: Reports to, then Site**.

Each manager's heading then has a smaller heading for each site, with that site's people under it. A site with nobody under a manager has no heading there.

To turn the headings round, select **Group by** again, and choose the second order after the groupings, such as **Z to A** for managers, or **Reverse list order** for a list such as **Position**. The heading for none, such as **No manager**, then comes first. Choosing another grouping starts again with the first order.

To show one list again, choose **Clear grouping**, at the end of the menu, or **None** under **Group by**. Either clears **Then by** too.

Save a view to keep a grouping you use often. A view can keep the date shown too, such as the day a reorganization starts. See [Saved views](saved-views.md#keep-a-views-day).

You're done when the rows show under the headings you chose.

### Export People

Exporting saves the table as a file you can open in a spreadsheet.

1. Select the **Export** button at the right of the page's heading, before **New column** and **New person** if you have them. Its icon is an arrow pointing down to a line.
1. Choose **CSV file** or **TSV file**.
1. Choose where to save it, if your browser asks.

**Export** is turned off while the table shows no rows.

If the file would hold Personal or Confidential data, such as start dates, or planned hires if your role sees the hiring plan, Fathom asks first, and names what the file holds. Select **Export** to go ahead. That export is recorded in the access history, which roles that see administration can read.

The file holds what the table shows, in the same order. Rows that your search or filters hide are left out.

If the table shows **Drafts & Live**, each changed row comes twice, the draft first and then the live row. The **Draft** column says **Yes** on each draft row and is empty on the rest, so you can filter either out in a spreadsheet. The **Change** column says what each draft does.

Since People can show another day, each of its rows starts with **As on**, the day the table shows, such as 2027-03-31, so the file says when its data was true.

The file is named after the page, the saved view if you applied one, who exported it, the drafts it holds, if any, and the day the table shows, such as **fathom_people_engineering-director_drafts-and-live_2027-03-31.csv**.

You're done when the file is saved.

### Remove a Person or Planned Hire

When someone leaves, don't remove them. Give them an **End** date instead, so their row stays.

Their **State** follows that date: once it has passed, they show as having left, and the table leaves them out until you choose **Show departed** in the **Views** menu. A state that means Left is only for someone whose **End** date has passed.

If people still report to a manager after their **End** date, a red box after the date says how many, such as **3 reports**, until each has a new manager. Give them one in **Reports to**.

To remove a row:

1. Open the row's **⋯** menu.
1. Select **Remove person** or **Remove planned hire**.

You're done when the row is struck through. It's removed once the removal is approved. The removal can't be approved while any of their allocations has a draft, or while a **Record** column links to them.

## Hidden Rows

Some roles can't see every row: a role that doesn't see Personal data doesn't see people who haven't started yet. The count above the table says how many rows are hidden, such as *134 people (5 hidden) and 11 planned hires on Nov 20, 2026*. Metrics doesn't count hidden rows, and exports leave them out. A filter's count, such as *3 of 145 people (5 hidden) on Nov 20, 2026*, counts only the rows shown. **Clear all** doesn't show hidden rows.

## Marks and Terms

- **A planned hire with no name** shows its position and ID in grey, such as **SDET, TBD-5**. **TBD-** and a number is a temporary ID, used until the hire has its own.
- **The hiring plan** holds the planned hires. Some roles may see it, and some may not.
- **A planned hire's Start** is the day it's planned to start, with a grey **Expected** box after it. You see it, and the hire's drafts, only if your role may see the hiring plan. Otherwise, if your role may see people's start dates, **Start** shows the month the hire is expected, such as **Mar 2027**, which you can't change; if it may see neither, there's no **Start** column, and the hire's details name its month under its name, such as **Planned, expected Mar 2027**. It's empty for a hire with no target date, which is marked **Planned, no target date**.
- **A red Left box** after a manager's name means they've left, and people still report to them.
- **A value in red** can't be saved as it is. The reason shows under the row, in its first cell.
